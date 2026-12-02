import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import test from 'node:test';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-auth-tests';
process.env.SUPABASE_URL = 'https://supabase.test.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
process.env.SUPER_ADMIN_SIGNUP_CODE = '55667788';

const [{ default: supabase }, auth, authController, adminController, { parseRegistrationEmail }, { realtimeHub }] = await Promise.all([
  import('../config/supabase.js'),
  import('../middleware/auth.js'),
  import('../controllers/authController.js'),
  import('../controllers/adminController.js'),
  import('../utils/adminSignupCode.js'),
  import('../realtime/hub.js'),
]);

class FakeQuery {
  constructor(table, rows, writes) {
    this.table = table;
    this.rows = rows;
    this.writes = writes;
    this.filters = [];
    this.operation = 'select';
    this.payload = null;
  }

  select() { return this; }
  order() { return this; }
  limit() { return this; }
  range() { return this; }
  insert(payload) { this.operation = 'insert'; this.payload = payload; return this; }
  update(payload) { this.operation = 'update'; this.payload = payload; return this; }
  eq(column, value) { this.filters.push([column, value]); return this; }

  async single() {
    const result = await this.execute();
    return {
      data: result.data?.[0] || null,
      error: result.data?.length ? null : { message: 'not found' },
    };
  }

  async maybeSingle() {
    const result = await this.execute();
    return { data: result.data?.[0] || null, error: result.error || null };
  }

  then(resolve, reject) {
    return this.execute().then(resolve, reject);
  }

  async execute() {
    if (!this.rows[this.table]) this.rows[this.table] = [];
    const tableRows = this.rows[this.table];

    if (this.operation === 'insert') {
      const items = Array.isArray(this.payload) ? this.payload : [this.payload];
      tableRows.push(...items);
      this.writes.push({ table: this.table, op: 'insert', count: items.length });
      return { data: items, error: null, count: items.length };
    }

    const matchingRows = tableRows.filter((row) =>
      this.filters.every(([column, value]) => row[column] === value)
    );

    if (this.operation === 'update') {
      matchingRows.forEach((row) => Object.assign(row, this.payload));
      this.writes.push({ table: this.table, op: 'update', count: matchingRows.length });
    }

    return { data: matchingRows, error: null, count: matchingRows.length };
  }
}

function installFakeDatabase(rows) {
  const writes = [];
  const originalFrom = supabase.from;
  supabase.from = (table) => new FakeQuery(table, rows, writes);
  return () => {
    supabase.from = originalFrom;
    return writes;
  };
}

function responseRecorder() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

function fakeStream() {
  const req = new EventEmitter();
  req.headers = {};
  req.query = {};
  req.socket = { setTimeout() {}, setNoDelay() {}, setKeepAlive() {} };
  const res = new EventEmitter();
  res.frames = [];
  res.ended = false;
  res.status = () => res;
  res.setHeader = () => {};
  res.flushHeaders = () => {};
  res.write = (chunk) => { res.frames.push(chunk); return true; };
  res.end = () => { res.ended = true; };
  res.json = () => res;
  return { req, res };
}

test.after(() => realtimeHub.closeAll());

test('isUserCurrentlyBanned handles permanent, temporary, and expired bans', () => {
  assert.equal(auth.isUserCurrentlyBanned(null), false);
  assert.equal(auth.isUserCurrentlyBanned({ is_banned: false }), false);
  assert.equal(auth.isUserCurrentlyBanned({ is_banned: true, banned_until: null }), true);
  assert.equal(
    auth.isUserCurrentlyBanned({ is_banned: true, banned_until: new Date(Date.now() + 3600_000).toISOString() }),
    true
  );
  assert.equal(
    auth.isUserCurrentlyBanned({ is_banned: true, banned_until: new Date(Date.now() - 1000).toISOString() }),
    false
  );
});

