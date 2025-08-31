import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import PropTypes from 'prop-types';
import * as api from '../api';

/**
 * GeofenceLog
 *
 * Props:
 *  - user: current user (AuthContext consumer may pass this down)
 *  - staffId: optional, filter logs to a specific staff member
 *  - live: boolean, if true subscribe to live zoneEvent:new events
 *  - onViewMap: function(event) called when user clicks "View on Map"
 *
 * Behavior:
 *  - Fetches recent zone events on mount via api.getZoneEvents({ staffId, limit })
 *  - If live === true, subscribes to realtime events via api.subscribeZoneEvents or a fallback WebSocket
 *  - Supports search/filter by staffName/geofenceName, eventType filter, date-range filter, and sorting by timestamp
 *  - Highlights newly received events briefly
 *
 * Styling:
 *  - TailwindCSS classes used to match dark theme
 */

const HIGHLIGHT_MS = 4000;

function EventRow({ event, highlight, onViewMap }) {
  const { timestamp, staffName, geofenceName, eventType, source, location } = event;
  const timeStr = new Date(timestamp).toLocaleString();

  const eventBadge =
    (eventType || '').toLowerCase() === 'enter'
      ? <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-green-600 text-white">enter</span>
      : <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-red-600 text-white">exit</span>;

  const sourceBadge = (() => {
    const s = (source || '').toLowerCase();
    const base = 'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ';
    if (s === 'gps') return <span className={base + 'bg-slate-700 text-[#e2e8f0]'}>gps</span>;
    if (s === 'wifi') return <span className={base + 'bg-slate-600 text-[#e2e8f0]'}>wifi</span>;
    if (s === 'sensor-fusion') return <span className={base + 'bg-slate-600 text-[#e2e8f0]'}>sensor-fusion</span>;
    if (s === 'mappls') return <span className={base + 'bg-[#1976d2] text-white'}>mappls</span>;
    return <span className={base + 'bg-gray-600 text-white'}>{source || 'unknown'}</span>;
  })();

  return (
    <tr
      className={`align-top hover:bg-gray-800 focus-within:bg-gray-800 ${highlight ? 'ring-2 ring-[#1976d2] bg-[#0b1220]' : ''}`}
      tabIndex={0}
    >
      <td className="px-4 py-3 text-sm text-gray-300">{timeStr}</td>
      <td className="px-4 py-3 text-sm text-[#e2e8f0]">{staffName || 'Unknown'}</td>
      <td className="px-4 py-3 text-sm text-gray-300">{geofenceName || '—'}</td>
      <td className="px-4 py-3 text-sm">{eventBadge}</td>
      <td className="px-4 py-3 text-sm">{sourceBadge}</td>
      <td className="px-4 py-3 text-sm text-gray-300">
        {location && location.lat != null && location.lng != null
          ? `${Number(location.lat).toFixed(5)}, ${Number(location.lng).toFixed(5)}`
          : '—'}
      </td>
      <td className="px-4 py-3 text-sm">
        <button
          onClick={() => onViewMap && onViewMap(event)}
          className="text-sm px-3 py-1 rounded-md bg-[#1976d2] text-white hover:bg-[#155fa8] focus:outline-none focus:ring-2 focus:ring-offset-1"
          aria-label={`View event ${event.id} on map`}
        >
          View on Map
        </button>
      </td>
    </tr>
  );
}

EventRow.propTypes = {
  event: PropTypes.object.isRequired,
  highlight: PropTypes.bool,
  onViewMap: PropTypes.func
};

