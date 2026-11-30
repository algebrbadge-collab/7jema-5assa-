import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter } from 'node:events';

const { realtimeHub } = await import('../realtime/hub.js');

function fakeStream(headers = {}) {
  const req = new EventEmitter();
  req.headers = headers;
  req.query = {};
  req.socket = { setTimeout() {}, setNoDelay() {}, setKeepAlive() {} };
  const res = new EventEmitter();
  res.frames = [];
  res.status = () => res;
  res.setHeader = () => {};
  res.flushHeaders = () => {};
  res.write = (chunk) => { res.frames.push(chunk); return true; };
  res.end = () => {};
  res.json = () => res;
  return { req, res };
}

function events(res, name) {
  return res.frames
    .filter((f) => f.includes(`event: ${name}\n`))
    .map((f) => JSON.parse(f.split('data: ')[1]));
}

test.after(() => realtimeHub.closeAll());

test('events are delivered only to subscribers of the same shop', () => {
  const a = fakeStream();
  const b = fakeStream();
  realtimeHub.subscribe(a.req, a.res, { shopId: 'shop-a', user: { id: 'u1', role: 'owner' } });
  realtimeHub.subscribe(b.req, b.res, { shopId: 'shop-b', user: { id: 'u2', role: 'owner' } });

  realtimeHub.publish('shop-a', { resource: 'transactions', action: 'created', data: { id: 't1', amount_collected: 20 } });

  assert.equal(events(a.res, 'change').length, 1);
  assert.equal(events(a.res, 'change')[0].data.amount_collected, 20);
  assert.equal(events(b.res, 'change').length, 0);
  a.req.emit('close');
  b.req.emit('close');
});

test('barbers and customers only see details of their own records', () => {
  const barber = fakeStream();
  const customer = fakeStream();
  realtimeHub.subscribe(barber.req, barber.res, { shopId: 'shop-c', user: { id: 'b', role: 'barber', barber_id: 'B1' } });
  realtimeHub.subscribe(customer.req, customer.res, { shopId: 'shop-c', user: { id: 'c1', role: 'customer' } });

  realtimeHub.publish('shop-c', { resource: 'transactions', action: 'created', data: { barber_id: 'B2', amount_collected: 50 } });
  realtimeHub.publish('shop-c', { resource: 'transactions', action: 'created', data: { barber_id: 'B1', amount_collected: 30 } });
  realtimeHub.publish('shop-c', { resource: 'appointments', action: 'created', data: { customer_id: 'c2', customer_name: 'Other' } });
  realtimeHub.publish('shop-c', { resource: 'appointments', action: 'created', data: { customer_id: 'c1', customer_name: 'Me' } });

  const barberEvents = events(barber.res, 'change');
  assert.equal(barberEvents[0].data, null);
  assert.equal(barberEvents[1].data.amount_collected, 30);

  const customerEvents = events(customer.res, 'change');
  assert.equal(customerEvents.length, 2, 'customers never receive transaction events');
  assert.equal(customerEvents[0].data, null);
  assert.equal(customerEvents[1].data.customer_name, 'Me');
  barber.req.emit('close');
  customer.req.emit('close');
});

test('reconnecting clients receive missed events via Last-Event-ID', () => {
  const first = fakeStream();
  realtimeHub.subscribe(first.req, first.res, { shopId: 'shop-d', user: { id: 'o', role: 'owner' } });
  realtimeHub.publish('shop-d', { resource: 'expenses', action: 'created', data: { amount: 1 } });
  const idLine = first.res.frames.find((f) => f.startsWith('id: '));
  const lastId = idLine.split('\n')[0].slice(4);
  first.req.emit('close');

  realtimeHub.publish('shop-d', { resource: 'expenses', action: 'created', data: { amount: 2 } });
  realtimeHub.publish('shop-d', { resource: 'expenses', action: 'created', data: { amount: 3 } });

  const second = fakeStream({ 'last-event-id': lastId });
  realtimeHub.subscribe(second.req, second.res, { shopId: 'shop-d', user: { id: 'o', role: 'owner' } });
  assert.deepEqual(events(second.res, 'change').map((e) => e.data.amount), [2, 3]);

  const stale = fakeStream({ 'last-event-id': 'old-boot:1' });
  realtimeHub.subscribe(stale.req, stale.res, { shopId: 'shop-d', user: { id: 'o', role: 'owner' } });
  assert.equal(events(stale.res, 'resync').length, 1);
  second.req.emit('close');
  stale.req.emit('close');
});

test('public booking channel never exposes customer details', () => {
  const pub = fakeStream();
  realtimeHub.subscribe(pub.req, pub.res, { shopId: 'shop-e', isPublic: true });
  realtimeHub.publish('shop-e', { resource: 'appointments', action: 'created', data: { customer_name: 'Secret', customer_phone: '123', appointment_date: '2026-12-01' } });
  realtimeHub.publish('shop-e', { resource: 'transactions', action: 'created', data: { amount_collected: 9 } });
  const evts = events(pub.res, 'change');
  assert.equal(evts.length, 1);
  assert.equal(evts[0].date, '2026-12-01');
  assert.equal(JSON.stringify(evts[0]).includes('Secret'), false);
  pub.req.emit('close');
});

test('events relayed from another instance reach local subscribers; own echoes are ignored', () => {
  const sent = []
  let deliver = null
  realtimeHub.attachBus({ send: (m) => sent.push(m), onMessage: (fn) => { deliver = fn } })

  const s = fakeStream()
  realtimeHub.subscribe(s.req, s.res, { shopId: 'shop-bus', user: { id: 'o', role: 'owner' } })

  realtimeHub.publish('shop-bus', { resource: 'transactions', action: 'created', data: { amount_collected: 7 } })
  assert.equal(sent.length, 1, 'local publish is relayed to the bus')
  assert.equal(sent[0].origin, realtimeHub.bootId)

  deliver(sent[0]) // our own message echoed back: must not duplicate
  deliver({ origin: 'other-instance', shopId: 'shop-bus', event: { resource: 'expenses', action: 'created', data: { amount: 3 }, at: new Date().toISOString() } })

  const got = events(s.res, 'change')
  assert.deepEqual(got.map((e) => e.resource), ['transactions', 'expenses'])
  realtimeHub.bus = null
  s.req.emit('close')
})
