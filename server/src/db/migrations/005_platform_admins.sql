CREATE TABLE public.platform_admins (
  user_id uuid PRIMARY KEY
    REFERENCES public.users (id)
    ON DELETE CASCADE,
  granted_by_user_id uuid
    REFERENCES public.users (id)
    ON DELETE SET NULL,
  granted_at timestamptz NOT NULL DEFAULT now()
);
