/**
 * frontend/lib/mapplsLoader.js
 *
 * Dynamically load the Mappls Maps JavaScript SDK once and return a Promise
 * that resolves when the SDK global (window.mappls) is ready.
 *
 * Usage:
 * import loadMappls from '../lib/mapplsLoader';
 * await loadMappls(); // resolves when window.mappls is available
 *
 * Notes:
 * - Reads API key from Vite (import.meta.env.VITE_MAPPLS_API_KEY) or CRA (process.env.REACT_APP_MAPPLS_API_KEY)
 * - Accepts options: { version, libraries, callbackName, baseUrl, apiKey }
 * - The default SDK URL template may need to be adjusted to match your Mappls product subscription.
 */

let loadPromise = null;
let injectedScript = null;

/**
 * Read API key from environment (Vite or CRA)
 */
function readApiKey() {
  try {
    if (typeof import.meta !== 'undefined' && typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_MAPPLS_API_KEY) {
      return import.meta.env.VITE_MAPPLS_API_KEY;
    }
  } catch (err) {
    // ignore - import.meta may not be available in some environments
  }

  try {
    if (typeof process !== 'undefined' && process.env && process.env.REACT_APP_MAPPLS_API_KEY) {
      return process.env.REACT_APP_MAPPLS_API_KEY;
    }
  } catch (err) {
    // ignore
  }

  return null;
}

/**
 * Build the script src URL for the SDK.
 * Default template: `${baseUrl}/${apiKey}/map_sdk.js`
 * Query params: v (version), libraries (comma separated), callback (callbackName)
 *
 * Note: Mappls publishes a few different SDK endpoints depending on product/version.
 * If the default below doesn't match your edition, pass a custom `baseUrl` in options.
 */
function buildSrc(apiKey, { version, libraries, callbackName, baseUrl } = {}) {
  const b = baseUrl || 'https://apis.mappls.com/advancedmaps/v1';
  // default path - this may need adjustment for your Mappls SKU
  // e.g. https://apis.mappls.com/advancedmaps/v1/<API_KEY>/map_sdk.js
  const path = `${b.replace(/\/$/, '')}/${encodeURIComponent(apiKey)}/map_sdk.js`;
  const params = new URLSearchParams();
  if (version) params.set('v', String(version));
  if (libraries) {
    // allow array or comma separated string
    const libs = Array.isArray(libraries) ? libraries.join(',') : String(libraries);
    params.set('libraries', libs);
  }
  if (callbackName) params.set('callback', callbackName);
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

/**
 * loadMappls(options) -> Promise<window.mappls>
 *
 * options:
 *  - apiKey: override env api key
 *  - version: SDK version string (optional)
 *  - libraries: array|string of libraries (optional)
 *  - callbackName: name of global callback param supported by SDK (optional)
 *  - baseUrl: override default base URL for script (optional)
 */
export default function loadMappls(options = {}) {
  // If we've already started loading (or finished), return the same promise.
  if (loadPromise) return loadPromise;

  loadPromise = new Promise((resolve, reject) => {
    // If SDK already present, resolve immediately.
    if (typeof window !== 'undefined' && window.mappls) {
      resolve(window.mappls);
      return;
    }

    const envKey = readApiKey();
    const apiKey = options.apiKey || envKey;

    if (!apiKey) {
      const msg = 'MAPPLS API key is missing. Set VITE_MAPPLS_API_KEY (Vite) or REACT_APP_MAPPLS_API_KEY (CRA) or pass { apiKey } to loadMappls().';
      // Log clearly and reject
      if (typeof console !== 'undefined') console.error(msg);
      reject(new Error(msg));
      return;
    }

    // Prevent multiple script tags
    if (injectedScript) {
      // Script already injected but mappls not yet available. Poll until available or timeout.
      const pollInterval = 200;
      const maxAttempts = 100; // ~20s
      let attempts = 0;
      const poll = () => {
        if (typeof window !== 'undefined' && window.mappls) {
          resolve(window.mappls);
        } else {
          attempts += 1;
          if (attempts > maxAttempts) {
            reject(new Error('Mappls SDK did not initialize within expected time.'));
          } else {
            setTimeout(poll, pollInterval);
          }
        }
      };
      poll();
      return;
    }

    // Build src
    const src = buildSrc(apiKey, options);

    // Optionally use a callback param if SDK supports it
    const callbackName = options.callbackName || null;
    let callbackRegistered = false;
    const cleanupCallback = () => {
      if (callbackName && typeof window !== 'undefined') {
        try {
          // remove the global callback to avoid polluting global scope
          // leave a noop in place to avoid potential redefinition errors by SDK?
          try { delete window[callbackName]; } catch (_) { window[callbackName] = undefined; }
        } catch (_) {}
      }
    };

    // Create script tag
    const script = document.createElement('script');
    script.type = 'text/javascript';
    script.async = true;
    script.defer = true;
    script.src = src;

    // Handlers
    script.onerror = (ev) => {
      cleanupCallback();
      const err = new Error(`Failed to load Mappls SDK script: ${src}`);
      injectedScript = null;
      loadPromise = null;
      reject(err);
    };

    // If the SDK supports a callback query param, register a global callback to resolve once invoked.
    if (callbackName) {
      callbackRegistered = true;
      // Ensure we don't overwrite an existing global with same name
      const existing = window[callbackName];
      const restoreExisting = existing !== undefined;
      const previousValue = existing;
      window[callbackName] = function sdkLoadedCallback() {
        try {
          // resolve when SDK is ready
          if (window.mappls) {
            resolve(window.mappls);
          } else {
            // If SDK doesn't attach to window.mappls but uses different global, resolve anyway with window
            resolve(window);
          }
        } catch (err) {
          reject(err);
        } finally {
          // cleanup
          try {
            if (restoreExisting) {
              window[callbackName] = previousValue;
            } else {
              try { delete window[callbackName]; } catch (_) { window[callbackName] = undefined; }
            }
          } catch (_) {}
        }
      };
    }

    // onload fallback: some SDKs don't use callback param; wait for script load and then the global
    script.onload = () => {
      // If callbackName was used, the callback should have resolved already; but some SDKs call onload.
      const maxWaitMs = 5000;
      const pollInterval = 100;
      const start = Date.now();

      const waitForGlobal = () => {
        if (typeof window !== 'undefined' && window.mappls) {
          cleanupCallback();
          resolve(window.mappls);
          return;
        }
        if (Date.now() - start >= maxWaitMs) {
          // if not present, still resolve with window (caller can inspect other globals), but reject is safer
          cleanupCallback();
          reject(new Error('Mappls SDK loaded but window.mappls is not available.'));
          return;
        }
        setTimeout(waitForGlobal, pollInterval);
      };
      waitForGlobal();
    };

    // Append to head
    const head = document.getElementsByTagName('head')[0] || document.documentElement;
    injectedScript = script;
    head.appendChild(script);
  });

  return loadPromise;
}