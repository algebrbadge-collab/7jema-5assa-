-- =============================================================================
-- Migration 003: Enable Supabase Realtime & REPLICA IDENTITY
-- =============================================================================

-- 1. Ensure REPLICA IDENTITY FULL on core tables for full row payload on UPDATE/DELETE
ALTER TABLE IF EXISTS appointments REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS transactions REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS expenses REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS barbers REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS services REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS barber_payments REPLICA IDENTITY FULL;

-- 2. Add tables to Supabase Realtime publication
DO $$
DECLARE
  tbl text;
  tables text[] := ARRAY['appointments', 'transactions', 'expenses', 'barbers', 'services', 'barber_payments'];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I;', tbl);
    EXCEPTION
      WHEN duplicate_object THEN
        -- already in publication
        NULL;
    END;
  END LOOP;
END
$$;

-- 3. RLS Realtime SELECT Policies for anon & authenticated clients
DO $$
DECLARE
  tbl text;
  tables text[] := ARRAY['appointments', 'transactions', 'expenses', 'barbers', 'services', 'barber_payments'];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies 
      WHERE schemaname = 'public' 
        AND tablename = tbl 
        AND policyname = 'realtime_select_' || tbl
    ) THEN
      EXECUTE format('CREATE POLICY %I ON %I FOR SELECT TO anon, authenticated USING (true);', 'realtime_select_' || tbl, tbl);
    END IF;
  END LOOP;
END
$$;
