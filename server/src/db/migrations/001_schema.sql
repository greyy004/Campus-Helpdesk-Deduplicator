-- Secluva schema (single campus): 7 tables, 4 views.
-- Constraints keep the data valid. The workflow rules (status steps, merge, reject, who may
-- act) live in server/src/modules/tickets/tickets.service.js, which also writes ticket_events.
-- Precision and recall come only from staff 'verdict' events:
--   attached (similarity_score set): right = TP, wrong = FP
--   new ticket (no similarity_score): right = TN, wrong = FN

-- Departments; retire with is_active, never delete.
CREATE TABLE departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true
);

-- Report categories; retire with is_active.
CREATE TABLE categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true
);


-- Accounts; staff belong to one department, everyone else has none.
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  password_hash text NOT NULL,
  display_name text NOT NULL,
  role text NOT NULL CHECK (role IN ('student', 'faculty', 'staff', 'admin')),
  department_id uuid REFERENCES departments (id),
  CHECK ((role = 'staff') = (department_id IS NOT NULL))
);
CREATE UNIQUE INDEX users_email_lower_unique ON users (lower(email));


-- One row per group of duplicate reports; department and urgency are staff-confirmed.
CREATE TABLE master_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES categories (id),
  department_id uuid REFERENCES departments (id),
  title text NOT NULL,
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_progress', 'resolved', 'closed', 'merged')),
  staff_urgency text CHECK (staff_urgency IN ('normal', 'high', 'critical')),
  centroid_vector jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX master_tickets_queue_idx ON master_tickets (status, created_at);


-- Individual reports. similarity_score is set only when attached to an existing ticket.
CREATE TABLE child_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  master_ticket_id uuid NOT NULL REFERENCES master_tickets (id),
  auto_master_ticket_id uuid REFERENCES master_tickets (id),
  reporter_user_id uuid NOT NULL REFERENCES users (id),
  category_id uuid NOT NULL REFERENCES categories (id),
  title text NOT NULL,
  description text NOT NULL,
  similarity_score numeric(6, 5) CHECK (similarity_score BETWEEN 0 AND 1),
  department_suggestion_id uuid REFERENCES departments (id),
  urgency_score numeric(6, 5) NOT NULL DEFAULT 0 CHECK (urgency_score BETWEEN 0 AND 1),
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_progress', 'resolved', 'closed', 'withdrawn')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (similarity_score IS NULL OR auto_master_ticket_id IS NOT NULL)
);
CREATE INDEX child_reports_master_idx ON child_reports (master_ticket_id);
CREATE INDEX child_reports_reporter_idx ON child_reports (reporter_user_id, created_at DESC);


-- Append-only timeline of comments, decisions, and verdicts.
CREATE TABLE ticket_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  master_ticket_id uuid NOT NULL REFERENCES master_tickets (id),
  child_report_id uuid REFERENCES child_reports (id),
  user_id uuid NOT NULL REFERENCES users (id),
  kind text NOT NULL CHECK (kind IN (
    'comment', 'status', 'child_status', 'department', 'urgency',
    'verdict', 'reject', 'merge'
  )),
  body text,
  from_value text,
  to_value text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (kind <> 'comment' OR body IS NOT NULL),
  CHECK (kind = 'comment' OR to_value IS NOT NULL),
  CHECK (kind NOT IN ('child_status', 'verdict', 'reject') OR child_report_id IS NOT NULL),
  CHECK (kind NOT IN ('status', 'department', 'urgency', 'merge') OR child_report_id IS NULL),
  CHECK (kind <> 'verdict' OR to_value IN ('right', 'wrong'))
);
CREATE INDEX ticket_events_ticket_idx ON ticket_events (master_ticket_id, id);
CREATE INDEX ticket_events_child_idx ON ticket_events (child_report_id, id);


-- Append-only model data; the newest row per key is current.
CREATE TABLE model_state (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  key text NOT NULL CHECK (key IN ('settings', 'tfidf', 'classifier')),
  data jsonb NOT NULL,
  created_by_user_id uuid REFERENCES users (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (key <> 'settings' OR created_by_user_id IS NOT NULL)
);
CREATE INDEX model_state_key_idx ON model_state (key, id DESC);


-- Blocks edits and deletes on history tables.
CREATE FUNCTION refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% rows are kept: no % allowed', TG_TABLE_NAME, TG_OP;
END $$;
CREATE TRIGGER ticket_events_append_only BEFORE UPDATE OR DELETE ON ticket_events
  FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER model_state_append_only BEFORE UPDATE OR DELETE ON model_state
  FOR EACH ROW EXECUTE FUNCTION refuse_change();


-- Newest model_state row per key.
CREATE VIEW current_model_state AS
  SELECT DISTINCT ON (key) * FROM model_state ORDER BY key, id DESC;


-- Active tickets per department: confirmed department, else the most suggested one.
CREATE VIEW department_queue AS
  SELECT m.id AS master_ticket_id,
         COALESCE(m.department_id, s.department_id) AS department_id
    FROM master_tickets m
    LEFT JOIN LATERAL (
      SELECT c.department_suggestion_id AS department_id
        FROM child_reports c
       WHERE c.master_ticket_id = m.id AND c.status IN ('open', 'in_progress')
         AND c.department_suggestion_id IS NOT NULL
       GROUP BY c.department_suggestion_id
       ORDER BY count(*) DESC, c.department_suggestion_id
       LIMIT 1) s ON true
   WHERE m.status IN ('open', 'in_progress')
     AND EXISTS (SELECT 1 FROM child_reports c
                  WHERE c.master_ticket_id = m.id AND c.status IN ('open', 'in_progress'));


-- Priority inputs per active ticket, from active reports.
CREATE VIEW ticket_priority_inputs AS
  SELECT m.id AS master_ticket_id, m.created_at, m.staff_urgency,
         count(c.id) AS report_count,
         count(DISTINCT c.reporter_user_id) AS unique_reporters,
         max(c.urgency_score) AS max_urgency,
         max(c.created_at) AS last_report_at
    FROM master_tickets m
    JOIN child_reports c ON c.master_ticket_id = m.id AND c.status IN ('open', 'in_progress')
   WHERE m.status IN ('open', 'in_progress')
   GROUP BY m.id;


-- Outcome of each algorithm placement from its latest verdict.
CREATE VIEW child_review AS
  SELECT c.id AS child_report_id, c.auto_master_ticket_id, c.master_ticket_id,
         (c.similarity_score IS NOT NULL) AS algorithm_attached,
         v.to_value AS verdict,
         CASE WHEN v.to_value IS NULL THEN 'unreviewed'
              WHEN c.similarity_score IS NOT NULL AND v.to_value = 'right' THEN 'true_positive'
              WHEN c.similarity_score IS NOT NULL THEN 'false_positive'
              WHEN v.to_value = 'right' THEN 'true_negative'
              ELSE 'false_negative' END AS outcome
    FROM child_reports c
    LEFT JOIN LATERAL (
      SELECT e.to_value FROM ticket_events e
       WHERE e.child_report_id = c.id AND e.kind = 'verdict'
       ORDER BY e.id DESC LIMIT 1) v ON true
   WHERE c.auto_master_ticket_id IS NOT NULL AND c.status <> 'withdrawn';
