/**
 * src/services/mappls.js
 *
 * Centralized Mappls service for the FieldOps Manager backend.
 * - Supports static token (MAPPLS_TOKEN) or OAuth client credentials (MAPPLS_CLIENT_ID/SECRET).
 * - Caches OAuth token in memory and refreshes when expired.
 * - Provides small focused functions for common Mappls interactions:
 *    reverseGeocode, placeSearch, getRoute, geofenceCheck, createGeofence,
 *    mgisLayerSearch, getNearbyPOIs
 *
 * Notes:
 * - Mappls endpoint paths can vary by product/region. The default paths used here
 *   are illustrative; update path strings or supply MAPPLS_BASE_URL and
 *   MAPPLS_OAUTH_TOKEN_URL env vars to match the actual Mappls API endpoints.
 *
 * Dependencies: node-fetch (v3)
 */

import fetch from 'node-fetch';

const {
  MAPPLS_BASE_URL = 'https://apis.mappls.com', // override if your account uses different base
  MAPPLS_TOKEN,
  MAPPLS_CLIENT_ID,
  MAPPLS_CLIENT_SECRET,
  MAPPLS_OAUTH_TOKEN_URL, // optional override for token endpoint
  MAPPLS_LOG_TOKEN_EVENTS = 'false'
} = process.env;

const LOG_TOKEN_EVENTS = MAPPLS_LOG_TOKEN_EVENTS === 'true';

/**
 * Error class for Mappls API errors
 */
export class MapplsError extends Error {
  /**
   * @param {number} status - HTTP status code
   * @param {string} message - human-readable message
   * @param {any} [data] - optional response body
   */
  constructor(status, message, data = null) {
    super(message);
    this.name = 'MapplsError';
    this.status = status;
    this.data = data;
  }
}

/**
 * Validate presence of credentials on import.
 * If none are available, throw a descriptive error so developer knows to set env vars.
 */
if (!MAPPLS_TOKEN && !(MAPPLS_CLIENT_ID && MAPPLS_CLIENT_SECRET)) {
  throw new Error(
    'Mappls credentials missing. Set MAPPLS_TOKEN or MAPPLS_CLIENT_ID and MAPPLS_CLIENT_SECRET in environment.'
  );
}

/**
 * In-memory cache for OAuth token (if client credentials are used)
 * { token: string, expiresAt: number }
 */
let oauthCache = {
  token: null,
  expiresAt: 0
};

/**
 * Fetch OAuth token using client credentials (if configured).
 * Caches token until expiry and refreshes automatically.
 *
 * NOTE: Mappls OAuth endpoint path may differ. If MAPPLS_OAUTH_TOKEN_URL is set,
 * it will be used. Otherwise this function attempts a common /oauth/token path.
 *
 * @returns {Promise<string>} Bearer token
 */
async function fetchOAuthToken() {
  // If static token present, just return it (no OAuth)
  if (MAPPLS_TOKEN) return MAPPLS_TOKEN;

  // If cached token still valid, return it
  const now = Date.now();
  if (oauthCache.token && oauthCache.expiresAt && oauthCache.expiresAt > now + 5000) {
    return oauthCache.token;
  }

  // Build token URL
  const tokenUrl =
    MAPPLS_OAUTH_TOKEN_URL ||
    // common fallback; adjust to the real Mappls token route if needed
    `${MAPPLS_BASE_URL.replace(/\/$/, '')}/oauth/token`;

  // Prepare body for client_credentials grant
  const body = new URLSearchParams();
  body.append('grant_type', 'client_credentials');
  body.append('client_id', MAPPLS_CLIENT_ID);
  body.append('client_secret', MAPPLS_CLIENT_SECRET);

  if (LOG_TOKEN_EVENTS) {
    // Do not print secrets
    // eslint-disable-next-line no-console
    console.info('[mappls] fetching OAuth token from', tokenUrl);
  }

  const res = await fetch(tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: body.toString()
  });

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    const msg =
      (data && (data.error_description || data.error || data.message)) ||
      `Failed to fetch Mappls OAuth token (status ${res.status})`;
    throw new MapplsError(res.status, msg, data);
  }

  // Expected response: { access_token: '...', expires_in: 3600, token_type: 'Bearer' }
  const token = data.access_token || data.token;
  const expiresIn = Number(data.expires_in || data.expires || 3600);

  if (!token) {
    throw new MapplsError(
      500,
      'Mappls OAuth response did not include an access_token',
      data
    );
  }

  // Cache with a safety margin (e.g., 60 seconds)
  const expiresAt = Date.now() + Math.max(0, expiresIn * 1000 - 60 * 1000);
  oauthCache = { token, expiresAt };

  if (LOG_TOKEN_EVENTS) {
    // eslint-disable-next-line no-console
    console.info('[mappls] obtained OAuth token, expires in', expiresIn, 'seconds');
  }

  return token;
}

