/**
 * frontend/api.js
 *
 * Centralized API helper for FieldOps Manager frontend.
 * - Uses fetch
 * - Automatically attaches Authorization: Bearer <token> when present in localStorage (key: 'fo_token')
 * - Parses errors consistently and optionally handles 401 by clearing auth and redirecting to /login
 * - All requests accept an optional `signal` for aborting
 *
 * Usage:
 * import api, { login, getUsers } from './api';
 *
 * Notes:
 * - Base URL is resolved from Vite (import.meta.env.VITE_API_URL) or CRA (process.env.REACT_APP_API_URL),
 *   falling back to 'http://localhost:4000/api'.
 */

const RAW_API_BASE =
  // Vite
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_URL) ||
  // CRA / other env
  (typeof process !== 'undefined' && process.env && process.env.REACT_APP_API_URL) ||
  'http://localhost:4000/api';

// Ensure no trailing slash
const API_BASE_URL = RAW_API_BASE.replace(/\/+$/, '');

/**
 * Token storage key used by the App
 */
const TOKEN_KEY = 'fo_token';
const USER_KEY = 'fo_user';

/**
 * ApiError - thrown when a response is not OK
 */
export class ApiError extends Error {
  constructor(message, status = null, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

/**
 * Get stored token (from localStorage)
 * @returns {string|null}
 */
export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch (err) {
    console.warn('Failed to read token from localStorage', err);
    return null;
  }
}

/**
 * Clear stored auth (token + user)
 */
export function clearAuth() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch (err) {
    // ignore
  }
}

/**
 * Build a full URL from a base path and optional query params.
 * Ensures there is exactly one slash between base and path.
 * @param {string} path - e.g. '/auth/login' or 'auth/login'
 * @param {Object} [params] - query params map
 * @returns {string}
 */
