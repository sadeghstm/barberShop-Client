import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveInitialTheme, nextThemeMode } from './theme.js';

test('resolveInitialTheme respects saved light or dark preference and prefers-color-scheme', () => {
  assert.equal(resolveInitialTheme('light', true), 'light');
  assert.equal(resolveInitialTheme('dark', false), 'dark');
  assert.equal(resolveInitialTheme(null, true), 'dark');
  assert.equal(resolveInitialTheme(null, false), 'light');
  assert.equal(resolveInitialTheme('invalid', true), 'dark');
});

test('nextThemeMode switches cleanly between dark and light', () => {
  assert.equal(nextThemeMode('dark'), 'light');
  assert.equal(nextThemeMode('light'), 'dark');
});