/**
 * Get a valid token (either MAPPLS_TOKEN or fetched OAuth token)
 * @returns {Promise<string>}
 */
async function getToken() {
  if (MAPPLS_TOKEN) return MAPPLS_TOKEN;
  return fetchOAuthToken();
}

/**
 * Build a url with query parameters.
 * @param {string} path
 * @param {Record<string, any>} [params]
 * @returns {string}
 */
function buildUrl(path, params = {}) {
  const base = MAPPLS_BASE_URL.replace(/\/$/, '');
  const url = new URL(path.startsWith('/') ? `${base}${path}` : `${base}/${path}`);
  Object.keys(params || {}).forEach((k) => {
    const v = params[k];
    if (v === undefined || v === null) return;
    if (Array.isArray(v)) {
      v.forEach((iv) => url.searchParams.append(k, String(iv)));
    } else {
      url.searchParams.set(k, String(v));
    }
  });
  return url.toString();
}

/**
 * Generic request helper that attaches Authorization header and handles JSON responses/errors.
 *
 * @param {string} path - API path (absolute or relative to MAPPLS_BASE_URL)
 * @param {Object} [options]
 * @param {'GET'|'POST'|'PUT'|'DELETE'|'PATCH'} [options.method='GET']
 * @param {Object} [options.params] - query params
 * @param {Object} [options.body] - JSON body
 * @param {Object} [options.headers] - additional headers
 * @returns {Promise<any>} parsed JSON
 */
async function request(path, options = {}) {
  const { method = 'GET', params, body, headers = {} } = options;
  const url = buildUrl(path, params);

  const token = await getToken();

  const reqHeaders = {
    Accept: 'application/json',
    Authorization: `Bearer ${token}`,
    ...headers
  };

  let fetchOptions = { method, headers: reqHeaders };

  if (body !== undefined && body !== null && method !== 'GET') {
    reqHeaders['Content-Type'] = 'application/json';
    fetchOptions.body = JSON.stringify(body);
  }

  const res = await fetch(url, fetchOptions);
  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');

  let payload = null;
  if (isJson) {
    payload = await res.json().catch(() => null);
  } else {
    payload = await res.text().catch(() => null);
  }

  if (!res.ok) {
    const message =
      (payload && (payload.error_description || payload.error || payload.message)) ||
      `Mappls API request failed (${res.status}) for ${url}`;
    throw new MapplsError(res.status, message, payload);
  }

  return payload;
}

/**
 * Reverse geocode a coordinate pair to an address.
 *
 * @param {Object} opts
 * @param {number|string} opts.lat
 * @param {number|string} opts.lng
 * @returns {Promise<Object>} address information
 */
export async function reverseGeocode({ lat, lng }) {
  if (lat === undefined || lng === undefined) {
    throw new MapplsError(400, 'reverseGeocode requires { lat, lng }');
  }

  // Typical Mappls reverse geocode path — adjust if your account uses different route
  // Example: /geocode/reverse?lat=...&lng=...
  const path = '/geocode/reverse';
  const params = { lat, lon: lng }; // many Map APIs use lon param name; adjust if needed

  return request(path, { method: 'GET', params });
}

/**
 * Place / text search using a query string and optional proximity
 *
 * @param {Object} opts
 * @param {string} opts.q - query text
 * @param {number} [opts.lat]
 * @param {number} [opts.lng]
 * @param {number} [opts.limit]
 * @returns {Promise<Object>} search results
 */
export async function placeSearch({ q, lat, lng, limit = 10 }) {
  if (!q) throw new MapplsError(400, 'placeSearch requires { q }');

  const path = '/search/places';
  const params = { query: q, limit };
  if (lat !== undefined && lng !== undefined) {
    params.lat = lat;
    params.lng = lng;
  }

  return request(path, { method: 'GET', params });
}

/**
 * Get route between origin and destination.
 *
 * @param {Object} opts
 * @param {{lat:number, lng:number}|string} opts.origin - {lat,lng} or "lat,lng"
 * @param {{lat:number, lng:number}|string} opts.destination
 * @param {string} [opts.profile='driving'] - profile: driving | walking | cycling
 * @returns {Promise<Object>} route data
 */
export async function getRoute({ origin, destination, profile = 'driving' }) {
  if (!origin || !destination) {
    throw new MapplsError(400, 'getRoute requires { origin, destination }');
  }

  // Convert coordinates to expected format if objects given
  const toCoord = (c) =>
    typeof c === 'string' ? c : `${c.lng ?? c.lon ?? c[1]},${c.lat ?? c[0]}`;

  const coordOrigin = toCoord(origin);
  const coordDestination = toCoord(destination);

  // Example routing path: /route/v1/driving/{origin};{destination}
  const path = `/route/v1/${encodeURIComponent(profile)}/${encodeURIComponent(
    coordOrigin
  )};${encodeURIComponent(coordDestination)}`;

  return request(path, { method: 'GET' });
}

