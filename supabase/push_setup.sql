-- Ejecuta este SQL en Supabase -> SQL Editor -> New Query
-- Crea la tabla donde se guarda la suscripción Push del teléfono de la Administradora

CREATE TABLE IF NOT EXISTS public.admin_push_subscriptions (
  id BIGSERIAL PRIMARY KEY,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.admin_push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow upsert admin push subscriptions" ON public.admin_push_subscriptions;
CREATE POLICY "Allow upsert admin push subscriptions"
  ON public.admin_push_subscriptions
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);
