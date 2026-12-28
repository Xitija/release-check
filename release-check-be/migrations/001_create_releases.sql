CREATE SCHEMA IF NOT EXISTS public;

CREATE OR REPLACE FUNCTION public.set_current_timestamp_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  NEW."updated_at" = NOW();
  RETURN NEW;
END;
$function$;

CREATE TABLE IF NOT EXISTS public.states (
  state TEXT DEFAULT 'active'::text NOT NULL,
  CONSTRAINT states_pkey PRIMARY KEY (state)
);

CREATE TABLE IF NOT EXISTS public.statuses (
  status TEXT DEFAULT 'planned'::text NOT NULL,
  CONSTRAINT statuses_pkey PRIMARY KEY (status)
);

INSERT INTO public.states (state)
VALUES ('active'), ('inactive')
ON CONFLICT (state) DO NOTHING;

INSERT INTO public.statuses (status)
VALUES ('planned'), ('ongoing'), ('done')
ON CONFLICT (status) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.releases (
  id UUID NOT NULL,
  release_name CHARACTER VARYING NOT NULL,
  date TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
  status TEXT NOT NULL,
  additional_info TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  checks JSONB DEFAULT '{}'::jsonb NOT NULL,
  state TEXT DEFAULT 'active'::text NOT NULL,
  CONSTRAINT releases_pkey PRIMARY KEY (id),
  CONSTRAINT add_constraint_public_releases_state_fkey
    FOREIGN KEY (state) REFERENCES public.states (state)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT add_constraint_public_releases_status_fkey
    FOREIGN KEY (status) REFERENCES public.statuses (status)
    ON UPDATE RESTRICT ON DELETE RESTRICT
);

DROP TRIGGER IF EXISTS set_public_releases_updated_at ON public.releases;
CREATE TRIGGER set_public_releases_updated_at
BEFORE UPDATE ON public.releases
FOR EACH ROW
EXECUTE FUNCTION public.set_current_timestamp_updated_at();
