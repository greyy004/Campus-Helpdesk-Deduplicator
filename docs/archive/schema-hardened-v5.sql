-- Secluva single-campus schema draft v5: 7 tables, 46 columns, 4 views.
-- Draft only. Not wired into server/src/db/migrations.
--
-- Rules the database enforces:
--   * Ticket and report workflow state (status, department, urgency, ticket of a report)
--     changes only by inserting a ticket_events row. A SECURITY DEFINER AFTER INSERT
--     trigger applies and validates it. The guard triggers refuse a direct UPDATE of those
--     columns unless the session user is the table owner, and the application role
--     (secluva_app) is not the owner. EXECUTE on every function is revoked from PUBLIC, so
--     the application cannot attach the owner's trigger functions to its own objects.
--   * Decisions and report inserts require READ COMMITTED isolation, where the row locks
--     they take (FOR NO KEY UPDATE, so foreign-key checks from comments do not block) are enough. Higher isolation levels are refused.
--   * Tickets are locked in id order (both tickets of a merge or reject) before an event
--     gets its id, so independent decisions never deadlock and id order is apply order.
--   * ticket_events and model_state are append-only; their id and created_at are always
--     assigned by the database. model_state writers are serialised, so the highest id is
--     the last committed change.
--   * Tickets, reports and departments are never deleted, and ids never change. Retire
--     departments and categories with is_active = false.
--   * created_at on tickets and reports is assigned by the database and never changes. A
--     report's text, scores and suggestion are fixed at insert time.
--   * Duplicate-detection quality comes only from staff verdicts (ticket_events kind
--     'verdict'), never from where staff later move or merge reports. A verdict says
--     whether the algorithm's placement of that report was right or wrong:
--       attached to an existing ticket (similarity_score set): right = TP, wrong = FP
--       opened a new ticket (no similarity_score):             right = TN, wrong = FN
--     (wrong here means the report was really a duplicate). Verdicts are allowed on
--     closed and merged tickets, and the latest verdict on a report wins.
--       precision = TP / (TP + FP)      recall = TP / (TP + FN)
--     Only reviewed reports count; manual placements (no auto ticket) are not graded.
--   * Connect the application as secluva_app, never as the owner. Do not connect as the
--     owner and SET ROLE: RESET ROLE would hand the owner's rights back.
--
-- Known limits (academic project, accepted, not fixed):
--   * Insert events one row per statement. A multi-row insert into ticket_events can close
--     a ticket while leaving an open report in it, apply out of id order, or deadlock
--     against another multi-row insert.
--   * Retiring a department or category while another session uses it at the same moment
--     can leave the retired one in use. Retire during quiet periods.
--   * A comment that names a report can pass while that report is being moved out.
--   * A merge event's from_value is not checked. Admins may record verdicts.
--
-- Rules the application enforces, not the database:
--   * Department scope: staff act only on tickets of their own department (or unassigned
--     ones their department is suggested for). The actor user_id comes from the
--     authenticated session; the database cannot verify it.
--   * Who may create users, and changes to departments and categories (rename,
--     deactivate) are admin-only actions the application logs itself.
--   * A merge does not carry the source ticket's staff_urgency or department to the
--     target. The application sets them on the target with events if wanted.
--   * Whether a placement is an attachment (score set) or a new ticket (no score) is
--     recorded by the application when it inserts the report.

CREATE TABLE departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true
);

-- Staff belong to exactly one department. Students, faculty and admins have none.
-- A user's role never changes, so stored history stays true to who made each decision.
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

-- department_id is set only by staff events, so it is always a confirmed label.
-- staff_urgency is NULL until staff confirm; non-NULL means staff-confirmed.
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

-- auto_master_ticket_id is the algorithm's choice. NULL means staff assigned it by hand.
-- similarity_score is set when the algorithm attached the report to an existing ticket.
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

-- One timeline for comments and every staff decision. id and created_at are set by the
-- database (see ticket_events_prepare), so id order is apply order.
-- from_value / to_value hold the old and new status, uuid, urgency, or verdict.
CREATE SEQUENCE ticket_events_id_seq;
CREATE TABLE ticket_events (
  id bigint PRIMARY KEY,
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
  created_at timestamptz NOT NULL,
  CHECK (kind <> 'comment' OR body IS NOT NULL),
  CHECK (kind NOT IN ('status', 'child_status', 'department', 'urgency', 'verdict', 'reject', 'merge')
         OR to_value IS NOT NULL),
  CHECK (kind NOT IN ('child_status', 'verdict', 'reject') OR child_report_id IS NOT NULL),
  CHECK (kind NOT IN ('status', 'department', 'urgency', 'merge') OR child_report_id IS NULL)
);
CREATE INDEX ticket_events_ticket_idx ON ticket_events (master_ticket_id, id);
CREATE INDEX ticket_events_child_idx ON ticket_events (child_report_id, id);

