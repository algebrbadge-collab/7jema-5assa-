-- =============================================================================
-- AJJEM BARBERSHOP — Financial Management System
-- Supabase / PostgreSQL Schema  |  Production-Ready  |  v2.0
-- =============================================================================
--
-- Currency  : TND (Tunisian Dinar) — NUMERIC(10,3) stores millimes (3 dp)
-- Timezone  : All timestamps stored as TIMESTAMPTZ (UTC-aware)
-- Snapshots : Prices & commission rates are FROZEN at transaction time.
--             Never rely on current services.price or barbers.commission_rate
--             to reconstruct historical financials.
--
-- Tables (9)  : barbers, commission_rate_history, services, transactions,
--               expense_categories, expenses, barber_payments,
--               audit_log, settings
-- Views  (5)  : barber_commission_summary, financial_summary,
--               monthly_revenue_breakdown, daily_snapshots, unpaid_expenses
-- Triggers(5) : updated_at (×4 tables), commission history capture,
--               void timestamp, audit log (transactions, expenses, payments)
--
-- HOW TO RUN : Paste the entire file into the Supabase SQL Editor and
--              click "Run".  Safe to re-run (uses IF NOT EXISTS / OR REPLACE).
-- =============================================================================

-- -------------------------------------------------------------------------
-- 0. EXTENSIONS
-- -------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS "pgcrypto";   -- gen_random_uuid() safety net
CREATE EXTENSION IF NOT EXISTS "unaccent";   -- accent-insensitive full-text search