/**
 * Check whether a point is inside a Mappls geofence.
 *
 * @param {Object} opts
 * @param {string} opts.staffId - optional staff identifier for correlation
 * @param {number} opts.lat
 * @param {number} opts.lng
 * @param {string} opts.geofenceExternalId - geofence id in Mappls
 * @returns {Promise<Object>} geofence check response
 */
export async function geofenceCheck({ staffId, lat, lng, geofenceExternalId }) {
  if (!geofenceExternalId) throw new MapplsError(400, 'geofenceCheck requires geofenceExternalId');
  if (lat === undefined || lng === undefined) throw new MapplsError(400, 'geofenceCheck requires lat and lng');

  const path = `/geofence/check/${encodeURIComponent(geofenceExternalId)}`;
  const params = { lat, lon: lng };

  // Optional correlation
  if (staffId) params.staffId = staffId;

  return request(path, { method: 'GET', params });
}

/**
 * Create a geofence in Mappls (polygon). Vertices should be an array of {lat,lng} or [lng,lat]
 *
 * @param {Object} opts
 * @param {string} opts.name
 * @param {Array<Object|Array>} opts.vertices
 * @returns {Promise<Object>} created geofence info
 */
export async function createGeofence({ name, vertices }) {
  if (!name) throw new MapplsError(400, 'createGeofence requires a name');
  if (!Array.isArray(vertices) || vertices.length < 3) {
    throw new MapplsError(400, 'createGeofence requires vertices array with at least 3 points');
  }

  const path = '/geofence/create';
  // Normalize vertices to expected Mappls format: [{lat:.., lon:..}, ...]
  const normalized = vertices.map((v) => {
    if (Array.isArray(v)) {
      // [lng, lat] or [lat, lng] — assume [lng, lat] if first value > 180? Best-effort.
      const a = Number(v[0]);
      const b = Number(v[1]);
      // heuristic: if a > 90 treat as lng, else treat as lat (not perfect)
      if (Math.abs(a) > 90) return { lon: a, lat: b };
      return { lat: a, lon: b };
    } else {
      return { lat: Number(v.lat), lon: Number(v.lng ?? v.lon) };
    }
  });

  const body = { name, polygon: normalized };

  return request(path, { method: 'POST', body });
}

/**
 * Query an mGIS layer by bounding box.
 *
 * @param {Object} opts
 * @param {string|number} opts.layerId
 * @param {{minLat:number,minLng:number,maxLat:number,maxLng:number}|string} opts.bbox - object or bbox string "minLng,minLat,maxLng,maxLat"
 * @returns {Promise<Object>} layer query results
 */
export async function mgisLayerSearch({ layerId, bbox }) {
  if (!layerId) throw new MapplsError(400, 'mgisLayerSearch requires layerId');
  if (!bbox) throw new MapplsError(400, 'mgisLayerSearch requires bbox');

  const path = `/mgis/layers/${encodeURIComponent(layerId)}/query`;
  let params = {};

  if (typeof bbox === 'string') {
    params.bbox = bbox;
  } else {
    // convert object to "minLng,minLat,maxLng,maxLat"
    params.bbox = `${bbox.minLng},${bbox.minLat},${bbox.maxLng},${bbox.maxLat}`;
  }

  return request(path, { method: 'GET', params });
}

/**
 * Optional helper: get nearby points of interest (POIs) around a coordinate.
 *
 * @param {Object} opts
 * @param {number} opts.lat
 * @param {number} opts.lng
 * @param {string} [opts.category]
 * @param {number} [opts.radius] - in meters
 * @param {number} [opts.limit]
 * @returns {Promise<Object>} nearby POIs
 */
export async function getNearbyPOIs({ lat, lng, category, radius = 500, limit = 20 }) {
  if (lat === undefined || lng === undefined) throw new MapplsError(400, 'getNearbyPOIs requires lat and lng');

  const path = '/search/nearby';
  const params = { lat, lng, radius, limit };
  if (category) params.category = category;

  return request(path, { method: 'GET', params });
}

/**
 * Reset OAuth cache (useful for tests or manual refresh)
 */
export function resetTokenCache() {
  oauthCache = { token: null, expiresAt: 0 };
}

/**
 * Exports
 */
export default {
  reverseGeocode,
  placeSearch,
  getRoute,
  geofenceCheck,
  createGeofence,
  mgisLayerSearch,
  getNearbyPOIs,
  resetTokenCache
};