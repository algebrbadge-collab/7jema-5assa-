BEGIN;

DO $$
DECLARE
  tbl TEXT;
  tenant_tables TEXT[] := ARRAY[
    'settings', 'barbers', 'commission_rate_history', 'services',
    'transactions', 'expense_categories', 'expenses', 'barber_payments',
    'audit_log', 'shops', 'users', 'barber_invitations', 'appointments',
    'user_sessions', 'security_logs'
  ];
BEGIN
  FOREACH tbl IN ARRAY tenant_tables LOOP
    IF to_regclass(format('public.%I', tbl)) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
      EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', tbl);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'auth_all_' || tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'realtime_select_' || tbl, tbl);
    END IF;
  END LOOP;
END $$;

REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;

GRANT SELECT ON TABLE
  public.appointments,
  public.transactions,
  public.expenses,
  public.barbers,
  public.services,
  public.barber_payments
TO authenticated;

CREATE POLICY tenant_realtime_appointments ON public.appointments
  FOR SELECT TO authenticated
  USING (shop_id = NULLIF(auth.jwt() ->> 'shop_id', '')::uuid);

CREATE POLICY tenant_realtime_transactions ON public.transactions
  FOR SELECT TO authenticated
  USING (shop_id = NULLIF(auth.jwt() ->> 'shop_id', '')::uuid);

CREATE POLICY tenant_realtime_expenses ON public.expenses
  FOR SELECT TO authenticated
  USING (shop_id = NULLIF(auth.jwt() ->> 'shop_id', '')::uuid);

CREATE POLICY tenant_realtime_barbers ON public.barbers
  FOR SELECT TO authenticated
  USING (shop_id = NULLIF(auth.jwt() ->> 'shop_id', '')::uuid);

CREATE POLICY tenant_realtime_services ON public.services
  FOR SELECT TO authenticated
  USING (shop_id = NULLIF(auth.jwt() ->> 'shop_id', '')::uuid);

CREATE POLICY tenant_realtime_barber_payments ON public.barber_payments
  FOR SELECT TO authenticated
  USING (shop_id = NULLIF(auth.jwt() ->> 'shop_id', '')::uuid);

COMMIT;