BEGIN;

ALTER TABLE public.settings
  ADD COLUMN IF NOT EXISTS shop_id UUID REFERENCES public.shops(id) ON DELETE CASCADE;

UPDATE public.settings
SET shop_id = '00000000-0000-0000-0000-000000000001'
WHERE shop_id IS NULL;

ALTER TABLE public.settings
  ALTER COLUMN shop_id SET NOT NULL;

ALTER TABLE public.settings
  DROP CONSTRAINT IF EXISTS settings_key_key;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'settings_shop_id_key_key'
      AND conrelid = 'public.settings'::regclass
  ) THEN
    ALTER TABLE public.settings
      ADD CONSTRAINT settings_shop_id_key_key UNIQUE (shop_id, key);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_settings_shop_id ON public.settings (shop_id);

COMMIT;