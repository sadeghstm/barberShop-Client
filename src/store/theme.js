import { reactive } from 'vue';

const STORAGE_KEY = 'barbershop_theme_mode';

export function resolveInitialTheme(savedValue, prefersLight = false) {
  if (savedValue === 'light' || savedValue === 'dark') return savedValue;
  return prefersLight ? 'light' : 'dark';
}

export function nextThemeMode(current) {
  return current === 'dark' ? 'light' : 'dark';
}

export const themeState = reactive({
  mode: 'dark',
});

export function applyThemeToDom(mode) {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', mode);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', mode === 'light' ? '#f7f6f2' : '#111318');
  }
}

export function initTheme() {
  let saved = null;
  try {
    saved = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
  } catch {
    saved = null;
  }
  themeState.mode = resolveInitialTheme(saved, false);
  applyThemeToDom(themeState.mode);
  return themeState.mode;
}

export function toggleTheme() {
  themeState.mode = nextThemeMode(themeState.mode);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, themeState.mode);
    }
  } catch {
    // ignore storage errors
  }
  applyThemeToDom(themeState.mode);
  return themeState.mode;
}
