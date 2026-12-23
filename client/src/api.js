export async function api(path, method = 'GET', body) {
  const token = localStorage.getItem('token');
  const res = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) { localStorage.removeItem('token'); location.href = '/'; }
  if (!res.ok) throw new Error(data.error || 'Cannot reach the server. Is it running?');
  return data;
}
export const values = form => Object.fromEntries(new FormData(form));
