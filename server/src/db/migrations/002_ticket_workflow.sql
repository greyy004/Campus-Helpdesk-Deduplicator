CREATE TABLE public.master_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
  category_id uuid NOT NULL,
  department_id uuid,
  title text NOT NULL,
  summary text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  priority_score numeric(5, 2) NOT NULL DEFAULT 0
    CHECK (priority_score >= 0 AND priority_score <= 100),
  urgency_level text NOT NULL DEFAULT 'normal'
    CHECK (urgency_level IN ('normal', 'high', 'critical')),
  centroid_vector jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, category_id)
    REFERENCES public.categories (tenant_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, department_id)
    REFERENCES public.departments (tenant_id, id)
    ON DELETE RESTRICT,
  CHECK (
    (status IN ('open', 'in_progress') AND resolved_at IS NULL)
    OR (status IN ('resolved', 'closed') AND resolved_at IS NOT NULL)
  )
);

CREATE INDEX master_tickets_triage_idx
  ON public.master_tickets (tenant_id, status, priority_score DESC);

CREATE INDEX master_tickets_category_created_idx
  ON public.master_tickets (tenant_id, category_id, created_at DESC);

CREATE TABLE public.child_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
  master_ticket_id uuid NOT NULL,
  reporter_user_id uuid NOT NULL,
  category_id uuid NOT NULL,
  department_suggestion_id uuid,
  title text NOT NULL,
  description text NOT NULL,
  similarity_score numeric(6, 5)
    CHECK (similarity_score >= 0 AND similarity_score <= 1),
  classification_confidence numeric(6, 5)
    CHECK (classification_confidence >= 0 AND classification_confidence <= 1),
  urgency_score numeric(6, 5) NOT NULL DEFAULT 0
    CHECK (urgency_score >= 0 AND urgency_score <= 1),
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_progress', 'resolved', 'closed', 'withdrawn')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, master_ticket_id)
    REFERENCES public.master_tickets (tenant_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, reporter_user_id)
    REFERENCES public.tenant_memberships (tenant_id, user_id)
    ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, category_id)
    REFERENCES public.categories (tenant_id, id)
    ON DELETE RESTRICT,
  FOREIGN KEY (tenant_id, department_suggestion_id)
    REFERENCES public.departments (tenant_id, id)
    ON DELETE RESTRICT,
  CHECK (
    (status IN ('resolved', 'closed') AND resolved_at IS NOT NULL)
    OR (status IN ('open', 'in_progress', 'withdrawn') AND resolved_at IS NULL)
  )
);

CREATE INDEX child_reports_ticket_created_idx
  ON public.child_reports (tenant_id, master_ticket_id, created_at DESC);

CREATE INDEX child_reports_reporter_created_idx
  ON public.child_reports (tenant_id, reporter_user_id, created_at DESC);

CREATE TABLE public.ticket_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
  master_ticket_id uuid NOT NULL,
  author_user_id uuid NOT NULL,
  visibility text NOT NULL DEFAULT 'reporter'
    CHECK (visibility IN ('reporter', 'staff')),
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  FOREIGN KEY (tenant_id, master_ticket_id)
    REFERENCES public.master_tickets (tenant_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, author_user_id)
    REFERENCES public.tenant_memberships (tenant_id, user_id)
    ON DELETE RESTRICT
);

CREATE INDEX ticket_comments_ticket_created_idx
  ON public.ticket_comments (tenant_id, master_ticket_id, created_at);

CREATE TABLE public.master_ticket_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
  master_ticket_id uuid NOT NULL,
  changed_by_user_id uuid,
  previous_status text
    CHECK (previous_status IN ('open', 'in_progress', 'resolved', 'closed')),
  new_status text NOT NULL
    CHECK (new_status IN ('open', 'in_progress', 'resolved', 'closed')),
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, master_ticket_id)
    REFERENCES public.master_tickets (tenant_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, changed_by_user_id)
    REFERENCES public.tenant_memberships (tenant_id, user_id)
    ON DELETE SET NULL (changed_by_user_id)
);

CREATE INDEX master_ticket_status_history_created_idx
  ON public.master_ticket_status_history (tenant_id, master_ticket_id, created_at);

CREATE TABLE public.child_report_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
  child_report_id uuid NOT NULL,
  changed_by_user_id uuid,
  previous_status text
    CHECK (previous_status IN ('open', 'in_progress', 'resolved', 'closed', 'withdrawn')),
  new_status text NOT NULL
    CHECK (new_status IN ('open', 'in_progress', 'resolved', 'closed', 'withdrawn')),
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, child_report_id)
    REFERENCES public.child_reports (tenant_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, changed_by_user_id)
    REFERENCES public.tenant_memberships (tenant_id, user_id)
    ON DELETE SET NULL (changed_by_user_id)
);

CREATE INDEX child_report_status_history_created_idx
  ON public.child_report_status_history (tenant_id, child_report_id, created_at);

CREATE TABLE public.master_ticket_followers (
  tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
  master_ticket_id uuid NOT NULL,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, master_ticket_id, user_id),
  FOREIGN KEY (tenant_id, master_ticket_id)
    REFERENCES public.master_tickets (tenant_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, user_id)
    REFERENCES public.tenant_memberships (tenant_id, user_id)
    ON DELETE CASCADE
);

CREATE TABLE public.duplicate_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
  child_report_id uuid NOT NULL,
  candidate_master_ticket_id uuid NOT NULL,
  decided_by_user_id uuid NOT NULL,
  decision text NOT NULL CHECK (decision IN ('confirmed', 'rejected', 'reassigned')),
  similarity_score numeric(6, 5)
    CHECK (similarity_score >= 0 AND similarity_score <= 1),
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, child_report_id)
    REFERENCES public.child_reports (tenant_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, candidate_master_ticket_id)
    REFERENCES public.master_tickets (tenant_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, decided_by_user_id)
    REFERENCES public.tenant_memberships (tenant_id, user_id)
    ON DELETE RESTRICT
);

CREATE INDEX duplicate_decisions_report_created_idx
  ON public.duplicate_decisions (tenant_id, child_report_id, created_at DESC);

CREATE TABLE public.attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
  child_report_id uuid NOT NULL,
  uploaded_by_user_id uuid NOT NULL,
  storage_key text NOT NULL,
  original_filename text NOT NULL,
  media_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, child_report_id)
    REFERENCES public.child_reports (tenant_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, uploaded_by_user_id)
    REFERENCES public.tenant_memberships (tenant_id, user_id)
    ON DELETE RESTRICT,
  UNIQUE (tenant_id, storage_key)
);
