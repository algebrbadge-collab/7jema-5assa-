import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-auth-tests';
process.env.SUPABASE_URL = 'https://supabase.test.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

const [{ default: supabase }, auth, transactions] = await Promise.all([
  import('../config/supabase.js'),
  import('../middleware/auth.js'),
  import('../controllers/transactionsController.js'),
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
  range() { return this; }
  update(payload) { this.operation = 'update'; this.payload = payload; return this; }
  eq(column, value) { this.filters.push([column, value]); return this; }

  async single() {
    const result = await this.execute();
    return result.data ? { data: result.data[0] || null, error: result.data.length ? null : { message: 'not found' } } : result;
  }

  async maybeSingle() {
    const result = await this.execute();
    return { data: result.data?.[0] || null, error: result.error || null };
  }

  then(resolve, reject) {
    return this.execute().then(resolve, reject);
  }

  async execute() {
    const tableRows = this.rows[this.table] || [];
    const matchingRows = tableRows.filter((row) => this.filters.every(([column, value]) => row[column] === value));
    if (this.operation === 'update') {
      matchingRows.forEach((row) => Object.assign(row, this.payload));
      this.writes.push({ table: this.table, count: matchingRows.length });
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
    statusCode: null,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test('transaction listing never returns another shop records', async () => {
  const restore = installFakeDatabase({
    transactions: [
      { id: 'tx-a', shop_id: 'shop-a', service_price_snapshot: 20, commission_amount: 10, shop_share: 10 },
      { id: 'tx-b', shop_id: 'shop-b', service_price_snapshot: 90, commission_amount: 45, shop_share: 45 },
    ],
  });
  try {
    const res = responseRecorder();
    await transactions.listTransactions({ user: { id: 'owner-a', role: 'owner', shop_id: 'shop-a' }, query: {} }, res);
    assert.deepEqual(res.body.data.map((row) => row.id), ['tx-a']);
  } finally {
    restore();
  }
});

test('transaction void cannot modify a record belonging to another shop', async () => {
  const rows = {
    transactions: [{ id: 'tx-b', shop_id: 'shop-b', is_void: false }],
  };
  const restore = installFakeDatabase(rows);
  try {
    const res = responseRecorder();
    await transactions.voidTransaction({
      params: { id: 'tx-b' },
      body: { void_reason: 'test' },
      user: { id: 'owner-a', role: 'owner', shop_id: 'shop-a' },
    }, res);
    assert.equal(res.statusCode, 404);
    assert.equal(rows.transactions[0].is_void, false);
    assert.deepEqual(restore(), []);
  } catch (error) {
    restore();
    throw error;
  }
});

test('revoked persisted sessions are rejected by authentication', async () => {
  const token = auth.generateToken({ id: 'user-a', role: 'owner', shop_id: 'shop-a' });
  const sessionId = auth.verifyToken(token).sid;
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const restore = installFakeDatabase({
    user_sessions: [{
      id: sessionId,
      user_id: 'user-a',
      token_hash: tokenHash,
      expires_at: new Date(Date.now() + 60_000).toISOString(),
      is_revoked: true,
    }],
    users: [{ id: 'user-a', is_verified: true, role: 'owner', shop_id: 'shop-a' }],
  });
  try {
    const res = responseRecorder();
    let continued = false;
    await auth.requireAuthentication({
      method: 'GET',
      originalUrl: '/api/transactions',
      headers: { authorization: `Bearer ${token}` },
    }, res, () => { continued = true; });
    assert.equal(res.statusCode, 401);
    assert.equal(continued, false);
  } finally {
    restore();
  }
});