// One place for every call to the server.
export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function call(method, path, body) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new ApiError('Could not reach the server. Check your connection and try again.', 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new ApiError(data?.error || 'Something went wrong. Please try again.', res.status);
  return data;
}

export const api = {
  me: () => call('GET', '/me'),
  signup: (form) => call('POST', '/auth/signup', form),
  login: (form) => call('POST', '/auth/login', form),
  logout: () => call('POST', '/auth/logout'),
  saveProfile: (profile) => call('PUT', '/profile', { profile }),
  savePlan: (plan) => call('PUT', '/plan', { plan }),
  saveRealScore: (entry) => call('PUT', '/scores', entry),
  removeRealScore: (id) => call('DELETE', `/scores/${id}`),
  importReport: (sample) => call('POST', '/bureau', { sample, consent: true }),
  refreshReport: () => call('POST', '/bureau/refresh'),
  removeReport: () => call('DELETE', '/bureau'),
  deleteAccount: (password) => call('DELETE', '/account', { password }),
};
