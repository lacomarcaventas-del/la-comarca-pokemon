export type AnalyticsEvent =
  | "page_view"
  | "product_view" // Legacy event: previously emitted on add-to-cart attempts.
  | "product_impression"
  | "product_image_open"
  | "search"
  | "category_view"
  | "add_to_cart"
  | "cart_open"
  | "checkout_started"
  | "purchase";

type EventPayload = Record<string, string | number | boolean | null | undefined>;

const INTERNAL_DEVICE_KEY = "lc_internal_traffic_device";

function getSessionId() {
  const key = "lc_analytics_session";
  let id = sessionStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem(key, id);
  }
  return id;
}

function getInternalDevice() {
  try {
    const value = localStorage.getItem(INTERNAL_DEVICE_KEY);
    return value === "store_pc" || value === "marco_mobile_chrome" ? value : undefined;
  } catch {
    return undefined;
  }
}

export function trackEventOnce(event: AnalyticsEvent, key: string, payload: EventPayload = {}) {
  if (typeof window === "undefined" || !key) return;
  try {
    const storageKey = `lc_analytics_once:${event}:${key}`;
    if (sessionStorage.getItem(storageKey)) return;
    sessionStorage.setItem(storageKey, "1");
    trackEvent(event, payload);
  } catch {
    // A tracking/storage failure must never interrupt shopping.
  }
}

export function trackEvent(event: AnalyticsEvent, payload: EventPayload = {}) {
  if (typeof window === "undefined") return;
  try {
    const sessionId = getSessionId();
    const internalDevice = getInternalDevice();
    const safePayload: EventPayload = {
      ...payload,
      ...(internalDevice ? { internal_device: internalDevice } : {}),
      page: window.location.pathname.slice(0, 160),
    };
    fetch("/api/analytics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event, sessionId, payload: safePayload }),
      keepalive: true,
      credentials: "same-origin",
    }).catch(() => {});
  } catch {
    // Analytics must never interrupt shopping or checkout.
  }
}