function buildUrl(path = '', params = null) {
  const cleanedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${API_BASE_URL}${cleanedPath}`;
  if (!params) return url;

  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === null) return;
    // arrays: add multiple entries
    if (Array.isArray(v)) {
      v.forEach((val) => searchParams.append(k, String(val)));
    } else {
      searchParams.append(k, String(v));
    }
  });
  const qs = searchParams.toString();
  return qs ? `${url}?${qs}` : url;
}

/**
 * Low-level request helper
 * @param {string} method
 * @param {string} path
 * @param {Object} [options] - { body, params, headers, signal, handle401=true }
 */
async function request(method, path, options = {}) {
  const { body, params, headers = {}, signal, handle401 = true } = options;
  const url = buildUrl(path, params);

  const token = getToken();

  const reqHeaders = {
    Accept: 'application/json',
    ...(body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...headers
  };

  const init = {
    method,
    headers: reqHeaders,
    signal
  };

  if (body !== undefined) {
    // If body is FormData, don't JSON.stringify and let fetch set headers
    if (body instanceof FormData) {
      // remove Content-Type to let browser set the correct boundary
      delete reqHeaders['Content-Type'];
      init.body = body;
    } else {
      init.body = JSON.stringify(body);
    }
  }

  const res = await fetch(url, init);

  // Try to parse response body as JSON, but be tolerant
  let data = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      data = await res.json();
    } catch (err) {
      data = null;
    }
  } else {
    try {
      data = await res.text();
    } catch (err) {
      data = null;
    }
  }

  if (!res.ok) {
    // Optional 401 handling: clear auth and redirect to login
    if (res.status === 401 && handle401) {
      clearAuth();
      try {
        // best-effort redirect
        if (typeof window !== 'undefined') window.location.href = '/login';
      } catch (err) {
        // ignore
      }
    }

    const message =
      (data && typeof data === 'object' && (data.message || data.error || data.msg)) ||
      (typeof data === 'string' && data) ||
      res.statusText ||
      'Unknown error';

    throw new ApiError(message, res.status, data);
  }

  return data;
}

/* ---------------------------
   Auth functions
   --------------------------- */

/**
 * POST /auth/login
 * @param {string} email
 * @param {string} password
 * @param {Object} [opts] - { signal }
 * @returns {Promise<Object>} - server response with tokens/user
 */
export function login(email, password, opts = {}) {
  return request('POST', '/auth/login', { body: { email, password }, signal: opts.signal });
}

/**
 * POST /auth/register
 * @param {Object} userData
 * @param {Object} [opts]
 */
export function register(userData, opts = {}) {
  return request('POST', '/auth/register', { body: userData, signal: opts.signal });
}

/**
 * GET /auth/me
 */
export function getCurrentUser(opts = {}) {
  return request('GET', '/auth/me', { signal: opts.signal });
}

/* ---------------------------
   User functions
   --------------------------- */

/**
 * GET /users
 */
export function getUsers(opts = {}) {
  return request('GET', '/users', { signal: opts.signal });
}

/**
 * GET /users/:id
 */
export function getUser(id, opts = {}) {
  if (!id) throw new Error('getUser requires id');
  return request('GET', `/users/${id}`, { signal: opts.signal });
}

/**
 * PATCH /users/:id
 */
export function updateUser(id, data, opts = {}) {
  if (!id) throw new Error('updateUser requires id');
  return request('PATCH', `/users/${id}`, { body: data, signal: opts.signal });
}

/* ---------------------------
   Task functions
   --------------------------- */

/**
 * GET /tasks
 */
export function getTasks(opts = {}) {
  return request('GET', '/tasks', { signal: opts.signal });
}

/**
 * POST /tasks
 */
export function createTask(data, opts = {}) {
  return request('POST', '/tasks', { body: data, signal: opts.signal });
}

/**
 * PATCH /tasks/:id
 */
export function updateTask(id, data, opts = {}) {
  if (!id) throw new Error('updateTask requires id');
  return request('PATCH', `/tasks/${id}`, { body: data, signal: opts.signal });
}

/* ---------------------------
   Location functions
   --------------------------- */

/**
 * POST /locations
 * (Note: backend may expose /location or /locations; adjust if your backend differs)
 */
export function sendLocation(data, opts = {}) {
  return request('POST', '/locations', { body: data, signal: opts.signal });
}

/**
 * GET /locations/recent/:staffId
 */
export function getRecentLocations(staffId, limit = 10, opts = {}) {
  if (!staffId) throw new Error('getRecentLocations requires staffId');
  return request('GET', `/locations/recent/${encodeURIComponent(staffId)}`, {
    params: { limit },
    signal: opts.signal
  });
}

/* ---------------------------
   Geofence functions
   --------------------------- */

/**
 * GET /geofence
 */
export function listGeofences(opts = {}) {
  return request('GET', '/geofence', { signal: opts.signal });
}

/**
 * POST /geofence/check
 * Body: { lat, lng, geofenceId?, externalId? }
 */
export function checkGeofence(data, opts = {}) {
  return request('POST', '/geofence/check', { body: data, signal: opts.signal });
}

/* ---------------------------
   Nearby functions
   --------------------------- */

/**
 * GET /nearby/pois?lat=..&lng=..&radius=..&category=..
 * params is an object with keys lat,lng,radius,category,limit etc.
 */
export function searchPOIs(params = {}, opts = {}) {
  return request('GET', '/nearby/pois', { params, signal: opts.signal });
}

/**
 * GET /nearby/staff?lat=..&lng=..&radius=..
 */
export function searchStaff(params = {}, opts = {}) {
  return request('GET', '/nearby/staff', { params, signal: opts.signal });
}

/**
 * GET /nearby/assets?lat=..&lng=..&radius=..&type=..
 */
export function searchAssets(params = {}, opts = {}) {
  return request('GET', '/nearby/assets', { params, signal: opts.signal });
}

/* ---------------------------
   Default export: grouped API
   --------------------------- */

const api = {
  // auth
  login,
  register,
  getCurrentUser,
  // users
  getUsers,
  getUser,
  updateUser,
  // tasks
  getTasks,
  createTask,
  updateTask,
  // locations
  sendLocation,
  getRecentLocations,
  // geofence
  listGeofences,
  checkGeofence,
  // nearby
  searchPOIs,
  searchStaff,
  searchAssets,
  // utilities
  getToken,
  clearAuth,
  ApiError
};

export default api;