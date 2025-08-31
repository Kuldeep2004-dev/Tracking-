/**
 * src/App.jsx
 *
 * Root React component: sets up routing, global auth context, and a minimal layout.
 *
 * - Provides AuthContext with { user, token, isAuthenticated, login, logout }
 * - Reads initial auth from localStorage
 * - Validates token on mount by calling GET /api/auth/me (best-effort)
 * - Exposes ProtectedRoute to guard private pages
 * - Defines top-level routes: /login (public), /, /analytics, /team, /settings (protected)
 *
 * Keep this file lean — page implementations and API utilities should live in their own files.
 */

import React, { createContext, useState, useEffect, useCallback } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link, useLocation } from 'react-router-dom';

import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import AnalyticsPage from './pages/AnalyticsPage';
import TeamPage from './pages/TeamPage';
import SettingsPage from './pages/SettingsPage';

/** AuthContext provides auth state and helpers to the app */
export const AuthContext = createContext({
  user: null,
  token: null,
  isAuthenticated: false,
  login: async () => {},
  logout: () => {}
});

/**
 * Minimal MainLayout used to wrap protected pages.
 * In a real app this would be replaced with a fuller layout (sidebar, navbar, notifications, etc.)
 */
function MainLayout({ children, user, onLogout }) {
  return (
    <div style={{ display: 'flex', minHeight: '100vh', flexDirection: 'column' }}>
      <header style={{ padding: '0.5rem 1rem', background: '#0b5cff', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ fontWeight: 700 }}>FieldOps Manager</div>
        <nav style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <Link to="/" style={{ color: '#fff' }}>Dashboard</Link>
          <Link to="/analytics" style={{ color: '#fff' }}>Analytics</Link>
          <Link to="/team" style={{ color: '#fff' }}>Team</Link>
          <Link to="/settings" style={{ color: '#fff' }}>Settings</Link>
          {user ? <span style={{ marginLeft: '1rem' }}>{user.name || user.email}</span> : null}
          <button onClick={onLogout} style={{ marginLeft: '0.5rem' }}>Logout</button>
        </nav>
      </header>
      <main style={{ padding: '1rem', flex: 1 }}>{children}</main>
      <footer style={{ padding: '0.5rem 1rem', textAlign: 'center', fontSize: '0.85rem', color: '#666' }}>
        &copy; {new Date().getFullYear()} FieldOps Manager
      </footer>
    </div>
  );
}

/**
 * ProtectedRoute component:
 * - If not authenticated, redirect to /login and preserve attempted URL.
 * - Otherwise render the element inside MainLayout.
 */
function ProtectedRoute({ element: Element, ...props }) {
  const { token, user } = React.useContext(AuthContext);
  const location = useLocation();

  if (!token) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Render wrapped element inside layout so all protected pages share UI
  return (
    <MainLayout user={user} onLogout={props.onLogout}>
      <Element />
    </MainLayout>
  );
}

/**
 * Helper: read auth from localStorage
 */
function readAuthFromStorage() {
  try {
    const token = localStorage.getItem('fo_token');
    const raw = localStorage.getItem('fo_user');
    const user = raw ? JSON.parse(raw) : null;
    return { token, user };
  } catch (err) {
    console.warn('Failed to read auth from localStorage', err);
    return { token: null, user: null };
  }
}

/**
 * App component: provides AuthContext and routes.
 */
export default function App() {
  const initial = readAuthFromStorage();
  const [token, setToken] = useState(initial.token);
  const [user, setUser] = useState(initial.user);
  const [loading, setLoading] = useState(Boolean(initial.token)); // if we have a token, validate it

  const isAuthenticated = Boolean(token);

  /**
   * login: save token and optional user to state + localStorage
   * - callers (e.g., LoginPage) should call login(token, user)
   */
  const login = useCallback(async (newToken, newUser = null) => {
    if (!newToken) throw new Error('login requires a token');
    setToken(newToken);
    if (newUser) setUser(newUser);
    try {
      localStorage.setItem('fo_token', newToken);
      if (newUser) localStorage.setItem('fo_user', JSON.stringify(newUser));
    } catch (err) {
      console.warn('Failed to persist auth to localStorage', err);
    }
  }, []);

  /**
   * logout: clear auth state and localStorage
   */
  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    try {
      localStorage.removeItem('fo_token');
      localStorage.removeItem('fo_user');
    } catch (err) {
      console.warn('Failed to clear auth from localStorage', err);
    }
    // optional: inform backend about logout (revoke refresh token) — controller handles this if needed
    // best-effort: call /api/auth/logout
    try {
      fetch('/api/auth/logout', { method: 'POST', credentials: 'include', headers: { Authorization: token ? `Bearer ${token}` : '' } }).catch(() => {});
    } catch (err) {
      // ignore
    }
  }, [token]);

  /**
   * On mount, if we have a token, validate it by calling /api/auth/me to retrieve fresh user info.
   * If validation fails, clear auth.
   */
  useEffect(() => {
    let mounted = true;
    const validate = async () => {
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const res = await fetch('/api/auth/me', {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          }
        });
        if (!mounted) return;
        if (res.ok) {
          const data = await res.json();
          setUser(data.user || data); // controller may return { user }
          try { localStorage.setItem('fo_user', JSON.stringify(data.user || data)); } catch (err) {}
        } else {
          // token invalid or expired
          logout();
        }
      } catch (err) {
        // network error — keep token for now but you may choose to logout
        console.warn('Failed to validate token on mount', err);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    validate();
    return () => { mounted = false; };
  }, [token, logout]);

  // while validating, render a simple loading state
  if (loading) {
    return <div style={{ padding: '2rem' }}>Validating session...</div>;
  }

  const authContextValue = {
    user,
    token,
    isAuthenticated,
    login,
    logout
  };

  return (
    <AuthContext.Provider value={authContextValue}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route
            path="/"
            element={<ProtectedRoute element={DashboardPage} onLogout={logout} />}
          />

          <Route
            path="/analytics"
            element={<ProtectedRoute element={AnalyticsPage} onLogout={logout} />}
          />

          <Route
            path="/team"
            element={<ProtectedRoute element={TeamPage} onLogout={logout} />}
          />

          <Route
            path="/settings"
            element={<ProtectedRoute element={SettingsPage} onLogout={logout} />}
          />

          {/* Redirect unknown routes to root (which is protected) */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthContext.Provider>
  );
}