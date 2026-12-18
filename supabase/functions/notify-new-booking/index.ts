// Supabase Edge Function: notify-new-booking
// Se dispara automáticamente mediante un Database Webhook al hacer INSERT en la tabla `citas`.
// Envía una notificación Web Push nativa al teléfono donde la Administradora activó las alertas.

import { createClient } from 'jsr:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const VAPID_PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:contacto@carolinasstudio.com';

if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200 });
  }

  try {
    if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
      return new Response(
        JSON.stringify({ error: 'Faltan secrets VAPID_PUBLIC_KEY o VAPID_PRIVATE_KEY' }),
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const body = await req.json();
    const record = body?.record;

    // Solo notificar nuevas citas reales en estado pendiente (ignorar bloqueos manuales)
    if (!record || record.status !== 'pendiente') {
      return new Response(
        JSON.stringify({ skipped: true, reason: 'No es una cita pendiente' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const [{ data: subscriptions, error: subError }, { count: pendingCount }] = await Promise.all([
      supabase.from('admin_push_subscriptions').select('*'),
      supabase.from('citas').select('id', { count: 'exact', head: true }).eq('status', 'pendiente')
    ]);

    if (subError) {
      throw subError;
    }

    if (!subscriptions || subscriptions.length === 0) {
      return new Response(
        JSON.stringify({ sent: 0, message: 'No hay dispositivos de administradora suscritos' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const payload = JSON.stringify({
      title: '💅 Nueva Cita Agendada',
      body: `${record.cliente || 'Nueva clienta'} • ${record.service || 'Servicio'} (${record.date || 'Ver detalles'})`,
      url: './?tab=citas',
      tag: record.id || 'carolinas-new-booking',
      badgeCount: typeof pendingCount === 'number' ? pendingCount : 1
    });

    let sent = 0;
    const staleEndpoints: string[] = [];

    await Promise.all(
      subscriptions.map(async (sub) => {
        const pushSubscription = {
          endpoint: sub.endpoint,
          keys: {
            p256dh: sub.p256dh,
            auth: sub.auth
          }
        };

        try {
          await webpush.sendNotification(pushSubscription, payload, {
            TTL: 60 * 60 * 12,
            urgency: 'high'
          });
          sent += 1;
        } catch (err: unknown) {
          const statusCode = (err as { statusCode?: number })?.statusCode;
          if (statusCode === 404 || statusCode === 410) {
            staleEndpoints.push(sub.endpoint);
          } else {
            console.error('Error enviando Web Push:', err);
          }
        }
      })
    );

    if (staleEndpoints.length > 0) {
      await supabase
        .from('admin_push_subscriptions')
        .delete()
        .in('endpoint', staleEndpoints);
    }

    return new Response(
      JSON.stringify({ sent, cleaned: staleEndpoints.length }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Error en notify-new-booking:', error);
    return new Response(
      JSON.stringify({ error: String(error) }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
});
