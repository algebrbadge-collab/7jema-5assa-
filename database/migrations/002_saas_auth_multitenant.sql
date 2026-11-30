-- =============================================================================
-- AJJEM SAAS PLATFORM — Multi-Tenant Auth, Security PIN, Invitations & Bookings
-- Migration: 002_saas_auth_multitenant.sql
-- =============================================================================

-- 1. SHOPS (Tenants)
CREATE TABLE IF NOT EXISTS shops (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL,
  name_ar         TEXT,
  slug            TEXT UNIQUE,
  logo_url        TEXT,
  phone           TEXT,
  address         TEXT,
  working_hours   TEXT DEFAULT '09:00 - 21:00',
  description     TEXT,
  pin_hash        TEXT, -- bcrypt hashed 4-6 digit PIN
  pin_enabled     BOOLEAN NOT NULL DEFAULT true,
  pin_settings    JSONB DEFAULT '{"require_for_reports":true,"require_for_rates":true,"require_for_void":true}',
  owner_id        UUID,
  is_active       BOOLEAN NOT NULL DEFAULT true,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed Flagship Shop for existing data compatibility
INSERT INTO shops (id, name, name_ar, slug, phone, address, working_hours, pin_enabled)
VALUES (
  '00000000-0000-0000-0000-000000000001',
  'AJJEM Flagship Barbershop',
  'صالون عجم الأصلي للحلاقة',
  'flagship',
  '+216 20 000 001',
  'شارع الحبيب بورقيبة، تونس العاصمة',
  '08:00 - 22:00',
  true
)
ON CONFLICT (id) DO NOTHING;

-- 2. USERS
CREATE TABLE IF NOT EXISTS users (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id             UUID REFERENCES shops(id) ON DELETE SET NULL,
  email               TEXT NOT NULL UNIQUE,
  password_hash       TEXT NOT NULL,
  full_name           TEXT NOT NULL,
  phone               TEXT,
  role                TEXT NOT NULL CHECK (role IN ('owner', 'barber', 'customer', 'admin')),
  barber_id           UUID, -- Links to barbers table if role = 'barber'
  is_verified         BOOLEAN NOT NULL DEFAULT false,
  verification_token  TEXT,
  reset_token         TEXT,
  reset_token_expiry  TIMESTAMPTZ,
  two_factor_enabled  BOOLEAN NOT NULL DEFAULT false,
  two_factor_secret   TEXT,
  failed_pin_attempts INT NOT NULL DEFAULT 0,
  pin_locked_until    TIMESTAMPTZ,
  last_login_at       TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_shop_id ON users(shop_id);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- 3. BARBER INVITATIONS
CREATE TABLE IF NOT EXISTS barber_invitations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id         UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  token           TEXT NOT NULL UNIQUE,
  barber_name     TEXT NOT NULL,
  email           TEXT,
  phone           TEXT,
  commission_rate NUMERIC(5,2) NOT NULL DEFAULT 50.00,
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'expired', 'revoked')),
  expires_at      TIMESTAMPTZ NOT NULL,
  accepted_at     TIMESTAMPTZ,
  created_by      UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_invitations_token ON barber_invitations(token);
CREATE INDEX IF NOT EXISTS idx_invitations_shop_id ON barber_invitations(shop_id);

-- 4. APPOINTMENTS (Online Customer Booking)
CREATE TABLE IF NOT EXISTS appointments (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id           UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  customer_id       UUID REFERENCES users(id) ON DELETE SET NULL,
  customer_name     TEXT NOT NULL,
  customer_phone    TEXT NOT NULL,
  barber_id         UUID REFERENCES barbers(id) ON DELETE SET NULL,
  service_id        UUID REFERENCES services(id) ON DELETE SET NULL,
  appointment_date  DATE NOT NULL,
  appointment_time  TEXT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('pending', 'confirmed', 'completed', 'cancelled')),
  total_price       NUMERIC(10,3) NOT NULL DEFAULT 0,
  notes             TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_appointments_shop_date ON appointments(shop_id, appointment_date);

-- 5. USER SESSIONS & ACTIVE DEVICES
CREATE TABLE IF NOT EXISTS user_sessions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash      TEXT NOT NULL,
  device_info     TEXT,
  ip_address      TEXT,
  last_active_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at      TIMESTAMPTZ NOT NULL,
  is_revoked      BOOLEAN NOT NULL DEFAULT false,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON user_sessions(user_id);

-- 6. SECURITY & AUDIT LOGS
CREATE TABLE IF NOT EXISTS security_logs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id     UUID REFERENCES shops(id) ON DELETE SET NULL,
  user_id     UUID REFERENCES users(id) ON DELETE SET NULL,
  event_type  TEXT NOT NULL,
  ip_address  TEXT,
  user_agent  TEXT,
  details     JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_security_logs_shop ON security_logs(shop_id, created_at DESC);

-- 7. MULTI-TENANT COLUMN ADDITIONS (Backward Compatible)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='barbers' AND column_name='shop_id') THEN
    ALTER TABLE barbers ADD COLUMN shop_id UUID REFERENCES shops(id) DEFAULT '00000000-0000-0000-0000-000000000001';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='services' AND column_name='shop_id') THEN
    ALTER TABLE services ADD COLUMN shop_id UUID REFERENCES shops(id) DEFAULT '00000000-0000-0000-0000-000000000001';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='transactions' AND column_name='shop_id') THEN
    ALTER TABLE transactions ADD COLUMN shop_id UUID REFERENCES shops(id) DEFAULT '00000000-0000-0000-0000-000000000001';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='expenses' AND column_name='shop_id') THEN
    ALTER TABLE expenses ADD COLUMN shop_id UUID REFERENCES shops(id) DEFAULT '00000000-0000-0000-0000-000000000001';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='expense_categories' AND column_name='shop_id') THEN
    ALTER TABLE expense_categories ADD COLUMN shop_id UUID REFERENCES shops(id) DEFAULT '00000000-0000-0000-0000-000000000001';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='barber_payments' AND column_name='shop_id') THEN
    ALTER TABLE barber_payments ADD COLUMN shop_id UUID REFERENCES shops(id) DEFAULT '00000000-0000-0000-0000-000000000001';
  END IF;
END $$;