-- Append-only. The current value of a key is its highest id, so a config change
-- keeps the previous value, the admin, and the time.
CREATE SEQUENCE model_state_id_seq;
CREATE TABLE model_state (
  id bigint PRIMARY KEY,
  key text NOT NULL CHECK (key IN ('settings', 'tfidf', 'classifier')),
  data jsonb NOT NULL,
  created_by_user_id uuid REFERENCES users (id),
  created_at timestamptz NOT NULL,
  CHECK (key <> 'settings' OR created_by_user_id IS NOT NULL)
);
CREATE INDEX model_state_key_idx ON model_state (key, id DESC);

-- ---------------------------------------------------------------------------
-- Append-only, no deletes, immutable ids and role
-- ---------------------------------------------------------------------------
CREATE FUNCTION refuse_change() RETURNS trigger LANGUAGE plpgsql
  SET search_path = public, pg_catalog, pg_temp AS $$
BEGIN
  RAISE EXCEPTION '% rows are kept: no % allowed', TG_TABLE_NAME, TG_OP;
END $$;

CREATE TRIGGER ticket_events_append_only BEFORE UPDATE OR DELETE ON ticket_events
  FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER ticket_events_no_truncate BEFORE TRUNCATE ON ticket_events
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
CREATE TRIGGER model_state_append_only BEFORE UPDATE OR DELETE ON model_state
  FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER model_state_no_truncate BEFORE TRUNCATE ON model_state
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
CREATE TRIGGER master_tickets_no_delete BEFORE DELETE OR TRUNCATE ON master_tickets
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
CREATE TRIGGER child_reports_no_delete BEFORE DELETE OR TRUNCATE ON child_reports
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
CREATE TRIGGER departments_no_delete BEFORE DELETE OR TRUNCATE ON departments
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();

CREATE FUNCTION refuse_id_change() RETURNS trigger LANGUAGE plpgsql
  SET search_path = public, pg_catalog, pg_temp AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION '% ids never change', TG_TABLE_NAME;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER departments_id_fixed BEFORE UPDATE ON departments
  FOR EACH ROW EXECUTE FUNCTION refuse_id_change();
CREATE TRIGGER categories_id_fixed BEFORE UPDATE ON categories
  FOR EACH ROW EXECUTE FUNCTION refuse_id_change();
CREATE TRIGGER users_id_fixed BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION refuse_id_change();
CREATE TRIGGER master_tickets_id_fixed BEFORE UPDATE ON master_tickets
  FOR EACH ROW EXECUTE FUNCTION refuse_id_change();
CREATE TRIGGER child_reports_id_fixed BEFORE UPDATE ON child_reports
  FOR EACH ROW EXECUTE FUNCTION refuse_id_change();

-- Decisions rely on row locks, which are only sufficient at READ COMMITTED.
CREATE FUNCTION require_read_committed() RETURNS void LANGUAGE plpgsql
  SET search_path = public, pg_catalog, pg_temp AS $$
BEGIN
  IF current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'this change needs READ COMMITTED isolation, not %', current_setting('transaction_isolation');
  END IF;
END $$;

-- The database, not the client, assigns ids and times, and canonicalises uuid text.
-- Tickets are locked in id order first (both tickets of a merge or reject), then a
-- closing event settles the ticket's open reports, then the event gets its id.
CREATE FUNCTION ticket_events_prepare() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = public, pg_catalog, pg_temp AS $$
BEGIN
  PERFORM require_read_committed();
  NEW.from_value := NULLIF(NEW.from_value, '');
  IF NEW.kind IN ('department', 'reject', 'merge') THEN
    NEW.from_value := NEW.from_value::uuid::text;
    NEW.to_value := NEW.to_value::uuid::text;
  END IF;
  IF NEW.kind IN ('reject', 'merge') THEN
    PERFORM 1 FROM master_tickets
     WHERE id IN (NEW.master_ticket_id, NEW.to_value::uuid) ORDER BY id FOR NO KEY UPDATE;
  ELSIF NEW.kind <> 'comment' THEN
    PERFORM 1 FROM master_tickets WHERE id = NEW.master_ticket_id FOR NO KEY UPDATE;
  END IF;
  IF NEW.kind = 'status' AND NEW.from_value = 'resolved' AND NEW.to_value = 'closed' THEN
    -- Closing settles every report still open, one recorded decision per report, and the
    -- settlements get lower ids than the closing event itself.
    INSERT INTO ticket_events (master_ticket_id, child_report_id, user_id, kind, from_value, to_value)
      SELECT NEW.master_ticket_id, r.id, NEW.user_id, 'child_status', r.status, 'closed'
        FROM child_reports r
       WHERE r.master_ticket_id = NEW.master_ticket_id
         AND r.status IN ('open', 'in_progress', 'resolved');
  END IF;
  NEW.id := nextval('ticket_events_id_seq');
  NEW.created_at := clock_timestamp();
  RETURN NEW;
