import assert from 'node:assert/strict';
import test from 'node:test';
import jwt from 'jsonwebtoken';

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-auth-tests';
process.env.SUPABASE_URL = 'https://supabase.test.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

const {
  generateToken,
  isPublicApiRequest,
  requireAuthentication,
  requireRole,
  getActiveShopId,
  verifyToken,
  JWT_SECRET,
} = await import('../middleware/auth.js');

function responseRecorder() {
  return {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test('only explicit booking and account routes are public', () => {
  assert.equal(isPublicApiRequest('POST', '/api/appointments'), true);
  assert.equal(isPublicApiRequest('GET', '/api/appointments/available-slots?date=2026-11-12'), true);
  assert.equal(isPublicApiRequest('GET', '/api/barbers'), true);
  assert.equal(isPublicApiRequest('GET', '/api/invitations/verify/abc123'), true);
  assert.equal(isPublicApiRequest('POST', '/api/invitations/accept/abc123'), true);
  assert.equal(isPublicApiRequest('POST', '/api/invitations/abc123/accept'), true);
  assert.equal(isPublicApiRequest('GET', '/api/invitations'), false);
  assert.equal(isPublicApiRequest('POST', '/api/invitations'), false);
  assert.equal(isPublicApiRequest('DELETE', '/api/invitations/abc123'), false);
  assert.equal(isPublicApiRequest('POST', '/api/transactions'), false);
  assert.equal(isPublicApiRequest('GET', '/api/reports/cash-flow'), false);
  assert.equal(isPublicApiRequest('POST', '/api/settlements'), false);
});

test('public invitation verify and accept routes bypass login without a token', async () => {
  for (const [method, url] of [
    ['GET', '/api/invitations/verify/token-123'],
    ['POST', '/api/invitations/accept/token-123'],
    ['POST', '/api/invitations/token-123/accept'],
  ]) {
    const res = responseRecorder();
    let continued = false;
    await requireAuthentication({
      method,
      originalUrl: url,
      headers: {},
    }, res, () => { continued = true; });
    assert.equal(continued, true);
    assert.equal(res.statusCode, null);
  }
});

test('private API requests reject missing, expired, and invalidly signed tokens', async () => {
  for (const token of [
    null,
    jwt.sign({ id: 'user-1' }, JWT_SECRET, {
      expiresIn: -1,
      issuer: 'ajjem-api',
      audience: 'ajjem-client',
    }),
    jwt.sign({ id: 'user-1' }, 'a-different-secret-that-is-long-enough', {
      expiresIn: '1h',
      issuer: 'ajjem-api',
      audience: 'ajjem-client',
    }),
  ]) {
    const res = responseRecorder();
    let continued = false;
    const authorization = token ? { authorization: `Bearer ${token}` } : {};
    await requireAuthentication({
      method: 'GET',
      originalUrl: '/api/transactions',
      headers: authorization,
    }, res, () => { continued = true; });
    assert.equal(res.statusCode, 401);
    assert.equal(continued, false);
  }
});

test('generated JWTs require the configured signing context and expiration', () => {
  const token = generateToken({ id: 'user-1', role: 'owner', shop_id: 'shop-1' });
  const claims = verifyToken(token);
  assert.equal(claims.iss, 'ajjem-api');
  assert.equal(claims.aud, 'ajjem-client');
  assert.equal(claims.id, 'user-1');
  assert.ok(claims.sid);
  assert.ok(claims.exp > Math.floor(Date.now() / 1000));
  assert.throws(() => verifyToken(jwt.sign({ id: 'user-1' }, 'invalid-secret')));
});

test('role authorization does not silently elevate the admin role', () => {
  const res = responseRecorder();
  let continued = false;
  requireRole('owner')({ user: { role: 'admin' } }, res, () => { continued = true; });
  assert.equal(res.statusCode, 403);
  assert.equal(continued, false);
});

test('active shop is derived only from the authenticated user', () => {
  assert.equal(getActiveShopId({
    user: { shop_id: 'authorized-shop' },
    headers: { 'x-shop-id': 'attacker-shop' },
    query: { shop_id: 'attacker-shop' },
  }), 'authorized-shop');
  assert.equal(getActiveShopId({
    headers: { 'x-shop-id': 'attacker-shop' },
    query: { shop_id: 'attacker-shop' },
  }), null);
});