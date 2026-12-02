-- =============================================================================
-- AJJEM SAAS PLATFORM — Super Admin Monitoring, Enter/Exit Tracking & Account Bans
-- Migration: 007_super_admin_monitoring_and_bans.sql
-- =============================================================================

BEGIN;

-- 1. Account Banning & Activity Columns on users
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS banned_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS banned_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ban_reason TEXT,
  ADD COLUMN IF NOT EXISTS banned_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_ip TEXT,
  ADD COLUMN IF NOT EXISTS last_user_agent TEXT,
  ADD COLUMN IF NOT EXISTS login_count INT NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_users_is_banned ON public.users(is_banned);
CREATE INDEX IF NOT EXISTS idx_users_last_seen_at ON public.users(last_seen_at DESC);

-- 2. Shop Suspension Columns on shops
ALTER TABLE public.shops
  ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS suspended_reason TEXT,
  ADD COLUMN IF NOT EXISTS suspended_by UUID REFERENCES public.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_shops_is_active ON public.shops(is_active);

-- 3. Session Exit & Current Path Tracking on user_sessions
ALTER TABLE public.user_sessions
  ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS revoke_reason TEXT,
  ADD COLUMN IF NOT EXISTS revoked_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS current_path TEXT;

CREATE INDEX IF NOT EXISTS idx_user_sessions_active_last
  ON public.user_sessions(is_revoked, last_active_at DESC);

-- 4. Platform-wide User & Customer Activity Logs
CREATE TABLE IF NOT EXISTS public.user_activity_logs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID REFERENCES public.users(id) ON DELETE SET NULL,
  shop_id     UUID REFERENCES public.shops(id) ON DELETE SET NULL,
  session_id  UUID REFERENCES public.user_sessions(id) ON DELETE SET NULL,
  event_type  TEXT NOT NULL,
  category    TEXT NOT NULL DEFAULT 'activity',
  method      TEXT,
  path        TEXT,
  status_code INT,
  ip_address  TEXT,
  user_agent  TEXT,
  summary     TEXT,
  details     JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_activity_created_at ON public.user_activity_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_activity_user ON public.user_activity_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_activity_shop ON public.user_activity_logs(shop_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_activity_category ON public.user_activity_logs(category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_activity_event_type ON public.user_activity_logs(event_type, created_at DESC);

-- Lock down user_activity_logs with strict RLS (only service_role backend reads/writes)
ALTER TABLE public.user_activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_activity_logs FORCE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.user_activity_logs FROM anon, authenticated;

COMMIT;