END $$;
CREATE TRIGGER ticket_events_prepare BEFORE INSERT ON ticket_events
  FOR EACH ROW EXECUTE FUNCTION ticket_events_prepare();

-- Writers are serialised until commit, so the highest id is the last committed change.
CREATE FUNCTION model_state_prepare() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = public, pg_catalog, pg_temp AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('secluva.model_state'));
  NEW.id := nextval('model_state_id_seq');
  NEW.created_at := clock_timestamp();
  IF NEW.key = 'settings' AND NOT EXISTS (
       SELECT 1 FROM users WHERE id = NEW.created_by_user_id AND role = 'admin') THEN
    RAISE EXCEPTION 'only an admin can change settings';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER model_state_prepare BEFORE INSERT ON model_state
  FOR EACH ROW EXECUTE FUNCTION model_state_prepare();

CREATE FUNCTION check_user_change() RETURNS trigger LANGUAGE plpgsql
  SET search_path = public, pg_catalog, pg_temp AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'a user''s role never changes';
  END IF;
  IF NEW.department_id IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW.department_id IS DISTINCT FROM OLD.department_id)
     AND NOT EXISTS (SELECT 1 FROM departments WHERE id = NEW.department_id AND is_active) THEN
    RAISE EXCEPTION 'department is not active';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER users_change_check BEFORE INSERT OR UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION check_user_change();

-- ---------------------------------------------------------------------------
-- Initial-state and guard triggers
-- ---------------------------------------------------------------------------
-- New tickets start open with no department and no staff urgency.
CREATE FUNCTION check_ticket_insert() RETURNS trigger LANGUAGE plpgsql
  SET search_path = public, pg_catalog, pg_temp AS $$
BEGIN
  IF NEW.status <> 'open' OR NEW.department_id IS NOT NULL OR NEW.staff_urgency IS NOT NULL THEN
    RAISE EXCEPTION 'a new ticket starts open, with no department and no staff urgency';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM categories WHERE id = NEW.category_id AND is_active) THEN
    RAISE EXCEPTION 'category is not active';
  END IF;
  NEW.created_at := clock_timestamp();
  RETURN NEW;
END $$;
CREATE TRIGGER master_tickets_insert_check BEFORE INSERT ON master_tickets
  FOR EACH ROW EXECUTE FUNCTION check_ticket_insert();

-- Workflow columns change only when the session user owns the table. The ticket_events
-- trigger runs as the owner (SECURITY DEFINER); a client-made trigger runs as the client.
CREATE FUNCTION is_table_owner(rel oid) RETURNS boolean LANGUAGE sql STABLE
  SET search_path = pg_catalog, pg_temp AS $$
  SELECT current_user::name = pg_get_userbyid(relowner) FROM pg_class WHERE oid = rel
$$;

CREATE FUNCTION guard_ticket_update() RETURNS trigger LANGUAGE plpgsql
  SET search_path = public, pg_catalog, pg_temp AS $$
BEGIN
  IF NOT is_table_owner(TG_RELID) AND (
       NEW.status IS DISTINCT FROM OLD.status
       OR NEW.department_id IS DISTINCT FROM OLD.department_id
       OR NEW.staff_urgency IS DISTINCT FROM OLD.staff_urgency) THEN
    RAISE EXCEPTION 'change status, department or urgency by inserting a ticket_event';
  END IF;
  IF NEW.category_id IS DISTINCT FROM OLD.category_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'category_id and created_at are immutable';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER master_tickets_guard BEFORE UPDATE ON master_tickets
  FOR EACH ROW EXECUTE FUNCTION guard_ticket_update();

