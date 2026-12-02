import { randomUUID } from 'crypto';

/**
 * In-process realtime hub (Server-Sent Events).
 *
 * Every mutation that goes through the API is published here and fanned out to
 * all connected clients of the same shop. Each shop keeps a short replay buffer
 * so a client that reconnects with `Last-Event-ID` receives exactly the events it
 * missed; if the gap is too large the client is told to fully resync instead.
 *
 * Privacy: owners receive full event summaries. Barbers and customers receive
 * full summaries only for records that belong to them; everything else is
 * delivered as a bare "something changed" signal so caches still refresh.
 */

const REPLAY_BUFFER_SIZE = Number(process.env.REALTIME_REPLAY_BUFFER || 500);
const HEARTBEAT_MS = Number(process.env.REALTIME_HEARTBEAT_MS || 15000);
const MAX_CLIENTS_PER_SHOP = Number(process.env.REALTIME_MAX_CLIENTS_PER_SHOP || 200);

// Resources a customer is allowed to hear about at all.
const CUSTOMER_RESOURCES = new Set(['appointments', 'services', 'barbers', 'shop']);
// Resources sent to the public (anonymous booking page) channel.
const PUBLIC_RESOURCES = new Set(['appointments', 'services', 'barbers']);

class RealtimeHub {
  constructor() {
    /** @type {Map<string, Set<object>>} */
    this.clients = new Map();
    /** @type {Map<string, Set<object>>} */
    this.publicClients = new Map();
    /** @type {Set<object>} */
    this.adminClients = new Set();
    /** @type {Map<string, object[]>} */
    this.buffers = new Map();
    this.seq = Date.now(); // monotonic, survives within a process; restarts force a resync
    this.bootId = randomUUID();
    this.heartbeat = setInterval(() => this.#beat(), HEARTBEAT_MS);
    this.heartbeat.unref?.();
  }

  stats() {
    let privateCount = 0;
    let publicCount = 0;
    const onlineUserIds = new Set();
    for (const set of this.clients.values()) {
      privateCount += set.size;
      for (const client of set) {
        if (client.user?.id) onlineUserIds.add(client.user.id);
      }
    }
    for (const set of this.publicClients.values()) publicCount += set.size;
    return {
      shops: this.clients.size,
      clients: privateCount,
      publicClients: publicCount,
      adminClients: this.adminClients.size,
      onlineUsers: onlineUserIds.size,
      seq: this.seq,
      bus: this.bus?.status?.() ?? 'off',
    };
  }

  subscribeAdmin(req, res, { user }) {
    req.socket.setTimeout(0);
    req.socket.setNoDelay(true);
    req.socket.setKeepAlive(true);

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const client = {
      id: randomUUID(),
      res,
      user,
      clientId: String(req.headers['x-client-id'] || '').slice(0, 64) || null,
      connectedAt: Date.now(),
    };

    this.adminClients.add(client);

    this.#write(client, `retry: 3000\n\n`);
    this.#send(client, 'hello', {
      boot: this.bootId,
      seq: this.seq,
      heartbeat_ms: HEARTBEAT_MS,
      server_time: new Date().toISOString(),
    });

