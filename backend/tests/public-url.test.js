import assert from 'node:assert/strict';
import test from 'node:test';
import { publicAppUrl, appLink } from '../utils/publicUrl.js';

const KEYS = ['PUBLIC_APP_URL', 'FRONTEND_URL', 'VERCEL_PROJECT_PRODUCTION_URL', 'VERCEL_URL', 'NODE_ENV', 'VERCEL', 'VERCEL_ENV'];
function withEnv(env, fn) {
  const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
  KEYS.forEach((k) => delete process.env[k]);
  Object.assign(process.env, env);
  try { return fn(); } finally {
    KEYS.forEach((k) => { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; });
  }
}
const req = (host, proto = 'https') => ({ get: (h) => ({ host, 'x-forwarded-proto': proto })[h.toLowerCase()], protocol: proto });

test('explicit PUBLIC_APP_URL wins and is normalised', () => {
  withEnv({ PUBLIC_APP_URL: 'ajjem.tn/', VERCEL_PROJECT_PRODUCTION_URL: 'ajjem.vercel.app', NODE_ENV: 'production' }, () => {
    assert.equal(publicAppUrl(), 'https://ajjem.tn');
    assert.equal(appLink(null, '/invite/abc'), 'https://ajjem.tn/invite/abc');
  });
});

test('on Vercel the production domain is used when nothing else is set', () => {
  withEnv({ VERCEL: '1', VERCEL_PROJECT_PRODUCTION_URL: 'ajjem.vercel.app' }, () => {
    assert.equal(appLink(req('ajjem-git-branch.vercel.app'), '/book/x'), 'https://ajjem.vercel.app/book/x');
  });
});

test('a leftover localhost FRONTEND_URL never leaks into production links', () => {
  withEnv({ NODE_ENV: 'production', FRONTEND_URL: 'http://localhost:5173', VERCEL_PROJECT_PRODUCTION_URL: 'ajjem.vercel.app' }, () => {
    assert.equal(publicAppUrl(), 'https://ajjem.vercel.app');
  });
  withEnv({ NODE_ENV: 'production', FRONTEND_URL: 'http://localhost:5173,https://app.ajjem.tn' }, () => {
    assert.equal(publicAppUrl(), 'https://app.ajjem.tn');
  });
  withEnv({ NODE_ENV: 'production', FRONTEND_URL: 'http://localhost:5173' }, () => {
    assert.equal(publicAppUrl(req('app.example.com')), 'https://app.example.com');
    assert.equal(publicAppUrl(req('localhost:3001')), '');
  });
});

test('development falls back to the local Vite server', () => {
  withEnv({}, () => {
    assert.equal(appLink(null, 'invite/t'), 'http://localhost:5173/invite/t');
  });
});