-- A new report starts open, in an open ticket of its own category. The ticket row is
-- locked, so a decision on it cannot interleave. auto_master_ticket_id is the algorithm's
-- choice (equal to master_ticket_id) or NULL for a manual assignment.
CREATE FUNCTION check_report_insert() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = public, pg_catalog, pg_temp AS $$
BEGIN
  PERFORM require_read_committed();
  IF NEW.status <> 'open' THEN
    RAISE EXCEPTION 'a new report starts open';
  END IF;
  IF NEW.auto_master_ticket_id IS NOT NULL
     AND NEW.auto_master_ticket_id <> NEW.master_ticket_id THEN
    RAISE EXCEPTION 'auto_master_ticket_id must equal the first master_ticket_id, or be NULL';
  END IF;
  PERFORM 1 FROM master_tickets m
   WHERE m.id = NEW.master_ticket_id AND m.category_id = NEW.category_id
     AND m.status IN ('open', 'in_progress') FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'report must join an open ticket of its own category';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM categories WHERE id = NEW.category_id AND is_active) THEN
    RAISE EXCEPTION 'category is not active';
  END IF;
  IF NEW.department_suggestion_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM departments WHERE id = NEW.department_suggestion_id AND is_active) THEN
    RAISE EXCEPTION 'suggested department is not active';
  END IF;
  NEW.created_at := clock_timestamp();
  RETURN NEW;
END $$;
CREATE TRIGGER child_reports_insert_check BEFORE INSERT ON child_reports
  FOR EACH ROW EXECUTE FUNCTION check_report_insert();

CREATE FUNCTION guard_report_update() RETURNS trigger LANGUAGE plpgsql
  SET search_path = public, pg_catalog, pg_temp AS $$
BEGIN
  IF NOT is_table_owner(TG_RELID) AND (
       NEW.status IS DISTINCT FROM OLD.status
       OR NEW.master_ticket_id IS DISTINCT FROM OLD.master_ticket_id) THEN
    RAISE EXCEPTION 'change report status or ticket by inserting a ticket_event';
  END IF;
  IF NEW.auto_master_ticket_id IS DISTINCT FROM OLD.auto_master_ticket_id
     OR NEW.reporter_user_id IS DISTINCT FROM OLD.reporter_user_id
     OR NEW.category_id IS DISTINCT FROM OLD.category_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'auto_master_ticket_id, reporter_user_id, category_id and created_at are immutable';
  END IF;
  IF NOT is_table_owner(TG_RELID) AND (
       NEW.title IS DISTINCT FROM OLD.title
       OR NEW.description IS DISTINCT FROM OLD.description
       OR NEW.similarity_score IS DISTINCT FROM OLD.similarity_score
       OR NEW.urgency_score IS DISTINCT FROM OLD.urgency_score
       OR NEW.department_suggestion_id IS DISTINCT FROM OLD.department_suggestion_id) THEN
    RAISE EXCEPTION 'a report''s text, scores and suggestion are fixed at insert time';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER child_reports_guard BEFORE UPDATE ON child_reports
  FOR EACH ROW EXECUTE FUNCTION guard_report_update();

-- ---------------------------------------------------------------------------
-- Event application. AFTER INSERT, so a skipped insert (ON CONFLICT DO NOTHING)
-- changes nothing. Runs as the owner (SECURITY DEFINER). The tickets were locked in
-- ticket_events_prepare, so concurrent decisions on one ticket run one after the other
-- and a stale from_value fails. All ids are compared as uuid, never as text.
-- ---------------------------------------------------------------------------
CREATE FUNCTION apply_ticket_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
  SET search_path = public, pg_catalog, pg_temp AS $$
DECLARE
  t master_tickets%ROWTYPE;
  c child_reports%ROWTYPE;
  tgt master_tickets%ROWTYPE;
  actor users%ROWTYPE;
