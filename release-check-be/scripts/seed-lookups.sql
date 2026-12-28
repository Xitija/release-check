INSERT INTO public.statuses (status)
VALUES ('planned'), ('ongoing'), ('done')
ON CONFLICT (status) DO NOTHING;

INSERT INTO public.states (state)
VALUES ('active'), ('inactive')
ON CONFLICT (state) DO NOTHING;