-- =============================================================================
-- 1. SETTINGS
-- =============================================================================
-- Shop-level configuration stored in the database so all clients (web, mobile,
-- future POS) share a single source of truth.
-- Only one row is ever expected; enforced by the UNIQUE constraint on key.
-- =============================================================================
CREATE TABLE IF NOT EXISTS settings (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  key             TEXT        NOT NULL UNIQUE,  -- config key, e.g. 'shop_name'
  value           TEXT,                         -- config value as text
  description     TEXT,                         -- human-readable explanation
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE  settings             IS 'Key-value store for shop-wide configuration (name, timezone, currency display, logo URL, etc.).';
COMMENT ON COLUMN settings.key         IS 'Unique config key. Treat as an enum: shop_name, shop_name_ar, timezone, currency_symbol, logo_url, vat_rate.';
COMMENT ON COLUMN settings.value       IS 'Config value serialised as text. Cast in application layer as needed.';

-- Default shop settings
INSERT INTO settings (key, value, description) VALUES
  ('shop_name',       'AJJEM Barbershop',  'Display name of the shop (English/French)'),
  ('shop_name_ar',    'حلاقة عجم',         'Display name of the shop (Arabic)'),
  ('timezone',        'Africa/Tunis',       'IANA timezone string used for date display and reports'),
  ('currency_symbol', 'TND',               'ISO 4217 currency code displayed in UI'),
  ('currency_decimal','3',                 'Number of decimal places for currency (3 = millimes)'),
  ('logo_url',        '',                  'URL of the shop logo image (Supabase Storage or external)'),
  ('vat_rate',        '0',                 'VAT percentage; 0 means VAT is not charged')
ON CONFLICT (key) DO NOTHING;


-- =============================================================================
-- 2. BARBERS
-- =============================================================================
-- Represents each barber working in the shop.
-- commission_rate is the CURRENT rate; every historical change is logged
-- automatically in commission_rate_history by trigger trg_barbers_commission_history.
-- The rate stored here is used ONLY as the default when inserting new
-- transactions — snapshots make past records permanently accurate.
-- =============================================================================
CREATE TABLE IF NOT EXISTS barbers (
  id              UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT         NOT NULL,
  name_ar         TEXT,                             -- Arabic display name
  phone           TEXT,
  commission_rate NUMERIC(5,2) NOT NULL DEFAULT 50.00
                    CHECK (commission_rate >= 0 AND commission_rate <= 100),
  is_active       BOOLEAN      NOT NULL DEFAULT true,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

  -- Full-text search vector (auto-maintained by trigger)
  search_vector   TSVECTOR GENERATED ALWAYS AS (
    to_tsvector('simple', COALESCE(name, '') || ' ' || COALESCE(name_ar, ''))
  ) STORED
);

COMMENT ON TABLE  barbers                 IS 'Barber profiles. commission_rate here is the CURRENT rate only; see commission_rate_history for the full audit trail.';
COMMENT ON COLUMN barbers.commission_rate IS 'Current commission percentage (0–100). E.g. 50.00 = 50 %.';
COMMENT ON COLUMN barbers.name_ar        IS 'Arabic name used for bilingual UI/reports.';
COMMENT ON COLUMN barbers.search_vector  IS 'Auto-maintained tsvector for full-text search on name and name_ar.';

-- Full-text search index on barber names
CREATE INDEX IF NOT EXISTS idx_barbers_search
  ON barbers USING GIN (search_vector);

CREATE INDEX IF NOT EXISTS idx_barbers_is_active
  ON barbers (is_active);


-- =============================================================================
-- 3. COMMISSION RATE HISTORY
-- =============================================================================
-- Immutable audit trail of every commission rate change per barber.
-- Rows are inserted automatically by trigger trg_barbers_commission_history.
-- Application code can also insert rows directly with richer notes/changed_by.
-- NEVER delete or update rows in this table.
-- =============================================================================
CREATE TABLE IF NOT EXISTS commission_rate_history (
  id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  barber_id   UUID         NOT NULL REFERENCES barbers(id) ON DELETE RESTRICT,
  old_rate    NUMERIC(5,2)             -- NULL on the very first entry for a barber
                CHECK (old_rate IS NULL OR (old_rate >= 0 AND old_rate <= 100)),
  new_rate    NUMERIC(5,2) NOT NULL
                CHECK (new_rate >= 0 AND new_rate <= 100),
  changed_by  TEXT         NOT NULL DEFAULT 'owner',
  changed_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  notes       TEXT
);

COMMENT ON TABLE  commission_rate_history          IS 'Immutable log of every commission rate change. Never delete or update rows.';
COMMENT ON COLUMN commission_rate_history.old_rate IS 'Rate before the change; NULL when the barber is first created.';
COMMENT ON COLUMN commission_rate_history.new_rate IS 'Rate after the change.';

CREATE INDEX IF NOT EXISTS idx_crh_barber_id
  ON commission_rate_history (barber_id, changed_at DESC);


-- =============================================================================
-- 4. SERVICES
-- =============================================================================
-- Catalogue of services offered (haircuts, beard trims, etc.).
-- The price column holds the CURRENT list price.
-- Actual revenue is tracked via the frozen snapshot columns in transactions;
-- this table's price is used only as the default when creating new transactions.
-- =============================================================================
CREATE TABLE IF NOT EXISTS services (
  id               UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  name             TEXT          NOT NULL,
  name_ar          TEXT,
  price            NUMERIC(10,3) NOT NULL CHECK (price > 0),
  duration_minutes INTEGER       NOT NULL DEFAULT 30 CHECK (duration_minutes > 0),
  is_active        BOOLEAN       NOT NULL DEFAULT true,
  created_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW(),

  -- Full-text search vector
  search_vector    TSVECTOR GENERATED ALWAYS AS (
    to_tsvector('simple', COALESCE(name, '') || ' ' || COALESCE(name_ar, ''))
  ) STORED
);

COMMENT ON TABLE  services              IS 'Service catalogue. price is the current list price; past transaction prices are preserved in service_price_snapshot.';
COMMENT ON COLUMN services.price        IS 'Current list price in TND (3 decimal places = millimes).';
COMMENT ON COLUMN services.search_vector IS 'Auto-maintained tsvector for full-text search on service name and name_ar.';

CREATE INDEX IF NOT EXISTS idx_services_search
  ON services USING GIN (search_vector);

CREATE INDEX IF NOT EXISTS idx_services_is_active
  ON services (is_active);


-- =============================================================================
-- 5. TRANSACTIONS
-- =============================================================================
-- Core revenue record. Each row = one service performed by one barber.
--
-- ┌─ SNAPSHOT DISCIPLINE ─────────────────────────────────────────────────────┐
-- │ service_name_snapshot    — copied from services.name   at insert time     │
-- │ service_price_snapshot   — copied from services.price  at insert time     │
-- │ commission_rate_snapshot — copied from barbers.commission_rate at insert  │
-- │ commission_amount        — STORED: price_snapshot × rate_snapshot / 100   │
-- │ shop_share               — STORED: price_snapshot − commission_amount      │
-- │                                                                            │
-- │ Even if the service price or barber rate changes tomorrow, past            │
-- │ transactions remain permanently correct.                                  │
-- └────────────────────────────────────────────────────────────────────────────┘
--
-- Voiding: set is_void = true + void_reason. NEVER hard-delete revenue rows.
-- Changes to this table are automatically written to audit_log by trigger.
-- =============================================================================
CREATE TABLE IF NOT EXISTS transactions (
  id                        UUID          PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Soft references — snapshots preserve financials even if service is deleted
  barber_id                 UUID          NOT NULL REFERENCES barbers(id)  ON DELETE RESTRICT,
  service_id                UUID          REFERENCES services(id)           ON DELETE SET NULL,

  -- Frozen snapshots at time of transaction
  service_name_snapshot     TEXT          NOT NULL,
  service_price_snapshot    NUMERIC(10,3) NOT NULL CHECK (service_price_snapshot > 0),
  commission_rate_snapshot  NUMERIC(5,2)  NOT NULL
                              CHECK (commission_rate_snapshot >= 0 AND commission_rate_snapshot <= 100),

  -- Computed financials (stored, not derived, for immutability)
  commission_amount         NUMERIC(10,3) NOT NULL CHECK (commission_amount >= 0),
  shop_share                NUMERIC(10,3) NOT NULL CHECK (shop_share >= 0),

  -- Payment tracking
  payment_method            TEXT          NOT NULL DEFAULT 'cash'
                              CHECK (payment_method IN ('cash', 'bank_transfer', 'other')),
  payment_status            TEXT          NOT NULL DEFAULT 'paid'
                              CHECK (payment_status IN ('paid', 'unpaid', 'partial')),
  amount_collected          NUMERIC(10,3) NOT NULL DEFAULT 0
                              CHECK (amount_collected >= 0),

  notes                     TEXT,
  transaction_date          TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  created_at                TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at                TIMESTAMPTZ   NOT NULL DEFAULT NOW(),

  -- Soft-delete / voiding
  is_void                   BOOLEAN       NOT NULL DEFAULT false,
  void_reason               TEXT,
  voided_at                 TIMESTAMPTZ,

  -- Integrity constraints
  CONSTRAINT chk_txn_void_requires_reason CHECK (
    (is_void = false) OR (void_reason IS NOT NULL)
  ),
  -- commission + shop_share must equal the snapshot price (within millime rounding)
  CONSTRAINT chk_txn_split_balances CHECK (
    ABS((commission_amount + shop_share) - service_price_snapshot) < 0.002
  )
);

COMMENT ON TABLE  transactions                       IS 'Revenue records. All monetary fields use frozen snapshots — never re-derive from live catalogue.';
COMMENT ON COLUMN transactions.commission_amount     IS 'Earned commission = service_price_snapshot × commission_rate_snapshot / 100. Stored immutably at transaction time.';
COMMENT ON COLUMN transactions.shop_share            IS 'Shop gross = service_price_snapshot − commission_amount. Stored immutably.';
COMMENT ON COLUMN transactions.amount_collected      IS 'Cash actually received; may differ from price (tips, partial payments, rounds).';
COMMENT ON COLUMN transactions.is_void               IS 'Soft-delete flag. When true, row is excluded from all financial summaries. Set void_reason too.';
COMMENT ON COLUMN transactions.voided_at             IS 'Auto-set by trigger when is_void flips to true.';

-- Indexes
CREATE INDEX IF NOT EXISTS idx_transactions_barber_id
  ON transactions (barber_id);

CREATE INDEX IF NOT EXISTS idx_transactions_service_id
  ON transactions (service_id);

CREATE INDEX IF NOT EXISTS idx_transactions_transaction_date
  ON transactions (transaction_date DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_payment_status
  ON transactions (payment_status) WHERE NOT is_void;

CREATE INDEX IF NOT EXISTS idx_transactions_is_void
  ON transactions (is_void);

-- Composite: most common query pattern — a barber's transactions in a date range
CREATE INDEX IF NOT EXISTS idx_transactions_barber_date
  ON transactions (barber_id, transaction_date DESC) WHERE NOT is_void;

-- Daily grouping for dashboard charts
CREATE INDEX IF NOT EXISTS idx_transactions_date_trunc
  ON transactions ( ( (transaction_date AT TIME ZONE 'Africa/Tunis')::DATE ) ) WHERE NOT is_void;


-- =============================================================================
-- 6. EXPENSE CATEGORIES
-- =============================================================================
CREATE TABLE IF NOT EXISTS expense_categories (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name       TEXT        NOT NULL,       -- English/French label
  name_ar    TEXT        NOT NULL,       -- Arabic label (required for bilingual UI)
  is_default BOOLEAN     NOT NULL DEFAULT false,
  is_active  BOOLEAN     NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE  expense_categories         IS 'Lookup/classification table for shop expenses.';
COMMENT ON COLUMN expense_categories.name    IS 'Display name in English or French.';
COMMENT ON COLUMN expense_categories.name_ar IS 'Display name in Arabic (required, used in bilingual receipts and reports).';

CREATE INDEX IF NOT EXISTS idx_expense_categories_is_active
  ON expense_categories (is_active);


-- =============================================================================
-- 7. EXPENSES
-- =============================================================================
-- Shop operating costs: rent, utilities, supplies, maintenance, etc.
-- Supports one-off and recurring entries (recurring_parent_id self-reference).
-- Changes are logged to audit_log automatically by trigger.
-- NEVER hard-delete — set is_void = true + void_reason.
-- =============================================================================
CREATE TABLE IF NOT EXISTS expenses (
  id                   UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id          UUID          NOT NULL REFERENCES expense_categories(id) ON DELETE RESTRICT,
  description          TEXT          NOT NULL,
  amount               NUMERIC(10,3) NOT NULL CHECK (amount > 0),
  date_incurred        DATE          NOT NULL,
  payment_date         DATE,
  payment_status       TEXT          NOT NULL DEFAULT 'unpaid'
                         CHECK (payment_status IN ('paid', 'unpaid')),
  payment_method       TEXT
                         CHECK (payment_method IN ('cash', 'bank_transfer', 'other')),
  notes                TEXT,
  receipt_url          TEXT,                        -- Supabase Storage path or external URL

  -- Recurring support
  is_recurring         BOOLEAN       NOT NULL DEFAULT false,
  recurring_frequency  TEXT
                         CHECK (recurring_frequency IN ('weekly', 'monthly', 'yearly')),
  recurring_parent_id  UUID          REFERENCES expenses(id) ON DELETE SET NULL,
  -- NULL = this IS the template; non-NULL = generated instance of that template

  -- Soft-delete / voiding
  is_void              BOOLEAN       NOT NULL DEFAULT false,
  void_reason          TEXT,

  created_at           TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ   NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_expense_void_requires_reason CHECK (
    (is_void = false) OR (void_reason IS NOT NULL)
  ),
  CONSTRAINT chk_expense_recurring_needs_frequency CHECK (
    (is_recurring = false) OR (recurring_frequency IS NOT NULL)
  ),
  CONSTRAINT chk_expense_payment_date_when_paid CHECK (
    (payment_status <> 'paid') OR (payment_date IS NOT NULL)
  ),
  CONSTRAINT chk_expense_payment_method_when_paid CHECK (
    (payment_status <> 'paid') OR (payment_method IS NOT NULL)
  )
);

COMMENT ON TABLE  expenses                     IS 'Operating expenses. Supports one-off and recurring entries. Soft-delete only.';
COMMENT ON COLUMN expenses.recurring_parent_id IS 'For generated recurring instances: foreign key to the template expense row. NULL = this row is a template.';
COMMENT ON COLUMN expenses.receipt_url         IS 'URL or Supabase Storage path to scanned receipt.';
COMMENT ON COLUMN expenses.amount              IS 'Expense amount in TND (3 decimal places = millimes).';

CREATE INDEX IF NOT EXISTS idx_expenses_category_id
  ON expenses (category_id);

CREATE INDEX IF NOT EXISTS idx_expenses_date_incurred
  ON expenses (date_incurred DESC);

CREATE INDEX IF NOT EXISTS idx_expenses_payment_status
  ON expenses (payment_status) WHERE NOT is_void;

CREATE INDEX IF NOT EXISTS idx_expenses_recurring_parent
  ON expenses (recurring_parent_id) WHERE recurring_parent_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_expenses_is_void
  ON expenses (is_void);


-- =============================================================================
-- 8. BARBER PAYMENTS
-- =============================================================================
-- Records actual cash/transfer settlements made to barbers.
-- outstanding_balance per barber = SUM(commission_earned) − SUM(barber_payments)
-- (see view barber_commission_summary).
-- Changes are logged to audit_log automatically by trigger.
-- =============================================================================
CREATE TABLE IF NOT EXISTS barber_payments (
  id               UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  barber_id        UUID          NOT NULL REFERENCES barbers(id) ON DELETE RESTRICT,
  amount           NUMERIC(10,3) NOT NULL CHECK (amount > 0),
  payment_method   TEXT          NOT NULL DEFAULT 'cash'
                     CHECK (payment_method IN ('cash', 'bank_transfer', 'other')),
  payment_date     DATE          NOT NULL,
  notes            TEXT,
  reference_number TEXT          UNIQUE,  -- bank slip / receipt number; prevents duplicates

  created_at       TIMESTAMPTZ   NOT NULL DEFAULT NOW(),

  -- Soft-delete / voiding
  is_void          BOOLEAN       NOT NULL DEFAULT false,
  void_reason      TEXT,

  CONSTRAINT chk_bpay_void_requires_reason CHECK (
    (is_void = false) OR (void_reason IS NOT NULL)
  )
);

COMMENT ON TABLE  barber_payments                  IS 'Commission settlement payments made to barbers. Tracks cash-outs.';
COMMENT ON COLUMN barber_payments.reference_number IS 'Optional unique reference (bank transfer ID, receipt number) to prevent duplicate entries.';
COMMENT ON COLUMN barber_payments.amount           IS 'Amount paid out in TND (3 decimal places).';

CREATE INDEX IF NOT EXISTS idx_barber_payments_barber_id
  ON barber_payments (barber_id);

CREATE INDEX IF NOT EXISTS idx_barber_payments_payment_date
  ON barber_payments (payment_date DESC);

CREATE INDEX IF NOT EXISTS idx_barber_payments_is_void
  ON barber_payments (is_void);


-- =============================================================================
-- 9. AUDIT LOG
-- =============================================================================
-- Append-only table. Rows are inserted by triggers on transactions, expenses,
-- and barber_payments.  Application code may also insert rows directly.
-- NEVER update or delete rows in this table.
-- =============================================================================
CREATE TABLE IF NOT EXISTS audit_log (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  table_name   TEXT        NOT NULL,
  record_id    UUID,
  action       TEXT        NOT NULL
                 CHECK (action IN ('INSERT', 'UPDATE', 'DELETE', 'VOID')),
  old_values   JSONB,         -- full row snapshot before UPDATE/DELETE/VOID
  new_values   JSONB,         -- full row snapshot after  INSERT/UPDATE
  reason       TEXT,
  performed_by TEXT        NOT NULL DEFAULT 'owner',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE  audit_log            IS 'Append-only audit trail. NEVER update or delete rows. Populated by triggers and application code.';
COMMENT ON COLUMN audit_log.old_values IS 'Full row state before UPDATE/DELETE/VOID — stored as JSONB for schema-independent querying.';
COMMENT ON COLUMN audit_log.new_values IS 'Full row state after INSERT/UPDATE — stored as JSONB.';

CREATE INDEX IF NOT EXISTS idx_audit_log_table_record
  ON audit_log (table_name, record_id);

CREATE INDEX IF NOT EXISTS idx_audit_log_created_at
  ON audit_log (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_log_action
  ON audit_log (action);


-- =============================================================================
-- TRIGGER FUNCTIONS
-- =============================================================================

-- ---------------------------------------------------------------------------
-- A. updated_at — generic, reused by all tables with that column
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;
COMMENT ON FUNCTION set_updated_at IS 'Sets updated_at to NOW() on every UPDATE. Attached to barbers, services, transactions, expenses.';

CREATE OR REPLACE TRIGGER trg_barbers_updated_at
  BEFORE UPDATE ON barbers
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE TRIGGER trg_services_updated_at
  BEFORE UPDATE ON services
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE TRIGGER trg_transactions_updated_at
  BEFORE UPDATE ON transactions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE TRIGGER trg_expenses_updated_at
  BEFORE UPDATE ON expenses
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE TRIGGER trg_settings_updated_at
  BEFORE UPDATE ON settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();


-- ---------------------------------------------------------------------------
-- B. Commission rate history — auto-capture on barbers UPDATE
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION capture_commission_rate_change()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.commission_rate IS DISTINCT FROM NEW.commission_rate THEN
    INSERT INTO commission_rate_history (
      barber_id, old_rate, new_rate, changed_by, notes
    ) VALUES (
      NEW.id,
      OLD.commission_rate,
      NEW.commission_rate,
      'system-trigger',
      'Automatic capture on barbers UPDATE'
    );
  END IF;
  RETURN NEW;
END;
$$;
COMMENT ON FUNCTION capture_commission_rate_change IS
  'Auto-inserts a commission_rate_history row whenever barbers.commission_rate changes.';

CREATE OR REPLACE TRIGGER trg_barbers_commission_history
  AFTER UPDATE OF commission_rate ON barbers
  FOR EACH ROW EXECUTE FUNCTION capture_commission_rate_change();


-- ---------------------------------------------------------------------------
-- C. Void timestamp — auto-set voided_at on transactions
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_voided_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.is_void = false AND NEW.is_void = true THEN
    NEW.voided_at = NOW();
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER trg_transactions_voided_at
  BEFORE UPDATE OF is_void ON transactions
  FOR EACH ROW EXECUTE FUNCTION set_voided_at();


-- ---------------------------------------------------------------------------
-- D. Audit log — automatic on transactions INSERT/UPDATE
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION audit_transactions()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  v_action TEXT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_action := 'INSERT';
    INSERT INTO audit_log (table_name, record_id, action, old_values, new_values)
    VALUES ('transactions', NEW.id, v_action, NULL, to_jsonb(NEW));

  ELSIF TG_OP = 'UPDATE' THEN
    -- Distinguish a void from a regular edit
    IF OLD.is_void = false AND NEW.is_void = true THEN
      v_action := 'VOID';
    ELSE
      v_action := 'UPDATE';
    END IF;
    INSERT INTO audit_log (table_name, record_id, action, old_values, new_values, reason)
    VALUES (
      'transactions', NEW.id, v_action,
      to_jsonb(OLD), to_jsonb(NEW),
      NEW.void_reason  -- NULL for non-void updates
    );
  END IF;
  RETURN NEW;
END;
$$;
COMMENT ON FUNCTION audit_transactions IS 'Writes INSERT and UPDATE events on transactions to audit_log. Void events use action=VOID.';

CREATE OR REPLACE TRIGGER trg_transactions_audit
  AFTER INSERT OR UPDATE ON transactions
  FOR EACH ROW EXECUTE FUNCTION audit_transactions();


-- ---------------------------------------------------------------------------
-- E. Audit log — automatic on expenses INSERT/UPDATE
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION audit_expenses()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  v_action TEXT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_action := 'INSERT';
    INSERT INTO audit_log (table_name, record_id, action, old_values, new_values)
    VALUES ('expenses', NEW.id, v_action, NULL, to_jsonb(NEW));

  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.is_void = false AND NEW.is_void = true THEN
      v_action := 'VOID';
    ELSE
      v_action := 'UPDATE';
    END IF;
    INSERT INTO audit_log (table_name, record_id, action, old_values, new_values, reason)
    VALUES ('expenses', NEW.id, v_action, to_jsonb(OLD), to_jsonb(NEW), NEW.void_reason);
  END IF;
  RETURN NEW;
END;
$$;
COMMENT ON FUNCTION audit_expenses IS 'Writes INSERT and UPDATE events on expenses to audit_log.';

CREATE OR REPLACE TRIGGER trg_expenses_audit
  AFTER INSERT OR UPDATE ON expenses
  FOR EACH ROW EXECUTE FUNCTION audit_expenses();


-- ---------------------------------------------------------------------------
-- F. Audit log — automatic on barber_payments INSERT/UPDATE
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION audit_barber_payments()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  v_action TEXT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_action := 'INSERT';
    INSERT INTO audit_log (table_name, record_id, action, old_values, new_values)
    VALUES ('barber_payments', NEW.id, v_action, NULL, to_jsonb(NEW));

  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.is_void = false AND NEW.is_void = true THEN
      v_action := 'VOID';
    ELSE
      v_action := 'UPDATE';
    END IF;
    INSERT INTO audit_log (table_name, record_id, action, old_values, new_values, reason)
    VALUES ('barber_payments', NEW.id, v_action, to_jsonb(OLD), to_jsonb(NEW), NEW.void_reason);
  END IF;
  RETURN NEW;
END;
$$;
COMMENT ON FUNCTION audit_barber_payments IS 'Writes INSERT and UPDATE events on barber_payments to audit_log.';

CREATE OR REPLACE TRIGGER trg_barber_payments_audit
  AFTER INSERT OR UPDATE ON barber_payments
  FOR EACH ROW EXECUTE FUNCTION audit_barber_payments();


-- =============================================================================
-- ROW LEVEL SECURITY (RLS)
-- =============================================================================
-- RLS is ENABLED on all tables as a security baseline.
-- The service_role (backend / server-side) bypasses RLS in Supabase by default,
-- so server-side calls remain unrestricted.
-- Explicit permissive policies are added for the authenticated role so that
-- future JWT-based auth will work without schema changes — just add more
-- restrictive policies when you have per-user access control requirements.
-- =============================================================================

ALTER TABLE settings                ENABLE ROW LEVEL SECURITY;
ALTER TABLE barbers                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE commission_rate_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE services                ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions            ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense_categories      ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses                ENABLE ROW LEVEL SECURITY;
ALTER TABLE barber_payments         ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log               ENABLE ROW LEVEL SECURITY;

-- service_role gets full access on every table
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'settings','barbers','commission_rate_history','services',
    'transactions','expense_categories','expenses',
    'barber_payments','audit_log'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "srole_all_%1$s" ON %1$s;', t);
    EXECUTE format(
      'CREATE POLICY "srole_all_%1$s" ON %1$s FOR ALL TO service_role USING (true) WITH CHECK (true);',
      t
    );
  END LOOP;
END $$;

-- authenticated role — full access (tighten per-user later)
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'settings','barbers','commission_rate_history','services',
    'transactions','expense_categories','expenses',
    'barber_payments','audit_log'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "auth_all_%1$s" ON %1$s;', t);
    EXECUTE format(
      'CREATE POLICY "auth_all_%1$s" ON %1$s FOR ALL TO authenticated USING (true) WITH CHECK (true);',
      t
    );
  END LOOP;
END $$;


-- =============================================================================
-- VIEWS
-- =============================================================================

-- ---------------------------------------------------------------------------
-- VIEW: barber_commission_summary
-- ---------------------------------------------------------------------------
-- Financial summary per barber.
--   total_commission_earned = SUM of frozen commission_amount on live transactions
--   total_paid              = SUM of non-voided barber_payments
--   outstanding_balance     = earned − paid  (money the shop still owes the barber)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW barber_commission_summary AS
SELECT
  b.id,
  b.name,
  b.name_ar,
  b.commission_rate,
  b.is_active,

  COUNT(t.id)         FILTER (WHERE NOT t.is_void)                           AS total_transactions,
  COALESCE(SUM(t.service_price_snapshot)  FILTER (WHERE NOT t.is_void), 0)  AS total_revenue,
  COALESCE(SUM(t.commission_amount)       FILTER (WHERE NOT t.is_void), 0)  AS total_commission_earned,
  COALESCE(SUM(t.shop_share)              FILTER (WHERE NOT t.is_void), 0)  AS total_shop_share,
  COALESCE(SUM(t.amount_collected)        FILTER (WHERE NOT t.is_void), 0)  AS total_collected,

  COALESCE(SUM(bp.amount) FILTER (WHERE NOT bp.is_void), 0)                 AS total_paid,

  -- Outstanding = what the shop still owes this barber
  COALESCE(SUM(t.commission_amount) FILTER (WHERE NOT t.is_void), 0)
    - COALESCE(SUM(bp.amount) FILTER (WHERE NOT bp.is_void), 0)             AS outstanding_balance

FROM barbers b
LEFT JOIN transactions    t  ON t.barber_id  = b.id
LEFT JOIN barber_payments bp ON bp.barber_id = b.id
GROUP BY b.id, b.name, b.name_ar, b.commission_rate, b.is_active;

COMMENT ON VIEW barber_commission_summary IS
  'Per-barber financial summary: revenue generated, commission earned, settled amount, and outstanding balance.';


-- ---------------------------------------------------------------------------
-- VIEW: financial_summary
-- ---------------------------------------------------------------------------
-- Single-row aggregate of the shop''s overall financial picture.
--   shop_gross_share     = revenue after paying barber commissions
--   net_operating_profit = shop_gross_share − all incurred expenses
--   cash_balance_estimate = cash collected − cash expenses paid − cash paid to barbers
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW financial_summary AS
SELECT
  -- Revenue
  COALESCE(SUM(t.service_price_snapshot)  FILTER (WHERE NOT t.is_void), 0) AS total_revenue,
  COALESCE(SUM(t.commission_amount)       FILTER (WHERE NOT t.is_void), 0) AS total_commission_earned,
  COALESCE(SUM(t.shop_share)              FILTER (WHERE NOT t.is_void), 0) AS shop_gross_share,
  COALESCE(SUM(t.amount_collected)        FILTER (WHERE NOT t.is_void), 0) AS total_collected,

  -- Expenses (computed via subquery to avoid join fan-out)
  (SELECT COALESCE(SUM(e.amount) FILTER (WHERE NOT e.is_void), 0)
     FROM expenses e)                                                         AS total_expenses_incurred,
  (SELECT COALESCE(SUM(e.amount)
     FILTER (WHERE NOT e.is_void AND e.payment_status = 'paid'), 0)
     FROM expenses e)                                                         AS total_expenses_paid,
  (SELECT COALESCE(SUM(e.amount)
     FILTER (WHERE NOT e.is_void AND e.payment_status = 'unpaid'), 0)
     FROM expenses e)                                                         AS total_expenses_outstanding,

  -- Profitability
  COALESCE(SUM(t.shop_share) FILTER (WHERE NOT t.is_void), 0)
    - (SELECT COALESCE(SUM(e.amount) FILTER (WHERE NOT e.is_void), 0)
         FROM expenses e)                                                      AS net_operating_profit,

  -- Barber settlements
  (SELECT COALESCE(SUM(bp.amount) FILTER (WHERE NOT bp.is_void), 0)
     FROM barber_payments bp)                                                  AS total_paid_to_barbers,

  -- Estimated cash in hand (cash only, not bank transfers)
  COALESCE(SUM(t.amount_collected)
     FILTER (WHERE NOT t.is_void AND t.payment_method = 'cash'), 0)
    - (SELECT COALESCE(SUM(e.amount)
         FILTER (WHERE NOT e.is_void
                   AND e.payment_status = 'paid'
                   AND e.payment_method = 'cash'), 0)
         FROM expenses e)
    - (SELECT COALESCE(SUM(bp.amount)
         FILTER (WHERE NOT bp.is_void AND bp.payment_method = 'cash'), 0)
         FROM barber_payments bp)                                              AS cash_balance_estimate

FROM transactions t;

COMMENT ON VIEW financial_summary IS
  'Single-row aggregate: revenue, commissions, expenses, profit, and estimated cash balance.';


-- ---------------------------------------------------------------------------
-- VIEW: monthly_revenue_breakdown
-- ---------------------------------------------------------------------------
-- Revenue grouped by calendar month — used for trend charts.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW monthly_revenue_breakdown AS
WITH monthly_transactions AS (
  SELECT
    DATE_TRUNC('month', t.transaction_date AT TIME ZONE 'Africa/Tunis')::DATE AS month,
    COUNT(t.id)                                                                 AS transaction_count,
    COALESCE(SUM(t.service_price_snapshot), 0)                                 AS total_revenue,
    COALESCE(SUM(t.commission_amount),      0)                                 AS total_commission,
    COALESCE(SUM(t.shop_share),             0)                                 AS total_shop_share,
    COALESCE(SUM(t.amount_collected),       0)                                 AS total_collected
  FROM transactions t
  WHERE NOT t.is_void
  GROUP BY DATE_TRUNC('month', t.transaction_date AT TIME ZONE 'Africa/Tunis')::DATE
),
monthly_expenses AS (
  SELECT
    DATE_TRUNC('month', e.date_incurred)::DATE AS month,
    COALESCE(SUM(e.amount), 0) AS total_expenses
  FROM expenses e
  WHERE NOT e.is_void
  GROUP BY DATE_TRUNC('month', e.date_incurred)::DATE
)
SELECT
  mt.month,
  mt.transaction_count,
  mt.total_revenue,
  mt.total_commission,
  mt.total_shop_share,
  mt.total_collected,
  COALESCE(me.total_expenses, 0) AS total_expenses
FROM monthly_transactions mt
LEFT JOIN monthly_expenses me ON me.month = mt.month
ORDER BY mt.month DESC;

COMMENT ON VIEW monthly_revenue_breakdown IS 'Monthly revenue trend for charts. Timezone-aware using Africa/Tunis.';


-- ---------------------------------------------------------------------------
-- VIEW: daily_snapshots
-- ---------------------------------------------------------------------------
-- Revenue grouped by calendar day for time-series / sparkline charts.
-- Provides a daily picture of the shop''s performance.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW daily_snapshots AS
WITH daily_transactions AS (
  SELECT
    (t.transaction_date AT TIME ZONE 'Africa/Tunis')::DATE AS day,
    COUNT(t.id)                                            AS transaction_count,
    COUNT(DISTINCT t.barber_id)                            AS active_barbers,
    COALESCE(SUM(t.service_price_snapshot), 0)             AS total_revenue,
    COALESCE(SUM(t.commission_amount),      0)             AS total_commission,
    COALESCE(SUM(t.shop_share),             0)             AS total_shop_share,
    COALESCE(SUM(t.amount_collected),       0)             AS total_collected,
    COALESCE(AVG(t.service_price_snapshot), 0)             AS avg_ticket_price
  FROM transactions t
  WHERE NOT t.is_void
  GROUP BY (t.transaction_date AT TIME ZONE 'Africa/Tunis')::DATE
),
daily_expenses AS (
  SELECT
    e.date_incurred AS day,
    COALESCE(SUM(e.amount), 0) AS expenses_incurred
  FROM expenses e
  WHERE NOT e.is_void
  GROUP BY e.date_incurred
)
SELECT
  dt.day,
  dt.transaction_count,
  dt.active_barbers,
  dt.total_revenue,
  dt.total_commission,
  dt.total_shop_share,
  dt.total_collected,
  dt.avg_ticket_price,
  COALESCE(de.expenses_incurred, 0) AS expenses_incurred
FROM daily_transactions dt
LEFT JOIN daily_expenses de ON de.day = dt.day
ORDER BY dt.day DESC;

COMMENT ON VIEW daily_snapshots IS
  'Day-by-day revenue breakdown for sparkline / time-series charts. Includes avg ticket and daily expenses.';


-- ---------------------------------------------------------------------------
-- VIEW: unpaid_expenses
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW unpaid_expenses AS
SELECT
  e.id,
  e.category_id,
  ec.name            AS category,
  ec.name_ar         AS category_ar,
  e.description,
  e.amount,
  e.date_incurred,
  e.is_recurring,
  e.recurring_frequency,
  -- Days overdue (positive = past due)
  (CURRENT_DATE - e.date_incurred) AS days_outstanding
FROM expenses e
JOIN expense_categories ec ON ec.id = e.category_id
WHERE e.payment_status = 'unpaid'
  AND NOT e.is_void
ORDER BY e.date_incurred;

COMMENT ON VIEW unpaid_expenses IS 'All outstanding (unpaid, non-voided) expenses, ordered by date incurred, with days overdue.';


-- =============================================================================
-- SEED DATA — Expense Categories
-- =============================================================================
INSERT INTO expense_categories (name, name_ar, is_default, is_active) VALUES
  ('Rent',                          'كراء الحانوت',                        true, true),
  ('Electricity',                   'الضو',                                 true, true),
  ('Water',                         'الماء',                                true, true),
  ('Internet',                      'الإنترنت',                             true, true),
  ('Hair Products & Consumables',   'منتجات الحلاقة و المواد الاستهلاكية', true, true),
  ('Equipment Purchases',           'شراء المعدات',                         true, true),
  ('Equipment Maintenance',         'صيانة المعدات',                        true, true),
  ('Cleaning Products',             'منتجات التنظيف',                       true, true),
  ('Other Operating Expenses',      'مصاريف تشغيلية أخرى',                  true, true)
ON CONFLICT DO NOTHING;


-- =============================================================================
-- SAMPLE / DEMO DATA
-- =============================================================================
-- 3 barbers · 5 services · 10 transactions · 5 expenses
-- Safe to remove for production; wrapped in a DO block so IDs are consistent.
-- =============================================================================
DO $$
DECLARE
  -- Barber IDs
  bid1 UUID := 'a1000000-0000-0000-0000-000000000001';
  bid2 UUID := 'a1000000-0000-0000-0000-000000000002';
  bid3 UUID := 'a1000000-0000-0000-0000-000000000003';

  -- Service IDs
  sid1 UUID := 'b2000000-0000-0000-0000-000000000001';
  sid2 UUID := 'b2000000-0000-0000-0000-000000000002';
  sid3 UUID := 'b2000000-0000-0000-0000-000000000003';
  sid4 UUID := 'b2000000-0000-0000-0000-000000000004';
  sid5 UUID := 'b2000000-0000-0000-0000-000000000005';

  -- Expense category IDs (fetched dynamically)
  cat_rent    UUID;
  cat_elec    UUID;
  cat_prod    UUID;
  cat_clean   UUID;
  cat_other   UUID;
BEGIN

  -- ---- Barbers ----
  INSERT INTO barbers (id, name, name_ar, phone, commission_rate) VALUES
    (bid1, 'Ahmed Ben Ali',    'أحمد بن علي',   '+216 20 100 001', 50.00),
    (bid2, 'Youssef Trabelsi', 'يوسف الطرابلسي', '+216 20 100 002', 45.00),
    (bid3, 'Slim Gharbi',      'سليم الغربي',    '+216 20 100 003', 55.00)
  ON CONFLICT (id) DO NOTHING;

  -- Seed initial commission history entries for the demo barbers
  INSERT INTO commission_rate_history (barber_id, old_rate, new_rate, changed_by, notes) VALUES
    (bid1, NULL,  50.00, 'owner', 'Initial rate on hire'),
    (bid2, NULL,  45.00, 'owner', 'Initial rate on hire'),
    (bid3, NULL,  55.00, 'owner', 'Initial rate on hire')
  ON CONFLICT DO NOTHING;

  -- ---- Services ----
  INSERT INTO services (id, name, name_ar, price, duration_minutes) VALUES
    (sid1, 'Haircut',              'قصة شعر',          8.000, 20),
    (sid2, 'Haircut + Beard',      'قصة شعر + لحية',   12.000, 35),
    (sid3, 'Beard Trim',           'تشكيل اللحية',      5.000, 15),
    (sid4, 'Kids Haircut',         'قصة أطفال',         6.000, 15),
    (sid5, 'Full Grooming Package','باقة العناية الكاملة', 18.000, 50)
  ON CONFLICT (id) DO NOTHING;

  -- ---- Transactions (10 demo records) ----
  -- commission_amount = price × rate / 100
  -- shop_share        = price − commission_amount
  -- amount_collected  = price (fully paid demo)
  INSERT INTO transactions (
    barber_id, service_id,
    service_name_snapshot, service_price_snapshot, commission_rate_snapshot,
    commission_amount, shop_share,
    payment_method, payment_status, amount_collected,
    transaction_date
  ) VALUES
    -- Ahmed — Haircut (50 %)
    (bid1, sid1, 'Haircut',              8.000, 50.00, 4.000, 4.000, 'cash', 'paid', 8.000,  NOW() - INTERVAL '6 days'),
    -- Ahmed — Haircut + Beard (50 %)
    (bid1, sid2, 'Haircut + Beard',     12.000, 50.00, 6.000, 6.000, 'cash', 'paid', 12.000, NOW() - INTERVAL '5 days'),
    -- Youssef — Beard Trim (45 %)
    (bid2, sid3, 'Beard Trim',           5.000, 45.00, 2.250, 2.750, 'cash', 'paid', 5.000,  NOW() - INTERVAL '5 days'),
    -- Youssef — Kids Haircut (45 %)
    (bid2, sid4, 'Kids Haircut',         6.000, 45.00, 2.700, 3.300, 'cash', 'paid', 6.000,  NOW() - INTERVAL '4 days'),
    -- Slim — Full Grooming (55 %)
    (bid3, sid5, 'Full Grooming Package',18.000,55.00, 9.900, 8.100, 'cash', 'paid', 18.000, NOW() - INTERVAL '4 days'),
    -- Ahmed — Kids Haircut (50 %)
    (bid1, sid4, 'Kids Haircut',         6.000, 50.00, 3.000, 3.000, 'cash', 'paid', 6.000,  NOW() - INTERVAL '3 days'),
    -- Slim — Haircut (55 %)
    (bid3, sid1, 'Haircut',              8.000, 55.00, 4.400, 3.600, 'cash', 'paid', 8.000,  NOW() - INTERVAL '3 days'),
    -- Youssef — Full Grooming (45 %)
    (bid2, sid5, 'Full Grooming Package',18.000,45.00, 8.100, 9.900, 'cash', 'paid', 18.000, NOW() - INTERVAL '2 days'),
    -- Ahmed — Beard Trim (50 %)
    (bid1, sid3, 'Beard Trim',           5.000, 50.00, 2.500, 2.500, 'cash', 'paid', 5.000,  NOW() - INTERVAL '1 day'),
    -- Slim — Haircut + Beard (55 %)
    (bid3, sid2, 'Haircut + Beard',     12.000, 55.00, 6.600, 5.400, 'cash', 'paid', 12.000, NOW())
  ON CONFLICT DO NOTHING;

  -- ---- Expenses (5 demo records) ----
  SELECT id INTO cat_rent  FROM expense_categories WHERE name = 'Rent'                        LIMIT 1;
  SELECT id INTO cat_elec  FROM expense_categories WHERE name = 'Electricity'                 LIMIT 1;
  SELECT id INTO cat_prod  FROM expense_categories WHERE name = 'Hair Products & Consumables' LIMIT 1;
  SELECT id INTO cat_clean FROM expense_categories WHERE name = 'Cleaning Products'           LIMIT 1;
  SELECT id INTO cat_other FROM expense_categories WHERE name = 'Other Operating Expenses'    LIMIT 1;

  INSERT INTO expenses (
    category_id, description, amount, date_incurred,
    payment_date, payment_status, payment_method,
    is_recurring, recurring_frequency
  ) VALUES
    (cat_rent,  'Monthly shop rent — November 2026',      500.000, CURRENT_DATE - 5,
     CURRENT_DATE - 5, 'paid',   'cash',          true,  'monthly'),
    (cat_elec,  'Electricity bill — October 2026',         45.500, CURRENT_DATE - 10,
     CURRENT_DATE - 8, 'paid',   'bank_transfer', true,  'monthly'),
    (cat_prod,  'Hair clippers blades & shampoo restock',  32.750, CURRENT_DATE - 3,
     NULL,              'unpaid', NULL,             false, NULL),
    (cat_clean, 'Cleaning supplies (mop, detergent)',        8.300, CURRENT_DATE - 2,
     CURRENT_DATE - 2, 'paid',   'cash',           false, NULL),
    (cat_other, 'Shop signage repair',                      15.000, CURRENT_DATE,
     NULL,              'unpaid', NULL,              false, NULL)
  ON CONFLICT DO NOTHING;

END $$;


-- =============================================================================
-- END OF SCHEMA
-- =============================================================================
-- Sanity check query — run after applying to verify all objects were created:
--
-- SELECT table_name
-- FROM   information_schema.tables
-- WHERE  table_schema = 'public'
-- ORDER  BY table_name;
--
-- Expected tables (9):
--   audit_log, barber_payments, barbers, commission_rate_history,
--   expense_categories, expenses, services, settings, transactions
--
-- Expected views (5):
--   barber_commission_summary, daily_snapshots, financial_summary,
--   monthly_revenue_breakdown, unpaid_expenses
-- =============================================================================
