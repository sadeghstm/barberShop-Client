import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveInitialTheme, nextThemeMode } from './theme.js';

test('resolveInitialTheme respects saved light or dark preference and defaults to dark', () => {
  assert.equal(resolveInitialTheme('light', false), 'light');
  assert.equal(resolveInitialTheme('dark', true), 'dark');
  assert.equal(resolveInitialTheme(null, false), 'dark');
  assert.equal(resolveInitialTheme('invalid', true), 'light');
});

test('nextThemeMode switches cleanly between dark and light', () => {
  assert.equal(nextThemeMode('dark'), 'light');
  assert.equal(nextThemeMode('light'), 'dark');
});
