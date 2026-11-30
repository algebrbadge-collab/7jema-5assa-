BEGIN;

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS idempotency_key UUID;

ALTER TABLE public.barber_payments
  ADD COLUMN IF NOT EXISTS idempotency_key UUID;

CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_shop_idempotency
  ON public.transactions (shop_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_barber_payments_shop_idempotency
  ON public.barber_payments (shop_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.appointments
    WHERE barber_id IS NOT NULL
      AND status <> 'cancelled'
    GROUP BY shop_id, barber_id, appointment_date, appointment_time
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot add appointment slot protection: resolve duplicate active appointment slots first.';
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_appointments_one_active_barber_slot
  ON public.appointments (shop_id, barber_id, appointment_date, appointment_time)
  WHERE barber_id IS NOT NULL AND status <> 'cancelled';

CREATE OR REPLACE FUNCTION public.record_barber_payment(
  p_shop_id UUID,
  p_barber_id UUID,
  p_amount NUMERIC,
  p_payment_method TEXT,
  p_payment_date DATE,
  p_notes TEXT,
  p_idempotency_key UUID
)
RETURNS SETOF public.barber_payments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_payment public.barber_payments%ROWTYPE;
  v_earned NUMERIC(10,3);
  v_paid NUMERIC(10,3);
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than zero.' USING ERRCODE = '22023';
  END IF;
  IF p_payment_method NOT IN ('cash', 'bank_transfer', 'other') THEN
    RAISE EXCEPTION 'Invalid payment method.' USING ERRCODE = '22023';
  END IF;
  IF p_idempotency_key IS NULL THEN
    RAISE EXCEPTION 'Idempotency key is required.' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_shop_id::TEXT || ':' || p_barber_id::TEXT, 0));

  SELECT * INTO v_payment
  FROM public.barber_payments
  WHERE shop_id = p_shop_id AND idempotency_key = p_idempotency_key;
  IF FOUND THEN
    IF v_payment.barber_id <> p_barber_id
      OR v_payment.amount <> p_amount
      OR v_payment.payment_method <> p_payment_method
      OR v_payment.payment_date <> p_payment_date THEN
      RAISE EXCEPTION 'Idempotency key was already used for a different payment.' USING ERRCODE = '22023';
    END IF;
    RETURN NEXT v_payment;
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.barbers
    WHERE id = p_barber_id AND shop_id = p_shop_id AND is_active = TRUE
  ) THEN
    RAISE EXCEPTION 'Barber does not belong to this shop or is inactive.' USING ERRCODE = '23503';
  END IF;

  SELECT COALESCE(SUM(commission_amount), 0)::NUMERIC(10,3) INTO v_earned
  FROM public.transactions
  WHERE shop_id = p_shop_id AND barber_id = p_barber_id AND is_void = FALSE;

  SELECT COALESCE(SUM(amount), 0)::NUMERIC(10,3) INTO v_paid
  FROM public.barber_payments
  WHERE shop_id = p_shop_id AND barber_id = p_barber_id AND is_void = FALSE;

  IF p_amount > v_earned - v_paid THEN
    RAISE EXCEPTION 'Payment exceeds the outstanding barber balance.' USING ERRCODE = '23514';
  END IF;

  RETURN QUERY
  INSERT INTO public.barber_payments (
    shop_id, barber_id, amount, payment_method, payment_date,
    notes, reference_number, idempotency_key, is_void
  ) VALUES (
    p_shop_id, p_barber_id, p_amount, p_payment_method, p_payment_date,
    p_notes, 'PAY-' || p_idempotency_key::TEXT, p_idempotency_key, FALSE
  )
  RETURNING *;
END;
$$;

REVOKE ALL ON FUNCTION public.record_barber_payment(UUID, UUID, NUMERIC, TEXT, DATE, TEXT, UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_barber_payment(UUID, UUID, NUMERIC, TEXT, DATE, TEXT, UUID)
  TO service_role;

CREATE OR REPLACE FUNCTION public.prevent_overpayment_on_transaction_void()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_earned NUMERIC(10,3);
  v_paid NUMERIC(10,3);
BEGIN
  IF OLD.is_void = FALSE AND NEW.is_void = TRUE THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(NEW.shop_id::TEXT || ':' || NEW.barber_id::TEXT, 0));

    SELECT COALESCE(SUM(commission_amount), 0)::NUMERIC(10,3) INTO v_earned
    FROM public.transactions
    WHERE shop_id = NEW.shop_id
      AND barber_id = NEW.barber_id
      AND is_void = FALSE
      AND id <> NEW.id;

    SELECT COALESCE(SUM(amount), 0)::NUMERIC(10,3) INTO v_paid
    FROM public.barber_payments
    WHERE shop_id = NEW.shop_id
      AND barber_id = NEW.barber_id
      AND is_void = FALSE;

    IF v_paid > v_earned THEN
      RAISE EXCEPTION 'Transaction cannot be voided because barber payments exceed the remaining earned balance.'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_overpayment_on_transaction_void ON public.transactions;
CREATE TRIGGER trg_prevent_overpayment_on_transaction_void
  BEFORE UPDATE OF is_void ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.prevent_overpayment_on_transaction_void();

COMMIT;