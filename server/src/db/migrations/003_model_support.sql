CREATE TABLE public.model_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
  model_type text NOT NULL
    CHECK (model_type IN ('tfidf', 'department_classifier', 'priority')),
  version text NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'active', 'retired')),
  configuration jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, model_type, version),
  FOREIGN KEY (tenant_id, created_by_user_id)
    REFERENCES public.tenant_memberships (tenant_id, user_id)
    ON DELETE SET NULL (created_by_user_id)
);

CREATE UNIQUE INDEX model_versions_one_active_per_type
  ON public.model_versions (tenant_id, model_type)
  WHERE status = 'active';

ALTER TABLE public.master_tickets
  ADD COLUMN model_version_id uuid,
  ADD CONSTRAINT master_tickets_model_version_fk
    FOREIGN KEY (tenant_id, model_version_id)
    REFERENCES public.model_versions (tenant_id, id)
    ON DELETE RESTRICT;

CREATE TABLE public.model_vocabulary (
  tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
  model_version_id uuid NOT NULL,
  feature text NOT NULL,
  document_frequency integer NOT NULL CHECK (document_frequency >= 0),
  idf_weight numeric NOT NULL CHECK (idf_weight >= 0),
  PRIMARY KEY (tenant_id, model_version_id, feature),
  FOREIGN KEY (tenant_id, model_version_id)
    REFERENCES public.model_versions (tenant_id, id)
    ON DELETE CASCADE
);

CREATE TABLE public.model_class_weights (
  tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
  model_version_id uuid NOT NULL,
  department_id uuid NOT NULL,
  feature text NOT NULL,
  token_count integer NOT NULL CHECK (token_count >= 0),
  log_probability numeric NOT NULL,
  PRIMARY KEY (tenant_id, model_version_id, department_id, feature),
  FOREIGN KEY (tenant_id, model_version_id)
    REFERENCES public.model_versions (tenant_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, department_id)
    REFERENCES public.departments (tenant_id, id)
    ON DELETE CASCADE
);

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
  recipient_user_id uuid NOT NULL,
  master_ticket_id uuid,
  notification_type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  FOREIGN KEY (tenant_id, recipient_user_id)
    REFERENCES public.tenant_memberships (tenant_id, user_id)
    ON DELETE CASCADE,
  FOREIGN KEY (tenant_id, master_ticket_id)
    REFERENCES public.master_tickets (tenant_id, id)
    ON DELETE CASCADE
);

CREATE INDEX notifications_unread_idx
  ON public.notifications (tenant_id, recipient_user_id, created_at DESC)
  WHERE read_at IS NULL;

CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants (id) ON DELETE CASCADE,
  actor_user_id uuid,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, actor_user_id)
    REFERENCES public.tenant_memberships (tenant_id, user_id)
    ON DELETE SET NULL (actor_user_id)
);

CREATE INDEX audit_logs_entity_created_idx
  ON public.audit_logs (tenant_id, entity_type, entity_id, created_at DESC);
