const BASE = import.meta.env?.VITE_API_URL ?? '';
const toFaDigits = (n) => String(n ?? '').replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);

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
    const errPayload = data?.error ?? data;
    const error = new Error(errPayload?.message ?? `خطای سرور (${toFaDigits(res.status)})؛ دوباره تلاش کنید`);
    error.status = res.status;
    error.code = errPayload?.code;
    error.reasonCode = errPayload?.reasonCode ?? errPayload?.details?.reasonCode;
    error.requestId = errPayload?.requestId ?? data?.requestId;
    error.details = errPayload?.details;
    throw error;
  }

  if (res.status !== 204 && data === null) {
    throw new Error('پاسخ معتبری از سرور دریافت نشد؛ تنظیمات ارتباط با سرور را بررسی کنید');
  }

  return data;
}

export const api = {
  get: (url) => request('GET', url),
  post: (url, body = {}) => request('POST', url, body),
  put: (url, body = {}) => request('PUT', url, body),
  patch: (url, body = {}) => request('PATCH', url, body),
  delete: (url, body) => request('DELETE', url, body),
};
