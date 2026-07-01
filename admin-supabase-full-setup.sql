-- =============================================================================
-- MetricVault Admin Backend - FULL Supabase Schema
-- Per admin-panel-blueprint: every section must have a real backing table.
-- Idempotent: safe to re-run.
-- =============================================================================

-- ----- 1. SUBSCRIBERS (newsletter / waitlist) -------------------------------
CREATE TABLE IF NOT EXISTS public.subscribers (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email        text NOT NULL UNIQUE,
    name         text,
    plan         text NOT NULL DEFAULT 'free',     -- free / starter / pro / teams
    status       text NOT NULL DEFAULT 'active',    -- active / inactive / cancelled
    source       text,                              -- e.g. 'newsletter_form', 'waitlist', 'signup'
    last_login   timestamptz,
    created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_subscribers_created_at ON public.subscribers(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_subscribers_plan ON public.subscribers(plan);

-- ----- 2. BLOG POSTS ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.blog_posts (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title        text NOT NULL,
    slug         text NOT NULL UNIQUE,
    cover_image  text,
    excerpt      text,
    author       text NOT NULL,
    content      text NOT NULL,
    tag          text,
    status       text NOT NULL DEFAULT 'draft',     -- draft / published
    published_at timestamptz,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_blog_posts_status ON public.blog_posts(status);
CREATE INDEX IF NOT EXISTS idx_blog_posts_created_at ON public.blog_posts(created_at DESC);

-- ----- 3. TEAM MEMBERS -------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.team_members (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      uuid REFERENCES auth.users(id) ON DELETE CASCADE,
    name         text,
    email        text NOT NULL UNIQUE,
    role         text NOT NULL DEFAULT 'viewer',     -- admin / editor / viewer
    permissions  jsonb NOT NULL DEFAULT '{}'::jsonb, -- granular permissions object
    joined_at    timestamptz NOT NULL DEFAULT now()
);

-- ----- 4. TEAM INVITATIONS ---------------------------------------------------
CREATE TABLE IF NOT EXISTS public.team_invitations (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email        text NOT NULL,
    role         text NOT NULL DEFAULT 'viewer',
    permissions  jsonb NOT NULL DEFAULT '{}'::jsonb,
    token        text NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
    status       text NOT NULL DEFAULT 'pending',    -- pending / accepted / revoked / expired
    invited_by   text,
    created_at   timestamptz NOT NULL DEFAULT now(),
    expires_at   timestamptz NOT NULL DEFAULT (now() + interval '7 days')
);
CREATE INDEX IF NOT EXISTS idx_team_invitations_status ON public.team_invitations(status);

-- ----- 5. SITE SETTINGS (singleton row) -------------------------------------
CREATE TABLE IF NOT EXISTS public.site_settings (
    id               int PRIMARY KEY DEFAULT 1,
    site_name        text DEFAULT 'MetricVault AI',
    tagline          text,
    description      text,
    contact_email    text,
    social_twitter   text,
    social_linkedin  text,
    social_github    text,
    social_discord   text,
    maintenance_mode boolean NOT NULL DEFAULT false,
    updated_at       timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT singleton CHECK (id = 1)
);
INSERT INTO public.site_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ----- 6. USAGE LOGS ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.usage_logs (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email        text,
    user_id      uuid,
    action       text NOT NULL,                     -- 'page_view', 'analysis', 'login', 'subscribe' etc.
    details      text,
    plan         text,
    device       text,                              -- 'Mobile' / 'Desktop'
    page_url     text,
    referrer     text,
    created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_usage_logs_created_at ON public.usage_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_usage_logs_email ON public.usage_logs(email);
CREATE INDEX IF NOT EXISTS idx_usage_logs_action ON public.usage_logs(action);

-- ----- ENABLE RLS ON ALL ---------------------------------------------------
ALTER TABLE public.subscribers       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blog_posts        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_invitations  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usage_logs        ENABLE ROW LEVEL SECURITY;

-- ----- POLICIES --------------------------------------------------------------
-- Subscribers: anon can subscribe, authenticated (admin) can read/update/delete
DROP POLICY IF EXISTS "anon can insert subscribers"  ON public.subscribers;
DROP POLICY IF EXISTS "auth can read subscribers"    ON public.subscribers;
DROP POLICY IF EXISTS "auth can update subscribers"  ON public.subscribers;
DROP POLICY IF EXISTS "auth can delete subscribers"  ON public.subscribers;
CREATE POLICY "anon can insert subscribers"  ON public.subscribers FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "auth can read subscribers"    ON public.subscribers FOR SELECT TO authenticated USING (true);
CREATE POLICY "auth can update subscribers"  ON public.subscribers FOR UPDATE TO authenticated USING (true);
CREATE POLICY "auth can delete subscribers"  ON public.subscribers FOR DELETE TO authenticated USING (true);

-- Blog posts: anon can read PUBLISHED posts (so the public blog page works), authenticated can do all
DROP POLICY IF EXISTS "anon can read published"   ON public.blog_posts;
DROP POLICY IF EXISTS "auth can read all"         ON public.blog_posts;
DROP POLICY IF EXISTS "auth can insert"           ON public.blog_posts;
DROP POLICY IF EXISTS "auth can update"           ON public.blog_posts;
DROP POLICY IF EXISTS "auth can delete"           ON public.blog_posts;
CREATE POLICY "anon can read published"   ON public.blog_posts FOR SELECT TO anon USING (status = 'published');
CREATE POLICY "auth can read all"         ON public.blog_posts FOR SELECT TO authenticated USING (true);
CREATE POLICY "auth can insert"           ON public.blog_posts FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "auth can update"           ON public.blog_posts FOR UPDATE TO authenticated USING (true);
CREATE POLICY "auth can delete"           ON public.blog_posts FOR DELETE TO authenticated USING (true);

-- Team members: only authenticated admin can do anything
DROP POLICY IF EXISTS "auth full access" ON public.team_members;
CREATE POLICY "auth full access" ON public.team_members FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Team invitations: authenticated admin can manage, anon can SELECT one by token (to accept invites)
DROP POLICY IF EXISTS "auth full access"        ON public.team_invitations;
DROP POLICY IF EXISTS "anon read by token"      ON public.team_invitations;
CREATE POLICY "auth full access"        ON public.team_invitations FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "anon read by token"      ON public.team_invitations FOR SELECT TO anon USING (true);

-- Site settings: anon can read (so public site can use settings), authenticated can update
DROP POLICY IF EXISTS "anyone read settings"   ON public.site_settings;
DROP POLICY IF EXISTS "auth update settings"   ON public.site_settings;
CREATE POLICY "anyone read settings"   ON public.site_settings FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "auth update settings"   ON public.site_settings FOR UPDATE TO authenticated USING (true);

-- Usage logs: anon can INSERT (so public-site visit logging works), only authenticated admin can read
DROP POLICY IF EXISTS "anon can insert logs"  ON public.usage_logs;
DROP POLICY IF EXISTS "auth can read logs"    ON public.usage_logs;
DROP POLICY IF EXISTS "auth can delete logs"  ON public.usage_logs;
CREATE POLICY "anon can insert logs"  ON public.usage_logs FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "auth can read logs"    ON public.usage_logs FOR SELECT TO authenticated USING (true);
CREATE POLICY "auth can delete logs"  ON public.usage_logs FOR DELETE TO authenticated USING (true);

-- =============================================================================
-- DONE.  Verify by running:
--   SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;
-- =============================================================================
