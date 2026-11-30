import { createHash } from 'crypto';
import { createClient } from '@supabase/supabase-js';

/**
 * Cross-instance event bus on Supabase Realtime Broadcast.
 *
 * Needed whenever the API runs as more than one process (Vercel serverless
 * functions, autoscaling containers): an event published by one instance must
 * reach SSE clients connected to another. Each instance joins one private
 * broadcast channel with the service-role key and relays its own events.
 *
 * The channel is private (Realtime Authorization) and its topic is derived
 * from the server secret, so browsers cannot join or eavesdrop on it.
 * Disable with REALTIME_BUS=off (single-instance deployments don't need it).
 */
export function createSupabaseBus({ url, serviceKey, secret }) {
  const topic = `ajjem-bus-${createHash('sha256').update(String(secret)).digest('hex').slice(0, 24)}`;
  const client = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    realtime: { params: { eventsPerSecond: 50 } },
  });

  const handlers = new Set();
  const queue = [];
  let ready = false;
  let state = 'connecting';
  let lastError = null;

  const channel = client.channel(topic, {
    config: { private: true, broadcast: { self: false, ack: false } },
  });

  channel.on('broadcast', { event: 'change' }, ({ payload }) => {
    for (const handler of handlers) {
      try { handler(payload) } catch (err) { console.error('[realtime-bus] handler failed', err) }
    }
  });

  channel.subscribe((status, err) => {
    state = status;
    if (status === 'SUBSCRIBED') {
      ready = true;
      lastError = null;
      while (queue.length) void channel.send({ type: 'broadcast', event: 'change', payload: queue.shift() });
    } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
      ready = false;
      lastError = err?.message || status;
      console.error(`[realtime-bus] ${status}${err ? `: ${err.message}` : ''} — retrying automatically`);
    } else if (status === 'CLOSED') {
      ready = false;
    }
  });

  return {
    status() {
      return { state, ready, queued: queue.length, last_error: lastError };
    },
    send(payload) {
      if (ready) {
        void channel.send({ type: 'broadcast', event: 'change', payload }).catch((e) => {
          console.error('[realtime-bus] send failed', e?.message || e);
        });
      } else if (queue.length < 200) {
        queue.push(payload);
      }
    },
    onMessage(handler) {
      handlers.add(handler);
    },
    async close() {
      await client.removeChannel(channel);
    },
  };
}
