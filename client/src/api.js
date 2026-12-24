export async function api(path, method = 'GET', body) {
  const res = await fetch('/api' + path, {
    method,
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'cloudharbor',
    },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));

  // Session expired: go back to the login page
  if (res.status === 401 && path !== '/login' && localStorage.getItem('loggedIn')) {
    localStorage.removeItem('loggedIn');
    location.href = '/';
  }
  if (!res.ok) throw new Error(data.error || 'Cannot reach the server. Is it running?');
  return data;
}

export const values = form => Object.fromEntries(new FormData(form));