BEGIN
  IF NEW.kind = 'comment' THEN
    IF NEW.child_report_id IS NOT NULL AND NOT EXISTS (
         SELECT 1 FROM child_reports WHERE id = NEW.child_report_id
            AND master_ticket_id = NEW.master_ticket_id) THEN
      RAISE EXCEPTION 'the report does not belong to this ticket';
    END IF;
    RETURN NULL;  -- comments take no ticket lock, so they never join a lock cycle
  END IF;
  SELECT * INTO actor FROM users WHERE id = NEW.user_id;
  SELECT * INTO t FROM master_tickets WHERE id = NEW.master_ticket_id FOR NO KEY UPDATE;
  IF NEW.child_report_id IS NOT NULL THEN
    SELECT * INTO c FROM child_reports WHERE id = NEW.child_report_id FOR NO KEY UPDATE;
    IF c.master_ticket_id <> NEW.master_ticket_id THEN
      RAISE EXCEPTION 'the report does not belong to this ticket';
    END IF;
  END IF;

  -- A closed or merged ticket still takes verdicts, so evaluation never depends on the
  -- order in which staff finished their work.
  IF t.status IN ('closed', 'merged') AND NEW.kind <> 'verdict' THEN
    RAISE EXCEPTION 'a % ticket accepts comments only', t.status;
  END IF;
  IF actor.role NOT IN ('staff', 'admin')
     AND NOT (NEW.kind = 'child_status' AND NEW.to_value = 'withdrawn'
              AND c.reporter_user_id = actor.id) THEN
    RAISE EXCEPTION 'only staff or an admin can record this decision';
  END IF;

  IF NEW.kind = 'status' THEN
    IF (NEW.from_value, NEW.to_value) NOT IN (
         ('open', 'in_progress'), ('in_progress', 'resolved'), ('resolved', 'closed'),
         ('resolved', 'in_progress'), ('in_progress', 'open')) THEN
      RAISE EXCEPTION 'illegal status change % -> %', NEW.from_value, NEW.to_value;
    END IF;
    UPDATE master_tickets SET status = NEW.to_value
      WHERE id = NEW.master_ticket_id AND status = NEW.from_value;
    IF NOT FOUND THEN RAISE EXCEPTION 'stale status event'; END IF;

  ELSIF NEW.kind = 'department' THEN
    IF NOT EXISTS (SELECT 1 FROM departments WHERE id = NEW.to_value::uuid AND is_active) THEN
      RAISE EXCEPTION 'department does not exist or is not active';
    END IF;
    IF NEW.from_value::uuid IS NOT DISTINCT FROM NEW.to_value::uuid THEN
      RAISE EXCEPTION 'department did not change';
    END IF;
    UPDATE master_tickets SET department_id = NEW.to_value::uuid
      WHERE id = NEW.master_ticket_id
        AND department_id IS NOT DISTINCT FROM NEW.from_value::uuid;
    IF NOT FOUND THEN RAISE EXCEPTION 'stale department event'; END IF;

  ELSIF NEW.kind = 'urgency' THEN
    IF NEW.from_value IS NOT DISTINCT FROM NEW.to_value THEN
      RAISE EXCEPTION 'urgency did not change';
    END IF;
    UPDATE master_tickets SET staff_urgency = NEW.to_value
      WHERE id = NEW.master_ticket_id
        AND staff_urgency IS NOT DISTINCT FROM NEW.from_value;
    IF NOT FOUND THEN RAISE EXCEPTION 'stale urgency event'; END IF;

  ELSIF NEW.kind = 'child_status' THEN
    IF NEW.from_value IN ('closed', 'withdrawn') OR NEW.from_value IS NOT DISTINCT FROM NEW.to_value THEN
      RAISE EXCEPTION 'illegal report status change % -> %', NEW.from_value, NEW.to_value;
    END IF;
    UPDATE child_reports SET status = NEW.to_value
      WHERE id = NEW.child_report_id AND status = NEW.from_value;
    IF NOT FOUND THEN RAISE EXCEPTION 'stale report status event'; END IF;

  ELSIF NEW.kind = 'verdict' THEN
    IF c.auto_master_ticket_id IS NULL THEN
      RAISE EXCEPTION 'a manual placement is not graded';
    END IF;
    IF NEW.to_value NOT IN ('right', 'wrong') THEN
      RAISE EXCEPTION 'a verdict is right or wrong';
    END IF;

  ELSIF NEW.kind = 'reject' THEN
    IF c.status NOT IN ('open', 'in_progress') THEN
      RAISE EXCEPTION 'only an active report can be moved';
    END IF;
    IF NEW.from_value::uuid IS DISTINCT FROM NEW.master_ticket_id
       OR NEW.to_value::uuid = NEW.master_ticket_id THEN
      RAISE EXCEPTION 'reject must move the report out of this ticket to another one';
    END IF;
    SELECT * INTO tgt FROM master_tickets WHERE id = NEW.to_value::uuid FOR NO KEY UPDATE;
    IF NOT FOUND OR tgt.status NOT IN ('open', 'in_progress') OR tgt.category_id <> c.category_id THEN
      RAISE EXCEPTION 'the target ticket must be open and in the report''s category';
    END IF;
    UPDATE child_reports SET master_ticket_id = NEW.to_value::uuid
      WHERE id = NEW.child_report_id AND master_ticket_id = NEW.from_value::uuid;
    IF NOT FOUND THEN RAISE EXCEPTION 'stale reject event'; END IF;

  ELSIF NEW.kind = 'merge' THEN
    IF t.status NOT IN ('open', 'in_progress') THEN
      RAISE EXCEPTION 'only an open ticket can be merged away';
    END IF;
    IF NEW.to_value::uuid = NEW.master_ticket_id THEN
      RAISE EXCEPTION 'a ticket cannot merge into itself';
    END IF;
    SELECT * INTO tgt FROM master_tickets WHERE id = NEW.to_value::uuid FOR NO KEY UPDATE;
    IF NOT FOUND OR tgt.status NOT IN ('open', 'in_progress') OR tgt.category_id <> t.category_id THEN
      RAISE EXCEPTION 'the target ticket must be open and in the same category';
    END IF;
    UPDATE master_tickets SET status = 'merged' WHERE id = NEW.master_ticket_id;
    UPDATE child_reports SET master_ticket_id = NEW.to_value::uuid
      WHERE master_ticket_id = NEW.master_ticket_id;
  END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER ticket_events_apply AFTER INSERT ON ticket_events
  FOR EACH ROW EXECUTE FUNCTION apply_ticket_event();