test('banned user is immediately rejected with 403 even with an active JWT session', async () => {
  const token = auth.generateToken({ id: 'cust-1', role: 'customer', shop_id: null });
  const sessionId = auth.verifyToken(token).sid;
  const tokenHash = createHash('sha256').update(token).digest('hex');

  const restore = installFakeDatabase({
    user_sessions: [{
      id: sessionId,
      user_id: 'cust-1',
      token_hash: tokenHash,
      expires_at: new Date(Date.now() + 60_000).toISOString(),
      is_revoked: false,
    }],
    users: [{
      id: 'cust-1',
      is_verified: true,
      role: 'customer',
      shop_id: null,
      is_banned: true,
      ban_reason: 'Repeated no-shows',
      banned_until: null,
    }],
  });

  try {
    const res = responseRecorder();
    let continued = false;
    await auth.requireAuthentication({
      method: 'GET',
      originalUrl: '/api/appointments',
      headers: { authorization: `Bearer ${token}` },
    }, res, () => { continued = true; });

    assert.equal(continued, false);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.banned, true);
    assert.equal(res.body.ban_reason, 'Repeated no-shows');
  } finally {
    restore();
  }
});

test('requireRole("admin") strictly allows admin and rejects owner/barber/customer', () => {
  const guard = auth.requireRole('admin');
  for (const role of ['owner', 'barber', 'customer']) {
    const res = responseRecorder();
    let continued = false;
    guard({ user: { id: 'u1', role } }, res, () => { continued = true; });
    assert.equal(continued, false);
    assert.equal(res.statusCode, 403);
  }

  const okRes = responseRecorder();
  let okContinued = false;
  guard({ user: { id: 'adm', role: 'admin' } }, okRes, () => { okContinued = true; });
  assert.equal(okContinued, true);
});

test('banAccount bans user, revokes all active sessions, disconnects SSE, and prevents self-ban', async () => {
  const rows = {
    users: [
      { id: 'admin-1', email: 'admin@ajjem.com', full_name: 'Admin', role: 'admin', shop_id: null, is_banned: false },
      { id: 'cust-2', email: 'cust@ajjem.com', full_name: 'Customer Two', role: 'customer', shop_id: null, is_banned: false },
    ],
    user_sessions: [
      { id: 'sess-1', user_id: 'cust-2', is_revoked: false, created_at: new Date().toISOString() },
      { id: 'sess-2', user_id: 'cust-2', is_revoked: true, created_at: new Date().toISOString() },
    ],
    security_logs: [],
    user_activity_logs: [],
    audit_log: [],
  };

  const restore = installFakeDatabase(rows);
  const stream = fakeStream();
  realtimeHub.subscribe(stream.req, stream.res, { shopId: 'shop-1', user: { id: 'cust-2', role: 'customer' } });

  try {
    // Prevent self-ban
    const selfRes = responseRecorder();
    await adminController.banAccount({
      params: { id: 'admin-1' },
      body: { reason: 'oops' },
      user: { id: 'admin-1', role: 'admin' },
      ip: '127.0.0.1',
      headers: {},
    }, selfRes);
    assert.equal(selfRes.statusCode, 400);

    // Ban customer
    const banRes = responseRecorder();
    await adminController.banAccount({
      params: { id: 'cust-2' },
      body: { reason: 'Abuse', duration_hours: 24 },
      user: { id: 'admin-1', role: 'admin' },
      ip: '127.0.0.1',
      headers: { 'user-agent': 'TestBrowser' },
    }, banRes);

    assert.equal(banRes.statusCode, 200);
    assert.equal(banRes.body.success, true);
    assert.equal(rows.users[1].is_banned, true);
    assert.equal(rows.users[1].ban_reason, 'Abuse');
    assert.ok(rows.users[1].banned_until);
    assert.equal(rows.user_sessions[0].is_revoked, true);
    assert.equal(rows.user_sessions[0].revoke_reason, 'account_banned');
    assert.equal(stream.res.ended, true);
    assert.equal(rows.security_logs.some((l) => l.event_type === 'ACCOUNT_BANNED'), true);
    assert.equal(rows.user_activity_logs.some((l) => l.event_type === 'ACCOUNT_BANNED'), true);

    // Unban customer
    const unbanRes = responseRecorder();
    await adminController.unbanAccount({
      params: { id: 'cust-2' },
      user: { id: 'admin-1', role: 'admin' },
      ip: '127.0.0.1',
      headers: {},
    }, unbanRes);
    assert.equal(unbanRes.statusCode, 200);
    assert.equal(rows.users[1].is_banned, false);
    assert.equal(rows.users[1].ban_reason, null);
  } finally {
    stream.req.emit('close');
    restore();
  }
});

