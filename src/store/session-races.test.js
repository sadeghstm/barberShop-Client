import test from 'node:test';
import assert from 'node:assert/strict';
import { auth, logout, refreshUser } from './auth.js';
import { notificationStore, fetchNotifications, resetNotifications } from './notifications.js';
import { useAction } from '../composables/useAction.js';

const response = (data) => new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });

test('a late profile response cannot restore a logged-out user', async (t) => {
  auth.user = { id: 'old' };
  let release;
  t.mock.method(globalThis, 'fetch', (url) => url.endsWith('/logout')
    ? Promise.resolve(response({})) : new Promise((resolve) => { release = resolve; }));
  const pending = refreshUser();
  await logout();
  release(response({ user: { id: 'old' } }));
  await pending;
  assert.equal(auth.user, null);
});

test('a late notifications response from the old account is discarded', async (t) => {
  auth.user = { id: 'old' };
  let release;
  t.mock.method(globalThis, 'fetch', () => new Promise((resolve) => { release = resolve; }));
  const pending = fetchNotifications();
  resetNotifications();
  auth.user = { id: 'new' };
  release(response({ items: [{ id: 'private' }], unreadCount: 1 }));
  await pending;
  assert.deepEqual(notificationStore.items, []);
  assert.equal(notificationStore.unreadCount, 0);
  assert.equal(notificationStore.loading, false);
  auth.user = null;
});

test('useAction prevents duplicate concurrent submissions', async () => {
  const { run, busy } = useAction();
  let release;
  let calls = 0;
  const first = run(() => new Promise((resolve) => { calls += 1; release = resolve; }));
  const second = await run(() => { calls += 1; });
  assert.equal(second, undefined);
  assert.equal(calls, 1);
  assert.equal(busy.value, true);
  release('done');
  assert.equal(await first, 'done');
  assert.equal(busy.value, false);
});