export default function GeofenceLog({ user, staffId = null, live = true, onViewMap = null }) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // UI state
  const [query, setQuery] = useState('');
  const [eventTypeFilter, setEventTypeFilter] = useState('all'); // 'all'|'enter'|'exit'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortDesc, setSortDesc] = useState(true);

  // highlight newly added events
  const [highlightIds, setHighlightIds] = useState(new Set());
  const highlightTimeoutsRef = useRef(new Map());

  // ref to avoid stale closures
  const eventsRef = useRef(events);
  useEffect(() => { eventsRef.current = events; }, [events]);

  // Fetch events on mount (and when staffId changes)
  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError(null);

    async function load() {
      try {
        // api.getZoneEvents expected to accept an options object; if not, adjust accordingly
        const opts = {};
        if (staffId) opts.staffId = staffId;
        // limit param optional; fetch a reasonable number by default
        opts.limit = 200;
        const res = await (api.getZoneEvents ? api.getZoneEvents(opts) : api.request ? api.request('GET', '/zone-events', { params: opts }) : Promise.resolve([]));
        // res should be an array or an object with .events
        const list = Array.isArray(res) ? res : (res && Array.isArray(res.events) ? res.events : []);
        if (!mounted) return;
        setEvents(list);
      } catch (err) {
        console.error('Failed to load zone events', err);
        if (!mounted) return;
        setError(err.message || 'Failed to load events');
      } finally {
        if (mounted) setLoading(false);
      }
    }

    load();

    return () => { mounted = false; };
  }, [staffId]);

  // Live subscription via api.subscribeZoneEvents or fallback WebSocket
  useEffect(() => {
    if (!live) return undefined;
    let unsub = null;
    let ws = null;
    let mounted = true;

    // Helper to process incoming event
    const handleIncoming = (incoming) => {
      if (!incoming || !incoming.id) return;
      setEvents((prev) => {
        const exists = prev.some((e) => e.id === incoming.id);
        if (exists) {
          // update existing
          return prev.map((e) => (e.id === incoming.id ? { ...e, ...incoming } : e));
        }
        // prepend new
        return [incoming, ...prev];
      });
      // highlight
      setHighlightIds((prevSet) => {
        const next = new Set(prevSet);
        next.add(incoming.id);
        return next;
      });
      // schedule remove
      if (highlightTimeoutsRef.current.has(incoming.id)) {
        clearTimeout(highlightTimeoutsRef.current.get(incoming.id));
      }
      const t = setTimeout(() => {
        setHighlightIds((prevSet) => {
          const next = new Set(prevSet);
          next.delete(incoming.id);
          return next;
        });
        highlightTimeoutsRef.current.delete(incoming.id);
      }, HIGHLIGHT_MS);
      highlightTimeoutsRef.current.set(incoming.id, t);
    };

    // Prefer api.subscribeZoneEvents if available
    if (typeof api.subscribeZoneEvents === 'function') {
      try {
        unsub = api.subscribeZoneEvents((payload) => {
          // expected payload may have event type; accept both raw and wrapper
          const data = payload?.data || payload?.payload || payload;
          if (!mounted) return;
          handleIncoming(data);
        });
      } catch (err) {
        console.warn('api.subscribeZoneEvents failed, falling back to WebSocket', err);
        unsub = null;
      }
    }

    // Fallback WebSocket if subscribe not provided or failed
    if (!unsub) {
      try {
        const loc = window.location;
        const protocol = loc.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${loc.host}/ws`;
        ws = new WebSocket(wsUrl);

        ws.onopen = () => {
          // optionally authenticate
          if (api.getToken) {
            const token = api.getToken();
            if (token) {
              try { ws.send(JSON.stringify({ type: 'auth', token })); } catch (_) {}
            }
          }
        };

        ws.onmessage = (ev) => {
          try {
            const payload = JSON.parse(ev.data);
            const eventType = payload.event || payload.type || payload.t;
            const data = payload.data || payload.payload || payload;
            if (!eventType) return;
            // only handle zoneEvent:new or zoneEvent:*
            if (eventType === 'zoneEvent:new' || eventType === 'zoneEvent') {
              if (!mounted) return;
              handleIncoming(data);
            }
          } catch (err) {
            // ignore
          }
        };

        ws.onerror = (err) => {
          console.error('GeofenceLog websocket error', err);
        };

        ws.onclose = () => {
          // no-op; don't auto reconnect in this simple implementation
        };
      } catch (err) {
        console.error('Failed to open fallback WebSocket for geofence log', err);
      }
    }

    // Cleanup
    return () => {
      mounted = false;
      if (typeof unsub === 'function') {
        try { unsub(); } catch (_) {}
      }
      if (ws) {
        try { ws.close(); } catch (_) {}
      }
      // clear highlight timers
      highlightTimeoutsRef.current.forEach((t) => clearTimeout(t));
      highlightTimeoutsRef.current.clear();
    };
  }, [live]);

  // Filtering + sorting
  const filteredEvents = useMemo(() => {
    const q = (query || '').trim().toLowerCase();
    let list = events.slice();

    if (staffId) {
      list = list.filter((e) => String(e.staffId) === String(staffId));
    }

    if (eventTypeFilter && eventTypeFilter !== 'all') {
      list = list.filter((e) => (e.eventType || '').toLowerCase() === eventTypeFilter.toLowerCase());
    }

    if (startDate) {
      const startTs = new Date(startDate).setHours(0,0,0,0);
      list = list.filter((e) => new Date(e.timestamp).getTime() >= startTs);
    }
    if (endDate) {
      const endTs = new Date(endDate).setHours(23,59,59,999);
      list = list.filter((e) => new Date(e.timestamp).getTime() <= endTs);
    }

    if (q) {
      list = list.filter((e) => {
        const staffName = (e.staffName || '').toLowerCase();
        const gf = (e.geofenceName || '').toLowerCase();
        return staffName.includes(q) || gf.includes(q);
      });
    }

    list.sort((a, b) => {
      const ta = new Date(a.timestamp).getTime();
      const tb = new Date(b.timestamp).getTime();
      return sortDesc ? tb - ta : ta - tb;
    });
    return list;
  }, [events, query, eventTypeFilter, startDate, endDate, sortDesc, staffId]);

  const clearFilters = useCallback(() => {
    setQuery('');
    setEventTypeFilter('all');
    setStartDate('');
    setEndDate('');
  }, []);

  const handleViewMapInternal = useCallback((event) => {
    if (typeof onViewMap === 'function') {
      onViewMap(event);
    } else {
      // fallback: open map route
      if (event.location && event.location.lat != null && event.location.lng != null) {
        const url = `/map?lat=${encodeURIComponent(event.location.lat)}&lng=${encodeURIComponent(event.location.lng)}&geofenceId=${encodeURIComponent(event.geofenceId || '')}`;
        try { window.open(url, '_blank'); } catch (_) { window.location.href = url; }
      }
    }
  }, [onViewMap]);

  return (
    <section className="w-full bg-[#111827] text-[#e2e8f0] rounded-lg shadow-md p-4">
      <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-4">
        <div>
          <h3 className="text-lg font-semibold">Geofence Activity Log</h3>
          <p className="text-sm text-gray-400">Recent enter/exit events for geofences and zones</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2">
            <input
              type="search"
              placeholder="Search staff or geofence"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="px-3 py-2 rounded-md bg-[#0f172a] border border-gray-700 text-sm text-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#1976d2]"
              aria-label="Search staff or geofence"
            />
            <select
              value={eventTypeFilter}
              onChange={(e) => setEventTypeFilter(e.target.value)}
              className="px-2 py-2 rounded-md bg-[#0f172a] border border-gray-700 text-sm text-[#e2e8f0] focus:outline-none"
              aria-label="Filter by event type"
            >
              <option value="all">All events</option>
              <option value="enter">Enter</option>
              <option value="exit">Exit</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs text-gray-400">From</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-2 py-2 rounded-md bg-[#0f172a] border border-gray-700 text-sm text-[#e2e8f0] focus:outline-none"
              aria-label="Start date"
            />
            <label className="text-xs text-gray-400">To</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-2 py-2 rounded-md bg-[#0f172a] border border-gray-700 text-sm text-[#e2e8f0] focus:outline-none"
              aria-label="End date"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setSortDesc((s) => !s)}
              className="px-3 py-2 rounded-md bg-[#1976d2] text-white hover:bg-[#155fa8] focus:outline-none"
              aria-pressed={sortDesc}
              aria-label="Toggle sort order"
            >
              {sortDesc ? 'Newest first' : 'Oldest first'}
            </button>

            <button
              onClick={clearFilters}
              className="px-3 py-2 rounded-md bg-gray-700 text-[#e2e8f0] hover:bg-gray-600 focus:outline-none"
              aria-label="Clear filters"
            >
              Clear
            </button>
          </div>
        </div>
      </header>

      <div className="overflow-x-auto rounded-md border border-gray-800">
        <table className="min-w-full table-auto" role="table" aria-label="Geofence activity table">
          <thead className="bg-[#0f172a] sticky top-0">
            <tr>
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-400">Time</th>
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-400">Staff</th>
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-400">Geofence</th>
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-400">Event</th>
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-400">Source</th>
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-400">Location</th>
              <th className="px-4 py-2 text-left text-xs font-medium text-gray-400">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800 max-h-96 overflow-y-auto">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-sm text-gray-400">Loading events...</td>
              </tr>
            ) : error ? (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-sm text-red-400">Error: {error}</td>
              </tr>
            ) : filteredEvents.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-sm text-gray-400">No events found</td>
              </tr>
            ) : (
              filteredEvents.map((ev) => (
                <EventRow
                  key={ev.id}
                  event={ev}
                  highlight={highlightIdsHas(ev.id, highlightIdsRef())}
                  onViewMap={handleViewMapInternal}
                />
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );

  // helpers below are defined after return to keep render logic concise
  function highlightIdsRef() {
    // expose the current highlightIds Set for EventRow mapping; this avoids recreating Set in render loop
    return highlightIds;
  }

  function highlightIdsHas(id, set) {
    return set && set.has && set.has(id);
  }

  function handleViewMapInternal(event) {
    // wrapper so EventRow can call directly; defined here to capture onViewMap prop
    if (typeof onViewMap === 'function') {
      onViewMap(event);
    } else {
      if (event.location && event.location.lat != null && event.location.lng != null) {
        const url = `/map?lat=${encodeURIComponent(event.location.lat)}&lng=${encodeURIComponent(event.location.lng)}&geofenceId=${encodeURIComponent(event.geofenceId || '')}`;
        try { window.open(url, '_blank'); } catch (_) { window.location.href = url; }
      }
    }
  }
}

GeofenceLog.propTypes = {
  user: PropTypes.object,
  staffId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  live: PropTypes.bool,
  onViewMap: PropTypes.func
};