-- ---------------------------------------------------------------------------
-- Views for the required reports (not tables)
-- ---------------------------------------------------------------------------
-- Latest value per key.
CREATE VIEW current_model_state AS
  SELECT DISTINCT ON (key) * FROM model_state ORDER BY key, id DESC;

-- Active tickets per department queue. Only active reports count (not withdrawn, resolved
-- or closed), so a ticket with no active report is in no queue. A ticket with a confirmed
-- department is in that queue only. An unassigned ticket is in every queue its active
-- reports suggest, and department_id IS NULL means nobody suggested one.
CREATE VIEW department_queue AS
  SELECT m.id AS master_ticket_id, m.department_id
    FROM master_tickets m
   WHERE m.status IN ('open', 'in_progress') AND m.department_id IS NOT NULL
     AND EXISTS (SELECT 1 FROM child_reports c
                  WHERE c.master_ticket_id = m.id AND c.status IN ('open', 'in_progress'))
  UNION
  SELECT m.id, c.department_suggestion_id
    FROM master_tickets m
    JOIN child_reports c ON c.master_ticket_id = m.id AND c.status IN ('open', 'in_progress')
   WHERE m.status IN ('open', 'in_progress') AND m.department_id IS NULL
     AND c.department_suggestion_id IS NOT NULL
  UNION
  SELECT m.id, NULL::uuid
    FROM master_tickets m
   WHERE m.status IN ('open', 'in_progress') AND m.department_id IS NULL
     AND EXISTS (SELECT 1 FROM child_reports c
                  WHERE c.master_ticket_id = m.id AND c.status IN ('open', 'in_progress'))
     AND NOT EXISTS (SELECT 1 FROM child_reports c
                      WHERE c.master_ticket_id = m.id AND c.status IN ('open', 'in_progress')
                        AND c.department_suggestion_id IS NOT NULL);

-- Priority inputs per active ticket, from active reports only.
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

-- Grading of the algorithm's placements from staff verdicts only (latest verdict wins).
-- Moves, rejects and merges never change a grade. Withdrawn and manual placements are
-- left out. precision = TP / (TP + FP), recall = TP / (TP + FN) over reviewed reports.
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

-- ---------------------------------------------------------------------------
-- Application role. The application logs in as secluva_app, which owns nothing,
-- cannot delete, and cannot update the history tables. No function can be called or
-- attached as a trigger by the application, except the owner check the guards use.
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'secluva_app') THEN
    CREATE ROLE secluva_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;  -- set its password outside this file
  ELSE
    ALTER ROLE secluva_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
END $$;
ALTER ROLE secluva_app SET default_transaction_isolation = 'read committed';
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO secluva_app;
GRANT EXECUTE ON FUNCTION is_table_owner(oid) TO secluva_app;
GRANT SELECT, INSERT ON ALL TABLES IN SCHEMA public TO secluva_app;
GRANT UPDATE ON master_tickets, child_reports, users, departments, categories TO secluva_app;
