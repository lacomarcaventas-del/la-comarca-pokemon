export type AnalyticsEvent =
  | "page_view"
  | "product_view" // Evento histórico; no se usa como impresión.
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

export async function trackEvent(event: AnalyticsEvent, payload: EventPayload = {}): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    const sessionId = getSessionId();
    const internalDevice = getInternalDevice();
    const safePayload: EventPayload = {
      ...payload,
      ...(internalDevice ? { internal_device: internalDevice } : {}),
      page: window.location.pathname.slice(0, 160),
    };
    const response = await fetch("/api/analytics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event, sessionId, payload: safePayload }),
      keepalive: true,
      credentials: "same-origin",
    });
    return response.ok;
  } catch {
    // Analytics must never interrupt shopping or checkout.
    return false;
  }
}

const pendingAnalyticsEvents = new Set<string>();

export async function trackEventOnce(event: AnalyticsEvent, key: string, payload: EventPayload = {}) {
  if (typeof window === "undefined" || !key) return;
  const storageKey = `lc_analytics_once:${event}:${key}`;
  if (pendingAnalyticsEvents.has(storageKey)) return;
  pendingAnalyticsEvents.add(storageKey);
  try {
    if (sessionStorage.getItem(storageKey)) return;
    const sent = await trackEvent(event, payload);
    if (sent) sessionStorage.setItem(storageKey, "1");
  } catch {
    // Storage or network failures must never interrupt shopping.
  } finally {
    pendingAnalyticsEvents.delete(storageKey);
  }
}