test('listAccounts and listSessions strip secrets and compute enter/exit statuses', async () => {
  const now = Date.now();
  const rows = {
    users: [
      {
        id: 'u-online',
        email: 'online@ajjem.com',
        full_name: 'Online Customer',
        role: 'customer',
        shop_id: null,
        password_hash: '$2b$10$secret',
        reset_token: 'SECRET123',
        is_verified: true,
        is_banned: false,
        created_at: new Date(now - 86400_000).toISOString(),
      },
    ],
    shops: [],
    user_sessions: [
      {
        id: 's-online',
        user_id: 'u-online',
        token_hash: 'hash-secret',
        ip_address: '10.0.0.5',
        device_info: 'Mozilla/5.0 Chrome/120.0 Windows',
        current_path: '/book',
        created_at: new Date(now - 600_000).toISOString(),
        last_active_at: new Date(now - 30_000).toISOString(),
        expires_at: new Date(now + 3600_000).toISOString(),
        is_revoked: false,
      },
      {
        id: 's-exited',
        user_id: 'u-online',
        token_hash: 'hash-old',
        ip_address: '10.0.0.5',
        device_info: 'Mozilla/5.0 Safari/17.0 iPhone',
        created_at: new Date(now - 7200_000).toISOString(),
        last_active_at: new Date(now - 3600_000).toISOString(),
        revoked_at: new Date(now - 3600_000).toISOString(),
        revoke_reason: 'manual_logout',
        expires_at: new Date(now + 3600_000).toISOString(),
        is_revoked: true,
      },
    ],
    appointments: [{ id: 'a1', customer_id: 'u-online', total_price: 25, status: 'completed' }],
    transactions: [],
  };

  const restore = installFakeDatabase(rows);
  try {
    const accRes = responseRecorder();
    await adminController.listAccounts({ query: {} }, accRes);
    assert.equal(accRes.statusCode, 200);
    assert.equal(accRes.body.data.length, 1);
    const acc = accRes.body.data[0];
    assert.equal(acc.password_hash, undefined);
    assert.equal(acc.reset_token, undefined);
    assert.equal(acc.is_online, true);
    assert.equal(acc.current_path, '/book');
    assert.equal(acc.monetary_total, 25);

    const sessRes = responseRecorder();
    await adminController.listSessions({ query: {} }, sessRes);
    assert.equal(sessRes.statusCode, 200);
    assert.equal(sessRes.body.data.length, 2);
    const statuses = sessRes.body.data.map((s) => s.status).sort();
    assert.deepEqual(statuses, ['EXITED', 'ONLINE']);
    assert.equal(sessRes.body.data[0].token_hash, undefined);
  } finally {
    restore();
  }
});

test('parseRegistrationEmail extracts email and detects Super Admin signup code 55667788', () => {
  for (const variant of [
    'boss@ajjem.com55667788',
    'boss@ajjem.com+55667788',
    'boss@ajjem.com#55667788',
    'boss@ajjem.com:55667788',
    'boss@ajjem.com 55667788',
    'boss+55667788@ajjem.com',
  ]) {
    const parsed = parseRegistrationEmail(variant);
    assert.equal(parsed.isValidEmail, true, variant);
    assert.equal(parsed.isAdminCode, true, variant);
    assert.equal(parsed.cleanEmail, 'boss@ajjem.com', variant);
  }

  const normal = parseRegistrationEmail('client@ajjem.com');
  assert.equal(normal.isValidEmail, true);
  assert.equal(normal.isAdminCode, false);
  assert.equal(normal.cleanEmail, 'client@ajjem.com');

  const wrongCode = parseRegistrationEmail('client@ajjem.com99999999');
  assert.equal(wrongCode.isValidEmail, false);
  assert.equal(wrongCode.isAdminCode, false);
});

