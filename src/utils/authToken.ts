import axios from "axios";
import { trackApiAction } from "@/lib/posthog";

const AUTH_TOKEN_KEY = "auth-token"; // Retained for interface compatibility, no longer used for storage

type MutableRequestConfig = {
  headers?: Record<string, string> | Headers | any;
  withCredentials?: boolean;
};

type WindowWithAuthFetch = Window & {
  __AUTH_FETCH_INSTALLED__?: boolean;
};

export const getAuthToken = (): string | null => {
  return null; // HTTP-only cookies handle auth now
};

export const setAuthToken = (token?: string | null) => {
  // No-op: HTTP-only cookies handle auth now
};

export const clearAuthToken = () => {
  // No-op: Logout handled by API which clears the cookie
};

export const attachAuthHeader = <T extends MutableRequestConfig>(config: T): T => {
  config.withCredentials = true; // Ensure cookies are sent
  return config;
};

export const installAuthenticatedFetch = () => {
  if (typeof window === "undefined") return;

  const authWindow = window as WindowWithAuthFetch;
  if (authWindow.__AUTH_FETCH_INSTALLED__) return;

  const originalFetch = window.fetch.bind(window);
  authWindow.__AUTH_FETCH_INSTALLED__ = true;

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const target =
      typeof input === "string" || input instanceof URL
        ? input.toString()
        : input.url;

    const apiBase = import.meta.env.VITE_API_URL || window.location.origin;
    const targetUrl = new URL(target, window.location.origin);
    const baseUrl = new URL(apiBase, window.location.origin);
    const isApiRequest =
      targetUrl.pathname.startsWith("/api") && targetUrl.origin === baseUrl.origin;

    if (!isApiRequest) {
      return originalFetch(input, init);
    }

    const method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
    const startedAt = performance.now();

    const response = await originalFetch(input, {
      ...init,
      credentials: init?.credentials || "include",
    });

    trackApiAction({
      method,
      pathname: targetUrl.pathname,
      status: response.status,
      ok: response.ok,
      durationMs: Math.round(performance.now() - startedAt),
    });

    return response;
  };

  axios.defaults.withCredentials = true;
  axios.interceptors.request.use((config) => {
    (config as any).__phStartedAt = performance.now();
    return attachAuthHeader(config);
  });
  axios.interceptors.response.use(
    (response) => {
      try {
        const urlStr = response.config?.url || "";
        const parsed = new URL(urlStr, window.location.origin);
        if (parsed.pathname.startsWith("/api")) {
          const startedAt = (response.config as any).__phStartedAt || performance.now();
          trackApiAction({
            method: (response.config?.method || "GET").toUpperCase(),
            pathname: parsed.pathname,
            status: response.status,
            ok: true,
            durationMs: Math.round(performance.now() - startedAt),
          });
        }
      } catch {
        // ignore telemetry errors
      }
      return response;
    },
    (error) => {
      try {
        const urlStr = error?.config?.url || "";
        const parsed = new URL(urlStr, window.location.origin);
        if (parsed.pathname.startsWith("/api")) {
          const startedAt = error?.config?.__phStartedAt || performance.now();
          trackApiAction({
            method: (error?.config?.method || "GET").toUpperCase(),
            pathname: parsed.pathname,
            status: error?.response?.status || 0,
            ok: false,
            durationMs: Math.round(performance.now() - startedAt),
          });
        }
      } catch {
        // ignore telemetry errors
      }
      return Promise.reject(error);
    }
  );
};
