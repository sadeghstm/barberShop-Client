import { reactive, ref } from 'vue';

export const STORAGE_KEY = 'barbershop_theme';
const LEGACY_KEY = 'barbershop_theme_mode';

export function resolveInitialTheme(savedValue, prefersDark = false) {
  if (savedValue === 'light' || savedValue === 'dark') return savedValue;
  return prefersDark ? 'dark' : 'light';
}

export function nextThemeMode(current) {
  return current === 'dark' ? 'light' : 'dark';
}

export const theme = ref('light');

export const themeState = reactive({
  mode: 'light',
});

export function applyThemeToDom(mode) {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', mode);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', mode === 'dark' ? '#141210' : '#f4efe6');
  }
}

export function setTheme(mode) {
  const valid = mode === 'dark' ? 'dark' : 'light';
  theme.value = valid;
  themeState.mode = valid;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, valid);
      localStorage.setItem(LEGACY_KEY, valid);
    }
  } catch {
    // ignore storage errors
  }
  applyThemeToDom(valid);
  return valid;
}

export function initTheme() {
  let saved = null;
  let prefersDark = false;
  try {
    if (typeof localStorage !== 'undefined') {
      saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_KEY);
    }
    if (typeof window !== 'undefined' && window.matchMedia) {
      prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
  } catch {
    saved = null;
  }
  const initial = resolveInitialTheme(saved, prefersDark);
  theme.value = initial;
  themeState.mode = initial;
  applyThemeToDom(initial);
  return initial;
}

export function toggleTheme() {
  return setTheme(nextThemeMode(themeState.mode));
}
