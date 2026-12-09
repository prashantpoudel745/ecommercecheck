import posthog from "posthog-js";

let initialized = false;

const getPostHogKey = () =>
  (import.meta.env.POSTHOG_KEY as string | undefined) ||
  "";

const getPostHogHost = () =>
  (import.meta.env.VITE_POSTHOG_HOST as string | undefined) ||
  "https://us.i.posthog.com";

export const initPostHog = () => {
  if (typeof window === "undefined" || initialized) return;

  const key = getPostHogKey().trim();
  if (!key) return;

  posthog.init(key, {
    api_host: getPostHogHost().trim(),
    autocapture: true,
    capture_pageview: false,
    capture_pageleave: true,
    rageclick: true,
    person_profiles: "identified_only",
  });

  initialized = true;
};

export const trackPageView = (pathname: string, search = "") => {
  if (!initialized || typeof window === "undefined") return;
  posthog.capture("$pageview", {
    $current_url: window.location.href,
    path: pathname,
    search,
  });
};

export const trackEvent = (
  eventName: string,
  properties?: Record<string, unknown>
) => {
  if (!initialized || typeof window === "undefined") return;
  posthog.capture(eventName, {
    pagePath: window.location.pathname,
    ...properties,
  });
};

export const identifyPostHogUser = (user: {
  _id?: string;
  id?: string;
  email?: string;
  fullName?: string;
  name?: string;
  role?: string;
  companyId?: string;
  companyName?: string;
  currencySymbol?: string;
} | null) => {
  if (!initialized || !user) return;
  const distinctId = user._id || user.id || user.email;
  if (!distinctId) return;

  posthog.identify(String(distinctId), {
    email: user.email,
    name: user.fullName || user.name,
    role: user.role,
    companyId: user.companyId,
    companyName: user.companyName,
    currencySymbol: user.currencySymbol,
  });

  if (user.companyId) {
    posthog.group("company", String(user.companyId), {
      name: user.companyName || undefined,
    });
  }
};

export const resetPostHogUser = () => {
  if (!initialized) return;
  posthog.capture("user_logged_out");
  posthog.reset();
};

const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const deriveActionLabel = (method: string, pathname: string) => {
  const clean = pathname.replace(/^\/api\/?/, "").replace(/\/[0-9a-fA-F]{24}/g, "/:id");
  return `${method.toLowerCase()}_${clean.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "")}`;
};

export const trackApiAction = (params: {
  method: string;
  pathname: string;
  status: number;
  ok: boolean;
  durationMs: number;
}) => {
  if (!initialized || typeof window === "undefined") return;
  const method = params.method.toUpperCase();
  if (!MUTATION_METHODS.has(method)) return;

  posthog.capture("erp_action", {
    action: deriveActionLabel(method, params.pathname),
    method,
    endpoint: params.pathname.replace(/\/[0-9a-fA-F]{24}/g, "/:id"),
    status: params.status,
    success: params.ok,
    durationMs: params.durationMs,
    pagePath: window.location.pathname,
  });
};

export { posthog };
