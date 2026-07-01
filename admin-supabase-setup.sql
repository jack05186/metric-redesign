-- =====================================================================
-- MetricVault Admin Backend — Supabase SQL Setup
-- =====================================================================
-- Run this in the Supabase SQL editor to create the three tables that
-- power the new Messages and Bug Reports sections in admin.html.
--
-- Project: cnjycxhmnepvqsuyrwem
-- SQL Editor: https://supabase.com/dashboard/project/cnjycxhmnepvqsuyrwem/sql/new
-- =====================================================================

-- -----------------------------------------------
-- 1) contact_messages — Messages from founder widget
-- -----------------------------------------------
CREATE TABLE IF NOT EXISTS public.contact_messages (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name        text,
    email       text NOT NULL,
    subject     text,
    body        text NOT NULL,
    source      text DEFAULT 'founder_widget',
    page_url    text,
    read        boolean NOT NULL DEFAULT false,
    responded   boolean NOT NULL DEFAULT false,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS contact_messages_created_idx ON public.contact_messages (created_at DESC);
CREATE INDEX IF NOT EXISTS contact_messages_read_idx    ON public.contact_messages (read);

-- -----------------------------------------------
-- 2) bug_reports — Bug/Feature/UI reports from widget
-- -----------------------------------------------
CREATE TABLE IF NOT EXISTS public.bug_reports (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email        text,
    category     text NOT NULL DEFAULT 'bug',   -- bug | feature | ui | performance | other
    description  text NOT NULL,
    page_url     text,
    user_agent   text,
    status       text NOT NULL DEFAULT 'open',  -- open | resolved
    read         boolean NOT NULL DEFAULT false,
    created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bug_reports_created_idx  ON public.bug_reports (created_at DESC);
CREATE INDEX IF NOT EXISTS bug_reports_status_idx   ON public.bug_reports (status);
CREATE INDEX IF NOT EXISTS bug_reports_category_idx ON public.bug_reports (category);

-- -----------------------------------------------
-- Row Level Security — public can insert (so the widget works),
-- only authenticated admins can read / update / delete.
-- -----------------------------------------------
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bug_reports      ENABLE ROW LEVEL SECURITY;

-- Anyone (anon) can INSERT
DROP POLICY IF EXISTS "anon can insert contact_messages" ON public.contact_messages;
CREATE POLICY "anon can insert contact_messages"
    ON public.contact_messages
    FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

DROP POLICY IF EXISTS "anon can insert bug_reports" ON public.bug_reports;
CREATE POLICY "anon can insert bug_reports"
    ON public.bug_reports
    FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

-- Only authenticated admin can SELECT / UPDATE / DELETE
-- (Admin auth is enforced client-side in admin.html; if you want
-- tighter security, add email-based policies using auth.jwt()->>'email')
DROP POLICY IF EXISTS "auth can read contact_messages" ON public.contact_messages;
CREATE POLICY "auth can read contact_messages"
    ON public.contact_messages
    FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "auth can update contact_messages" ON public.contact_messages;
CREATE POLICY "auth can update contact_messages"
    ON public.contact_messages
    FOR UPDATE
    TO authenticated
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "auth can delete contact_messages" ON public.contact_messages;
CREATE POLICY "auth can delete contact_messages"
    ON public.contact_messages
    FOR DELETE
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "auth can read bug_reports" ON public.bug_reports;
CREATE POLICY "auth can read bug_reports"
    ON public.bug_reports
    FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "auth can update bug_reports" ON public.bug_reports;
CREATE POLICY "auth can update bug_reports"
    ON public.bug_reports
    FOR UPDATE
    TO authenticated
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "auth can delete bug_reports" ON public.bug_reports;
CREATE POLICY "auth can delete bug_reports"
    ON public.bug_reports
    FOR DELETE
    TO authenticated
    USING (true);

-- -----------------------------------------------
-- Optional: seed a test row so you can verify the admin page renders
-- (You can delete these from the UI once everything works)
-- -----------------------------------------------
-- INSERT INTO public.contact_messages (name, email, subject, body)
-- VALUES ('Test User', 'test@example.com', 'Test message', 'Hello Albert, just making sure the admin backend works!');
--
-- INSERT INTO public.bug_reports (email, category, description, page_url)
-- VALUES ('test@example.com', 'bug', 'Test bug report — this is just a setup verification.', 'https://metricvaultai.com/dashboard');
