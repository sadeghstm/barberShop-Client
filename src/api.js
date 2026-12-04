const BASE = import.meta.env?.VITE_API_URL ?? '';

async function request(method, url, body) {
  const res = await fetch(BASE + url, {
    method,
    credentials: 'include',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    const error = new Error(data?.error?.message ?? `خطای سرور (${res.status})؛ دوباره تلاش کنید`);
    error.status = res.status;
    error.code = data?.error?.code;
    error.details = data?.error?.details;
    throw error;
  }

  if (res.status !== 204 && data === null) {
    throw new Error('پاسخ معتبر JSON از سرور دریافت نشد؛ تنظیمات /api/* روی Render را بررسی کنید');
  }

  return data;
}

export const api = {
  get: (url) => request('GET', url),
  post: (url, body = {}) => request('POST', url, body),
  put: (url, body = {}) => request('PUT', url, body),
  patch: (url, body = {}) => request('PATCH', url, body),
  delete: (url) => request('DELETE', url),
};
