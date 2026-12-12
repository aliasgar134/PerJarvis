import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { decryptTokenBundle, encryptTokenBundle, signOAuthState, verifyOAuthState } from '../lib/google-integration.ts';

test('Google token bundle encrypts at rest and rejects tampering', () => {
  const previous = process.env.JARVIS_GOOGLE_TOKEN_KEY;
  process.env.JARVIS_GOOGLE_TOKEN_KEY = randomBytes(32).toString('base64');
  try {
    const bundle = { access_token: 'access-test', refresh_token: 'refresh-test', expires_at: Date.now() + 3600_000, scope: ['openid'] };
    const encrypted = encryptTokenBundle(bundle);
    assert.equal(encrypted.includes('refresh-test'), false);
    assert.deepEqual(decryptTokenBundle(encrypted), bundle);
    assert.throws(() => decryptTokenBundle(`${encrypted.slice(0, -2)}xx`));
  } finally {
    if (previous === undefined) delete process.env.JARVIS_GOOGLE_TOKEN_KEY; else process.env.JARVIS_GOOGLE_TOKEN_KEY = previous;
  }
});

test('OAuth state is signed, time-limited, and bound to the request state', () => {
  const previous = process.env.JARVIS_GOOGLE_STATE_SECRET;
  process.env.JARVIS_GOOGLE_STATE_SECRET = randomBytes(32).toString('base64url');
  try {
    const state = signOAuthState({ state: 'random-state', userId: 'user-123', createdAt: Date.now() });
    assert.deepEqual(verifyOAuthState(state, 'random-state'), { userId: 'user-123' });
    assert.equal(verifyOAuthState(state, 'different-state'), null);
    assert.equal(verifyOAuthState(`${state}tamper`, 'random-state'), null);
    const expired = signOAuthState({ state: 'old', userId: 'user-123', createdAt: Date.now() - 11 * 60_000 });
    assert.equal(verifyOAuthState(expired, 'old'), null);
  } finally {
    if (previous === undefined) delete process.env.JARVIS_GOOGLE_STATE_SECRET; else process.env.JARVIS_GOOGLE_STATE_SECRET = previous;
  }
});