    const cleanup = () => {
      this.adminClients.delete(client);
    };
    req.on('close', cleanup);
    res.on('error', cleanup);
  }

  publishAdmin(event) {
    if (!event) return;
    const payload = {
      ...event,
      seq: ++this.seq,
      at: event.at || new Date().toISOString(),
    };
    for (const client of this.adminClients) {
      this.#send(client, 'change', payload, `${this.bootId}:${payload.seq}`);
    }
  }

  disconnectUser(userId, reason = 'revoked') {
    if (!userId) return 0;
    let closed = 0;
    for (const [shopId, set] of this.clients.entries()) {
      for (const client of Array.from(set)) {
        if (client.user?.id === userId) {
          try {
            this.#send(client, 'shutdown', { reason, reconnect: false });
            client.res.end();
          } catch { /* socket already gone */ }
          set.delete(client);
          closed += 1;
        }
      }
      if (set.size === 0) this.clients.delete(shopId);
    }
    for (const client of Array.from(this.adminClients)) {
      if (client.user?.id === userId) {
        try {
          this.#send(client, 'shutdown', { reason, reconnect: false });
          client.res.end();
        } catch { /* socket already gone */ }
        this.adminClients.delete(client);
        closed += 1;
      }
    }
    return closed;
  }

  /**
   * Attach an Express response as an SSE stream.
   */
  subscribe(req, res, { shopId, user = null, isPublic = false }) {
    const registry = isPublic ? this.publicClients : this.clients;
    const set = registry.get(shopId) || new Set();
    if (set.size >= MAX_CLIENTS_PER_SHOP) {
      res.status(429).json({ success: false, error: 'عدد الاتصالات اللحظية تجاوز الحد المسموح' });
      return;
    }

    req.socket.setTimeout(0);
    req.socket.setNoDelay(true);
    req.socket.setKeepAlive(true);

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no'); // nginx: never buffer this response
    res.flushHeaders?.();

    const client = {
      id: randomUUID(),
      res,
      user,
      clientId: String(req.headers['x-client-id'] || '').slice(0, 64) || null,
      connectedAt: Date.now(),
    };

    set.add(client);
    registry.set(shopId, set);

    // Advise the browser on retry delay and say hello.
    this.#write(client, `retry: 3000\n\n`);
    this.#send(client, 'hello', {
      boot: this.bootId,
      seq: this.seq,
      heartbeat_ms: HEARTBEAT_MS,
      server_time: new Date().toISOString(),
    });

    // Replay missed events if the client tells us where it left off.
    const lastEventId = req.headers['last-event-id'] || req.query.last_event_id;
    if (lastEventId && !isPublic) {
      const [boot, seqStr] = String(lastEventId).split(':');
      const lastSeq = Number(seqStr);
      const buffer = this.buffers.get(shopId) || [];
      if (boot !== this.bootId || !Number.isFinite(lastSeq)) {
        this.#send(client, 'resync', { reason: 'server_restarted' });
      } else if (buffer.length && buffer[0].seq > lastSeq + 1) {
        this.#send(client, 'resync', { reason: 'gap_too_large' });
      } else {
        for (const evt of buffer) {
          if (evt.seq > lastSeq) this.#deliver(client, evt, false);
        }
      }
    }

    const cleanup = () => {
      set.delete(client);
      if (set.size === 0) registry.delete(shopId);
    };
    req.on('close', cleanup);
    res.on('error', cleanup);
  }

  /**
   * Publish a change to every subscriber of a shop.
   */
  /**
   * Connect a cross-instance bus (see realtime/bus.js). With several server
   * instances (serverless, horizontal scaling), every instance relays the
   * events it publishes and delivers the ones published elsewhere.
   */
  attachBus(bus) {
    this.bus = bus;
    bus.onMessage(({ origin, shopId, event }) => {
      if (origin === this.bootId || !shopId || !event?.resource) return;
      this.#ingest(shopId, event);
    });
  }

  publish(shopId, { resource, action, recordId = null, data = null, actor = null }) {
    if (!shopId || !resource) return;
    const event = {
      resource,
      action,
      record_id: recordId,
      data,
      actor,
      at: new Date().toISOString(),
    };
    this.#ingest(shopId, event);
    this.bus?.send({ origin: this.bootId, shopId, event });
  }

  #ingest(shopId, event) {
    const evt = { ...event, seq: ++this.seq };
    const { resource } = evt;

    const buffer = this.buffers.get(shopId) || [];
    buffer.push(evt);
    if (buffer.length > REPLAY_BUFFER_SIZE) buffer.splice(0, buffer.length - REPLAY_BUFFER_SIZE);
    this.buffers.set(shopId, buffer);

    for (const client of this.clients.get(shopId) || []) this.#deliver(client, evt, false);
    if (PUBLIC_RESOURCES.has(resource)) {
      for (const client of this.publicClients.get(shopId) || []) this.#deliver(client, evt, true);
    }
    for (const client of this.adminClients) {
      this.#send(client, 'change', { ...evt, shop_id: shopId }, `${this.bootId}:${evt.seq}`);
    }
  }

  closeAll() {
    clearInterval(this.heartbeat);
    for (const registry of [this.clients, this.publicClients]) {
      for (const set of registry.values()) {
        for (const client of set) {
          try {
            this.#send(client, 'shutdown', { reconnect: true });
            client.res.end();
          } catch { /* socket already gone */ }
        }
      }
      registry.clear();
    }
    for (const client of this.adminClients) {
      try {
        this.#send(client, 'shutdown', { reconnect: true });
        client.res.end();
      } catch { /* socket already gone */ }
    }
    this.adminClients.clear();
  }

  #deliver(client, evt, isPublic) {
    const payload = isPublic ? this.#publicView(evt) : this.#viewFor(client.user, evt);
    if (!payload) return;
    this.#send(client, 'change', payload, `${this.bootId}:${evt.seq}`);
  }

  #publicView(evt) {
    // Anonymous visitors only learn that availability may have changed.
    return {
      resource: evt.resource,
      action: evt.action,
      date: evt.data?.appointment_date || null,
      barber_id: evt.data?.barber_id || null,
      at: evt.at,
    };
  }

  #viewFor(user, evt) {
    const base = {
      seq: evt.seq,
      resource: evt.resource,
      action: evt.action,
      record_id: evt.record_id,
      actor: evt.actor,
      at: evt.at,
    };
    if (!user) return null;
    if (user.role === 'owner') return { ...base, data: evt.data };

    if (user.role === 'barber') {
      const own = evt.data?.barber_id && evt.data.barber_id === user.barber_id;
      return { ...base, data: own ? evt.data : null };
    }

    if (user.role === 'customer') {
      if (!CUSTOMER_RESOURCES.has(evt.resource)) return null;
      const own = evt.data?.customer_id && evt.data.customer_id === user.id;
      return { ...base, data: own ? evt.data : null };
    }
    return null;
  }

  #beat() {
    const frame = `event: ping\ndata: {"t":${Date.now()}}\n\n`;
    for (const registry of [this.clients, this.publicClients]) {
      for (const set of registry.values()) {
        for (const client of set) this.#write(client, frame);
      }
    }
    for (const client of this.adminClients) this.#write(client, frame);
  }

  #send(client, event, data, id) {
    let frame = '';
    if (id) frame += `id: ${id}\n`;
    frame += `event: ${event}\n`;
    frame += `data: ${JSON.stringify(data)}\n\n`;
    this.#write(client, frame);
  }

  #write(client, frame) {
    try {
      client.res.write(frame);
      client.res.flush?.();
    } catch {
      /* closed sockets are cleaned up by their close handler */
    }
  }
}

