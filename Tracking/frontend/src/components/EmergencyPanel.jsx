import React, { useState, useEffect, useRef, useCallback } from 'react';
import PropTypes from 'prop-types';
import { getToken } from '../api';

/**
 * EmergencyPanel
 *
 * Props:
 *  - user: current user object from AuthContext (used to determine role/permissions)
 *  - onAcknowledge(alert) optional callback
 *  - onResolve(alert) optional callback
 *
 * Notes:
 *  - Fetches active SOS alerts from /api/sos/active on mount.
 *  - Connects to WebSocket at /ws and listens for sos:new, sos:update, sos:resolve events.
 *  - Uses getToken() from frontend/api.js to attach bearer token for patch actions.
 *  - Optimistically updates UI on acknowledge/resolve and reverts on error.
 *  - TailwindCSS class names used for styling consistent with app dark theme.
 */

/* Small helper to build API base (mirrors logic in frontend/api.js fallback) */
function getApiBase() {
  const raw =
    // Vite
    (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_URL) ||
    // CRA
    (typeof process !== 'undefined' && process.env && process.env.REACT_APP_API_URL) ||
    // fallback to same origin + /api
    `${window.location.origin}/api`;
  return String(raw).replace(/\/+$/, '');
}

function timeAgo(iso) {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  const diffSec = Math.floor((Date.now() - then) / 1000);
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

function statusBadge(status) {
  const s = (status || '').toLowerCase();
  let classes = 'inline-block px-2 py-0.5 rounded-full text-xs font-medium ';
  let label = status || '';
  if (s === 'new') {
    classes += 'bg-red-600 text-white';
  } else if (s === 'acknowledged' || s === 'ack') {
    classes += 'bg-yellow-400 text-black';
    label = 'Acknowledged';
  } else if (s === 'resolved') {
    classes += 'bg-green-600 text-white';
  } else {
    classes += 'bg-gray-600 text-white';
  }
  return <span className={classes} aria-label={`status ${label}`}>{label}</span>;
}

/* Small subcomponent to render a single alert item */
function AlertItem({ alert, canAct, onAcknowledge, onResolve, onViewMap }) {
  const isResolved = (alert.status || '').toLowerCase() === 'resolved';
  return (
    <li className="flex gap-3 p-3 rounded-md hover:bg-gray-800" role="listitem">
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="text-sm font-semibold text-e2e8f0">{alert.staffName || 'Unknown'}</div>
            {alert.staffRole ? <div className="text-xs text-gray-400">{alert.staffRole}</div> : null}
          </div>
          <div className="flex items-center gap-2">
            <div className="text-xs text-gray-400">{timeAgo(alert.timestamp)}</div>
            {statusBadge(alert.status)}
          </div>
        </div>

        {alert.message ? (
          <div className="mt-1 text-sm text-gray-300 truncate">{alert.message}</div>
        ) : null}

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            disabled={!canAct || isResolved}
            onClick={() => onAcknowledge(alert)}
            aria-label={`Acknowledge alert from ${alert.staffName}`}
            className={`text-sm px-3 py-1 rounded-md focus:outline-none focus:ring-2 focus:ring-offset-1 ${
              !canAct || isResolved
                ? 'bg-gray-700 text-gray-400 cursor-not-allowed'
                : 'bg-yellow-500 text-black hover:bg-yellow-600'
            }`}
          >
            Acknowledge
          </button>

          <button
            disabled={!canAct || isResolved}
            onClick={() => onResolve(alert)}
            aria-label={`Resolve alert from ${alert.staffName}`}
            className={`text-sm px-3 py-1 rounded-md focus:outline-none focus:ring-2 focus:ring-offset-1 ${
              !canAct || isResolved
                ? 'bg-gray-700 text-gray-400 cursor-not-allowed'
                : 'bg-green-600 text-white hover:bg-green-700'
            }`}
          >
            Resolve
          </button>

          <button
            onClick={() => onViewMap(alert)}
            aria-label={`View ${alert.staffName} on map`}
            className="text-sm px-3 py-1 rounded-md bg-gray-700 text-gray-200 hover:bg-gray-600 focus:outline-none focus:ring-2 focus:ring-offset-1"
          >
            View on Map
          </button>
        </div>
      </div>
    </li>
  );
}

/* PropTypes for AlertItem */
AlertItem.propTypes = {
  alert: PropTypes.object.isRequired,
  canAct: PropTypes.bool,
  onAcknowledge: PropTypes.func.isRequired,
  onResolve: PropTypes.func.isRequired,
  onViewMap: PropTypes.func.isRequired
};

export default function EmergencyPanel({ user, onAcknowledge, onResolve }) {
  const [alerts, setAlerts] = useState([]);
  const wsRef = useRef(null);
  const mounted = useRef(true);
  const apiBase = useRef(getApiBase());

  // Determine permission: managers/admins may act
  const role = (user && (user.role || user.roles || user.userRole)) || '';
  const canAct = ['admin', 'manager'].includes(String(role).toLowerCase());

  useEffect(() => {
    mounted.current = true;

    async function fetchActive() {
      try {
        const token = getToken();
        const res = await fetch(`${apiBase.current}/sos/active`, {
          headers: {
            'Accept': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          credentials: 'same-origin'
        });
        if (!res.ok) {
          // silently ignore or log
          console.error('Failed to fetch active sos alerts', res.status);
          return;
        }
        const data = await res.json();
        if (!mounted.current) return;
        // Expecting array
        setAlerts(Array.isArray(data) ? data : (data.alerts || []));
      } catch (err) {
        console.error('Error fetching active sos alerts', err);
      }
    }

    fetchActive();

    return () => {
      mounted.current = false;
    };
  }, []);

  /* WebSocket: connect and listen for sos events */
  useEffect(() => {
    // Establish WS to same origin /ws
    try {
      const loc = window.location;
      const wsProto = loc.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${wsProto}//${loc.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        // optional subscribe or auth handshake if required
        const token = getToken();
        if (token) {
          try {
            ws.send(JSON.stringify({ type: 'auth', token }));
          } catch (_) {}
        }
      };

      ws.onmessage = (ev) => {
        try {
          const payload = JSON.parse(ev.data);
          // payload shape could be { event: 'sos:new', data: { ... } } or { type: 'sos:new', ... }
          const eventType = payload.event || payload.type || payload.t;
          const data = payload.data || payload.payload || payload;
          if (!eventType) return;

          if (eventType === 'sos:new') {
            // prepend new alert
            setAlerts((prev) => {
              // avoid duplicates (by id)
              const exists = prev.some((a) => a.id === data.id);
              if (exists) return prev;
              return [data, ...prev];
            });
          } else if (eventType === 'sos:update') {
            setAlerts((prev) => prev.map((a) => (a.id === data.id ? { ...a, ...data } : a)));
          } else if (eventType === 'sos:resolve' || eventType === 'sos:acknowledge' || eventType === 'sos:ack') {
            setAlerts((prev) => prev.map((a) => (a.id === data.id ? { ...a, ...data } : a)));
          }
        } catch (err) {
          // non-json message or parse error
          console.warn('Invalid websocket message', err);
        }
      };

      ws.onerror = (err) => {
        console.error('WebSocket error', err);
      };

      ws.onclose = () => {
        // attempt reconnect with delay?
        // For now, do nothing; a more robust implementation would attempt reconnect/backoff.
      };

      // cleanup
      return () => {
        try {
          ws.close();
        } catch (_) {}
        wsRef.current = null;
      };
    } catch (err) {
      console.error('Failed to initialize WebSocket for EmergencyPanel', err);
    }
  }, []);

  /* optimistic action helpers */
  const patchAction = useCallback(async (id, action) => {
    const token = getToken();
    const url = `${apiBase.current}/sos/${encodeURIComponent(id)}/${action}`;
    const prevAlerts = alerts;
    // optimistic update
    setAlerts((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              status: action === 'resolve' ? 'Resolved' : 'Acknowledged'
            }
          : a
      )
    );

    try {
      const res = await fetch(url, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      if (!res.ok) {
        const errBody = await (res.headers.get('content-type') || '').includes('application/json')
          ? res.json().catch(() => null)
          : null;
        throw new Error((errBody && (errBody.message || errBody.error)) || `Request failed with status ${res.status}`);
      }
      const updated = await res.json();
      // update the specific alert with returned payload if provided
      setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, ...(updated || {}) } : a)));
      return updated;
    } catch (err) {
      console.error(`Failed to ${action} sos ${id}`, err);
      // revert optimistic
      setAlerts(prevAlerts);
      throw err;
    }
  }, [alerts]);

  const handleAcknowledge = useCallback(async (alert) => {
    if (!canAct) return;
    try {
      const updated = await patchAction(alert.id, 'acknowledge');
      if (onAcknowledge) onAcknowledge(updated || alert);
    } catch (err) {
      // optional UI feedback: toast / alert
      // fallback: log
      console.error('Acknowledge failed', err);
    }
  }, [canAct, onAcknowledge, patchAction]);

  const handleResolve = useCallback(async (alert) => {
    if (!canAct) return;
    try {
      const updated = await patchAction(alert.id, 'resolve');
      if (onResolve) onResolve(updated || alert);
    } catch (err) {
      console.error('Resolve failed', err);
    }
  }, [canAct, onResolve, patchAction]);

  const handleViewMap = useCallback((alert) => {
    // prefer parent callback
    if (typeof onAcknowledge === 'function' && false) {
      // placeholder, if parent exposed a map action it would be used.
    }
    // fallback: open map in new tab with query params (implement your map route)
    const lat = alert.lat;
    const lng = alert.lng;
    if (lat != null && lng != null) {
      const mapUrl = `/map?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}&staffId=${encodeURIComponent(alert.staffId || '')}`;
      // navigate within app if SPA router is used; best-effort: open in new tab
      try {
        window.open(mapUrl, '_blank');
      } catch (_) {
        window.location.href = mapUrl;
      }
    } else {
      console.warn('No coordinates available for this alert');
    }
  }, [onAcknowledge, onResolve]);

  const activeCount = alerts.filter((a) => (a.status || '').toLowerCase() !== 'resolved').length;

  return (
    <section
      className="max-w-2xl w-full bg-[#111827] text-[#e2e8f0] rounded-lg shadow-md p-4"
      aria-labelledby="emergency-panel-title"
    >
      <header className="flex items-center justify-between mb-3">
        <h2 id="emergency-panel-title" className="text-lg font-semibold">
          Emergency Alerts
        </h2>
        <div className="flex items-center gap-3">
          <div className="text-sm text-gray-300">Active</div>
          <div className="inline-flex items-center justify-center min-w-[2rem] h-8 px-2 rounded-full bg-[#0f172a] text-white font-medium">
            {activeCount}
          </div>
        </div>
      </header>

      <div className="border border-gray-800 rounded-md overflow-hidden">
        <ul className="divide-y divide-gray-800 max-h-96 overflow-y-auto" role="list" aria-live="polite">
          {alerts.length === 0 ? (
            <li className="p-4 text-sm text-gray-400">No active alerts</li>
          ) : (
            alerts.map((a) => (
              <AlertItem
                key={a.id}
                alert={a}
                canAct={canAct}
                onAcknowledge={handleAcknowledge}
                onResolve={handleResolve}
                onViewMap={handleViewMap}
              />
            ))
          )}
        </ul>
      </div>
    </section>
  );
}

EmergencyPanel.propTypes = {
  user: PropTypes.object,
  onAcknowledge: PropTypes.func,
  onResolve: PropTypes.func
};