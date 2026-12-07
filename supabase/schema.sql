CREATE TABLE IF NOT EXISTS public.assets (
    id text NOT NULL,
    amount numeric NOT NULL,
    date date NOT NULL,
    title text DEFAULT '자산 기록'::text,
    notes text,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT assets_pkey PRIMARY KEY (id)
);
ALTER TABLE public.assets ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.honeypot_logs (
    id serial NOT NULL,
    attempt_email text,
    attempt_password text,
    client_ip text,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT honeypot_logs_pkey PRIMARY KEY (id)
);
ALTER TABLE public.honeypot_logs ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.ledgers (
    id text NOT NULL,
    type text NOT NULL,
    category text DEFAULT '기타'::text,
    title text NOT NULL,
    amount numeric DEFAULT 0,
    date date,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT ledgers_pkey PRIMARY KEY (id)
);
ALTER TABLE public.ledgers ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.places (
    id text NOT NULL,
    category text DEFAULT '기타'::text,
    title text NOT NULL,
    address text,
    lat numeric,
    lng numeric,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT places_pkey PRIMARY KEY (id)
);
ALTER TABLE public.places ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.schedules (
    id bigint NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    title text,
    context text,
    date date,
    end_date date,
    user_id uuid DEFAULT auth.uid(),
    CONSTRAINT schedules_pkey PRIMARY KEY (id),
    CONSTRAINT schedules_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id)
);
ALTER TABLE public.schedules ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.security_tree (
    id bigint NOT NULL,
    name text NOT NULL,
    parent_id bigint,
    CONSTRAINT security_tree_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES security_tree(id),
    CONSTRAINT security_tree_pkey PRIMARY KEY (id)
);
ALTER TABLE public.security_tree ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Enable all access for assets" ON public.assets AS PERMISSIVE FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "Allow anonymous inserts" ON public.honeypot_logs AS PERMISSIVE FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "Enable all access for ledgers" ON public.ledgers AS PERMISSIVE FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "Enable all access for places" ON public.places AS PERMISSIVE FOR ALL TO public USING (true) WITH CHECK (true);
CREATE POLICY "Users can delete their own schedules" ON public.schedules AS PERMISSIVE FOR DELETE TO authenticated USING ((auth.uid() = user_id));
CREATE POLICY "Users can insert their own schedules" ON public.schedules AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((auth.uid() = user_id));
CREATE POLICY "Users can update their own schedules" ON public.schedules AS PERMISSIVE FOR UPDATE TO authenticated USING ((auth.uid() = user_id));
CREATE POLICY "Users can view their own schedules" ON public.schedules AS PERMISSIVE FOR SELECT TO authenticated USING ((auth.uid() = user_id));
CREATE POLICY "free pass" ON public.security_tree AS PERMISSIVE FOR ALL TO authenticated USING ((auth.uid() = 'Your-uid'::uuid));