export const realtimeHub = new RealtimeHub();

// ─── Mutation → event mapping ────────────────────────────────────────────────

const RESOURCE_ALIASES = {
  'quick-entry': 'transactions',
  invitations: 'invitations',
  settings: 'settings',
};

// Fields safe to broadcast as an event summary (never secrets / hashes).
const SUMMARY_FIELDS = [
  'id', 'shop_id', 'barber_id', 'customer_id', 'service_id',
  'customer_name', 'appointment_date', 'appointment_time', 'status',
  'service_name_snapshot', 'service_price_snapshot', 'amount_collected',
  'payment_status', 'payment_method', 'transaction_date', 'is_void',
  'amount', 'category_id', 'expense_date', 'description', 'is_paid',
  'name', 'name_ar', 'price', 'is_active', 'commission_rate', 'total_price',
];

function summarize(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
  const out = {};
  for (const key of SUMMARY_FIELDS) {
    if (record[key] !== undefined) out[key] = record[key];
  }
  if (record.barbers && typeof record.barbers === 'object') {
    out.barber_name = record.barbers.name_ar || record.barbers.name || null;
  }
  if (record.services && typeof record.services === 'object') {
    out.service_name = record.services.name_ar || record.services.name || null;
  }
  return Object.keys(out).length ? out : null;
}

function actionFor(method, path) {
  if (method === 'POST') {
    if (/\/(void|cancel|revoke)\b/.test(path)) return 'updated';
    return 'created';
  }
  if (method === 'DELETE') return 'deleted';
  return 'updated';
}

/**
 * Express middleware: after any successful API mutation, publish an event to
 * the shop's realtime channel. Works for every controller without touching
 * them, because it observes the JSON response that is sent back.
 */
export function realtimePublisher(req, res, next) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();

  const fullPath = String(req.originalUrl || '').split('?')[0];
  const segments = fullPath.split('/').filter(Boolean); // ['api', 'transactions', ...]
  const rawResource = segments[1];
  if (!rawResource || ['auth', 'realtime', 'health', 'public'].includes(rawResource)) return next();
  const resource = RESOURCE_ALIASES[rawResource] || rawResource;

  const originalJson = res.json.bind(res);
  res.json = (body) => {
    try {
      if (res.statusCode >= 200 && res.statusCode < 300 && body?.success !== false) {
        const records = Array.isArray(body?.data) ? body.data : [body?.data];
        const first = records.find((r) => r && typeof r === 'object') || null;
        const shopId = req.user?.shop_id || first?.shop_id || null;
        if (shopId) {
          realtimeHub.publish(shopId, {
            resource,
            action: actionFor(req.method, fullPath),
            recordId: first?.id || req.params?.id || segments[2] || null,
            data: summarize(first),
            actor: {
              user_id: req.user?.id || null,
              role: req.user?.role || 'guest',
              client_id: String(req.headers['x-client-id'] || '').slice(0, 64) || null,
            },
          });
        }
      }
    } catch (err) {
      console.error('[realtime] publish failed', err);
    }
    return originalJson(body);
  };
  next();
}