test('registerCustomer with secret code creates a single Super Admin and blocks a second one', async () => {
  const rows = {
    users: [],
    user_sessions: [],
    security_logs: [],
    user_activity_logs: [],
  };

  const restore = installFakeDatabase(rows);
  try {
    const res1 = responseRecorder();
    await authController.registerCustomer({
      body: {
        full_name: 'Platform Boss',
        phone: '+216 99 000 000',
        email: 'boss@ajjem.com55667788',
        password: 'StrongPassword123!',
      },
      ip: '127.0.0.1',
      headers: { 'user-agent': 'TestBrowser' },
      originalUrl: '/api/auth/register-customer',
    }, res1);

    assert.equal(res1.statusCode, 201);
    assert.equal(res1.body.user.role, 'admin');
    assert.equal(res1.body.user.email, 'boss@ajjem.com');
    assert.equal(res1.body.user.shop_id, null);
    assert.equal(rows.users.length, 1);
    assert.equal(rows.users[0].role, 'admin');

    // Second attempt by anyone else with the code must be blocked
    const res2 = responseRecorder();
    await authController.registerCustomer({
      body: {
        full_name: 'Intruder',
        phone: '+216 99 111 111',
        email: 'other@ajjem.com+55667788',
        password: 'StrongPassword123!',
      },
      ip: '127.0.0.2',
      headers: { 'user-agent': 'TestBrowser' },
      originalUrl: '/api/auth/register-customer',
    }, res2);

    assert.equal(res2.statusCode, 403);
    assert.equal(rows.users.length, 1);
  } finally {
    restore();
  }
});


test('Super Admin can take control of a shop only through the act-as header on non-admin routes', async () => {
  const shopId = '11111111-2222-4333-8444-555555555555';
  const restore = installFakeDatabase({ shops: [{ id: shopId, name: 'Shop', name_ar: 'صالون', slug: 'shop', is_active: true }] });
  try {
    const admin = { id: 'admin-1', role: 'admin', shop_id: null, full_name: 'Boss' };

    const req = { user: { ...admin }, headers: { 'x-act-as-shop': shopId }, originalUrl: '/api/transactions' };
    await auth.applyShopImpersonation(req);
    assert.equal(req.user.role, 'owner');
    assert.equal(req.user.shop_id, shopId);
    assert.equal(req.user.id, 'admin-1', 'writes stay attributed to the admin');
    assert.equal(req.realUser.role, 'admin');
    assert.equal(auth.getActiveShopId(req), shopId);

    const adminRoute = { user: { ...admin }, headers: { 'x-act-as-shop': shopId }, originalUrl: '/api/admin/overview' };
    await auth.applyShopImpersonation(adminRoute);
    assert.equal(adminRoute.user.role, 'admin');

    const passwordRoute = { user: { ...admin }, headers: { 'x-act-as-shop': shopId }, originalUrl: '/api/auth/change-password' };
    await auth.applyShopImpersonation(passwordRoute);
    assert.equal(passwordRoute.user.role, 'admin');

    const meRoute = { user: { ...admin }, headers: { 'x-act-as-shop': shopId }, originalUrl: '/api/auth/me' };
    await auth.applyShopImpersonation(meRoute);
    assert.equal(meRoute.user.role, 'owner');

    const owner = { user: { id: 'o-1', role: 'owner', shop_id: 'other' }, headers: { 'x-act-as-shop': shopId }, originalUrl: '/api/transactions' };
    await auth.applyShopImpersonation(owner);
    assert.equal(owner.user.shop_id, 'other', 'non-admins can never switch shops');
    assert.equal(owner.realUser, undefined);

    const unknown = { user: { ...admin }, headers: { 'x-act-as-shop': '99999999-2222-4333-8444-555555555555' }, originalUrl: '/api/transactions' };
    await auth.applyShopImpersonation(unknown);
    assert.equal(unknown.user.role, 'admin');
  } finally {
    restore();
  }
});

test('Admin cannot promote another account to Super Admin', async () => {
  const restore = installFakeDatabase({ users: [{ id: 'u-2', role: 'owner', full_name: 'Owner', email: 'o@x.com' }] });
  try {
    const res = responseRecorder();
    await adminController.updateAccountModeration(
      { params: { id: 'u-2' }, body: { role: 'admin' }, user: { id: 'admin-1', role: 'admin' }, headers: {} },
      res
    );
    assert.equal(res.statusCode, 400);
  } finally {
    restore();
  }
});
