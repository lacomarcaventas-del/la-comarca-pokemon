"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "../../../../lib/supabase";
import InternalTrafficEnrollment from "../../../../components/InternalTrafficEnrollment";

type EventRow = { id: string; event: string; session_id: string; occurred_at: string; payload: Record<string, string | number> };
type ProductInfo = { id: string; name: string; image_url?: string; price?: number | string; stock?: number | string; language?: string; condition?: string; published?: boolean; created_at?: string; updated_at?: string; registered_at?: string; audit_action?: string };
type Tab = "resumen" | "audiencia" | "comportamiento" | "conversion" | "busquedas";
const TIME_ZONE = "America/Merida";
const zonedDateKey = (value: string | Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
const localDayStartUtc = (daysAgo: number) => {
  const now = new Date();
  const localNow = new Date(now.toLocaleString("en-US", { timeZone: TIME_ZONE }));
  localNow.setDate(localNow.getDate() - daysAgo);
  localNow.setHours(0, 0, 0, 0);
  const offset = new Date(now.toLocaleString("en-US", { timeZone: TIME_ZONE })).getTime() - now.getTime();
  return new Date(localNow.getTime() - offset);
};
const localDateLabel = (date: Date) => new Intl.DateTimeFormat("es-MX", { timeZone: TIME_ZONE, day: "2-digit", month: "short" }).format(date);
const decodeGeo = (value: string) => { try { return decodeURIComponent(value); } catch { return value; } };
const money = (n: number) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(n);
const labels: Record<string, string> = { page_view: "Página vista", product_view: "Interacción con producto", search: "Búsqueda", category_view: "Categoría", add_to_cart: "Añadido al carrito", cart_open: "Carrito abierto", checkout_started: "Checkout iniciado", purchase: "Compra confirmada" };
const shortDate = (date: Date) => date.toLocaleDateString("es-MX", { day: "2-digit", month: "short" });

function Ranking({ title, rows, empty }: { title: string; rows: [string, number][]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return <section className="panel" style={{ minWidth: 0 }}><h2>{title}</h2>{rows.length ? <div style={{ display: "grid", gap: 14 }}>{rows.map(([name, value]) => <div key={name} style={{ display: "grid", gap: 6 }}><div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14 }}><span style={{ overflowWrap: "anywhere" }}>{name}</span><b>{value.toLocaleString("es-MX")}</b></div><div style={{ height: 7, borderRadius: 20, background: "var(--muted, #e5e7eb)", overflow: "hidden" }}><div style={{ width: `${(value / max) * 100}%`, height: "100%", background: "#16a34a", borderRadius: 20 }} /></div></div>)}</div> : <p className="muted">{empty}</p>}</section>;
}

function Metric({ label, value, detail }: { label: string; value: string | number; detail: string }) {
  return <div className="panel" style={{ margin: 0, minWidth: 0 }}><div className="muted" style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: ".04em" }}>{label}</div><div className="price" style={{ fontSize: "clamp(23px,3vw,32px)", margin: "7px 0" }}>{value}</div><div className="muted" style={{ fontSize: 12 }}>{detail}</div></div>;
}

export default function TrafficAnalyticsPage() {
  const sb = useMemo(() => supabaseBrowser(), []);
  const router = useRouter();
  const [days, setDays] = useState(30);
  const [trafficMode, setTrafficMode] = useState<"external" | "all">("external");
  const [tab, setTab] = useState<Tab>("resumen");
  const [events, setEvents] = useState<EventRow[]>([]);
  const [productNames, setProductNames] = useState<Record<string, string>>({});
  const [productDetails, setProductDetails] = useState<Record<string, ProductInfo>>({});
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [truncated, setTruncated] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const { data: auth } = await sb.auth.getUser();
      if (!auth.user) { router.replace("/login"); return; }
      const { data: profile, error: profileError } = await sb.from("profiles").select("role").eq("id", auth.user.id).maybeSingle();
      if (profileError) throw profileError;
      if (profile?.role !== "admin") { router.replace("/login"); return; }
      // Periods are calendar days in Campeche time, including today; do not use rolling 24-hour windows.
      const since = localDayStartUtc(days - 1).toISOString();
      const { data, error: queryError } = await sb.from("analytics_events").select("id,event,session_id,occurred_at,payload").gte("occurred_at", since).order("occurred_at", { ascending: false }).limit(5000);
      if (queryError) throw queryError;
      setEvents((data || []) as EventRow[]); setTruncated((data || []).length === 5000);
      // Resolve only products actually present in the current analytics window.
      // This avoids the old 2,000-row cap hiding products outside the first page.
      const productIds = [...new Set((data || [])
        .filter((event: EventRow) => event.event === "product_view" || event.event === "add_to_cart")
        .map((event: EventRow) => String(event.payload.product_id || ""))
        .filter(Boolean))];
      const names: Record<string, string> = {};
      const details: Record<string, ProductInfo> = {};
      if (productIds.length) {
        const { data: products, error: productsError } = await sb
          .from("cards").select("*").in("id", productIds);
        if (productsError) throw productsError;
        (products || []).forEach((p: Record<string, unknown>) => {
          const id = String(p.id || "");
          const name = String(p.name || "").trim();
          if (!id || !name) return;
          names[id] = name;
          details[id] = { id, name, image_url: String(p.image_url || p.image || "") || undefined, price: p.price as number | string | undefined, stock: p.stock as number | string | undefined, language: String(p.language || "") || undefined, condition: String(p.condition || "") || undefined, published: typeof p.published === "boolean" ? p.published : undefined, created_at: String(p.created_at || "") || undefined, updated_at: String(p.updated_at || "") || undefined };
        });

        // Deleted cards are absent from cards; their last known name remains in the audit JSON.
        const auditFilters = productIds
          .map((id) => `old_value->>id.eq.${id},new_value->>id.eq.${id}`)
          .join(",");
        const { data: history, error: historyError } = await sb
          .from("inventory_audit_log")
          .select("action,old_value,new_value,created_at")
          .or(auditFilters)
          .order("created_at", { ascending: false })
          .limit(1000);
        if (historyError) {
          // Keep the traffic dashboard usable even if audit-log read access is unavailable.
          console.warn("No fue posible resolver nombres desde el historial de inventario:", historyError.message);
        } else {
          (history || []).forEach((row: { action?: string; created_at?: string; old_value: Record<string, unknown> | null; new_value: Record<string, unknown> | null }) => {
            for (const value of [row.new_value, row.old_value]) {
              const id = String(value?.id || "");
              const name = String(value?.name || "").trim();
              if (id && name && !names[id]) names[id] = name;
              if (id && name && !details[id]) {
                details[id] = { id, name, image_url: String(value?.image_url || value?.image || "") || undefined, price: value?.price as number | string | undefined, stock: value?.stock as number | string | undefined, language: String(value?.language || "") || undefined, condition: String(value?.condition || "") || undefined, published: typeof value?.published === "boolean" ? value.published : undefined, created_at: String(value?.created_at || "") || undefined, updated_at: String(value?.updated_at || "") || undefined, registered_at: row.created_at, audit_action: row.action };
              }
            }
          });
        }
      }
      setProductNames(names);
      setProductDetails(details);
    } catch (e: unknown) { setError(e instanceof Error ? e.message : "No fue posible cargar la analítica web."); }
    finally { setLoading(false); }
  }, [sb, router, days]);

  useEffect(() => { load(); }, [load]);

  // Classify at the session level: if any event in a browser session is tagged internal,
  // exclude the entire session from customer-only metrics. This avoids splitting a session
  // when a device is enrolled after it has already started browsing.
  const internalSessionIds = useMemo(() => new Set(
    events
      .filter((event) => Boolean(event.payload.internal_device) || event.payload.traffic_class === "internal")
      .map((event) => event.session_id)
  ), [events]);
  const visibleEvents = useMemo(
    () => trafficMode === "external" ? events.filter((event) => !internalSessionIds.has(event.session_id)) : events,
    [events, trafficMode, internalSessionIds]
  );

  const sessions = useMemo(() => {
    const map = new Map<string, EventRow[]>();
    for (const event of visibleEvents) { const list = map.get(event.session_id) || []; list.push(event); map.set(event.session_id, list); }
    return [...map.entries()].map(([id, rows]) => {
      const ordered = [...rows].sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));
      const latest = ordered[ordered.length - 1], first = ordered[0];
      const internalDevice = ordered.find((event) => typeof event.payload.internal_device === "string")?.payload.internal_device as string | undefined;
      return { id, rows: ordered, first, latest, internalDevice, city: decodeGeo(String(latest.payload.city || first.payload.city || "No disponible")), region: String(latest.payload.region || first.payload.region || ""), country: String(latest.payload.country || first.payload.country || "—"), source: String(first.payload.source || "direct"), pages: ordered.filter(x => x.event === "page_view").map(x => String(x.payload.page || "/")) };
    }).sort((a, b) => b.latest.occurred_at.localeCompare(a.latest.occurred_at));
  }, [visibleEvents]);

  const internalSessionCount = internalSessionIds.size;

  const summary = useMemo(() => {
    const count = (name: string) => visibleEvents.filter(e => e.event === name).length;
    const purchases = visibleEvents.filter(e => e.event === "purchase");
    const uniqueSessions = (name: string) => new Set(visibleEvents.filter(e => e.event === name).map(e => e.session_id)).size;
    return { sessions: sessions.length, views: count("page_view"), productViews: count("product_view"), cartOpens: count("cart_open"), carts: count("add_to_cart"), checkouts: count("checkout_started"), purchases: purchases.length, revenue: purchases.reduce((sum, e) => sum + Number(e.payload.value || 0), 0), productSessions: uniqueSessions("product_view"), cartSessions: uniqueSessions("add_to_cart"), checkoutSessions: uniqueSessions("checkout_started"), purchaseSessions: uniqueSessions("purchase") };
  }, [visibleEvents, sessions]);

  const aggregate = useCallback((key: string, fallback: string, only = "page_view") => {
    const map = new Map<string, number>();
    for (const e of visibleEvents.filter(x => x.event === only)) { const raw = String(e.payload[key] || fallback); const value = key === "city" ? decodeGeo(raw) : raw; map.set(value, (map.get(value) || 0) + 1); }
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [visibleEvents]);
  const topPages = aggregate("page", "—"), topCities = aggregate("city", "No disponible"), topCountries = aggregate("country", "No disponible"), sources = aggregate("source", "direct"), devices = aggregate("device", "No disponible"), campaigns = aggregate("campaign", "Sin campaña"), categories = aggregate("category_name", "Sin categoría", "category_view");
  const topProducts = useMemo(() => { const map = new Map<string, number>(); for (const e of visibleEvents.filter(x => x.event === "product_view" || x.event === "add_to_cart")) { const id = String(e.payload.product_id || ""); if (id) map.set(id, (map.get(id) || 0) + 1); } return [...map.entries()].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([id,n])=>({ id, name: productNames[id] || id.slice(0,8), count: n, info: productDetails[id] })); }, [visibleEvents, productNames, productDetails]);

  const daily = useMemo(() => {
    const buckets = Array.from({ length: days }, (_, i) => {
      const date = localDayStartUtc(days - 1 - i);
      return { date, key: zonedDateKey(date), views: 0, sessions: new Set<string>() };
    });
    const index = new Map(buckets.map((b, i) => [b.key, i]));
    for (const event of visibleEvents) {
      if (event.event !== "page_view") continue;
      const i = index.get(zonedDateKey(event.occurred_at));
      if (i !== undefined) { buckets[i].views++; buckets[i].sessions.add(event.session_id); }
    }
    return buckets.map(({ date, views, sessions }) => ({ date, views, sessions: sessions.size }));
  }, [visibleEvents, days]);

  const chartTotal = daily.reduce((sum, item) => sum + item.views, 0);
  const chartAverage = daily.length ? chartTotal / daily.length : 0;
  const chartPeak = daily.reduce((best, item) => item.views > best.views ? item : best, { date: daily[0]?.date || new Date(), views: 0, sessions: 0 });
  const chartYMax = Math.max(4, Math.ceil(Math.max(1, ...daily.map(item => item.views)) / 4) * 4);
  const chartTickStep = chartYMax / 4;
  const chartWidth = 760, chartHeight = 310, chartLeft = 58, chartTop = 18, chartBottom = 48, chartRight = 18;
  const plotWidth = chartWidth - chartLeft - chartRight, plotHeight = chartHeight - chartTop - chartBottom;
  const chartSlot = plotWidth / Math.max(1, daily.length);
  const chartBarWidth = Math.max(2, Math.min(24, chartSlot * .68));
  const chartX = (index: number) => chartLeft + chartSlot * index + chartSlot / 2;
  const chartY = (value: number) => chartTop + plotHeight - (value / chartYMax) * plotHeight;
  const trendMeanX = (daily.length - 1) / 2;
  const trendMeanY = chartAverage;
  const trendDenominator = daily.reduce((sum, _, index) => sum + (index - trendMeanX) ** 2, 0);
  const trendSlope = trendDenominator ? daily.reduce((sum, item, index) => sum + (index - trendMeanX) * (item.views - trendMeanY), 0) / trendDenominator : 0;
  const trendStart = Math.max(0, Math.min(chartYMax, trendMeanY + trendSlope * (0 - trendMeanX)));
  const trendEnd = Math.max(0, Math.min(chartYMax, trendMeanY + trendSlope * (Math.max(0, daily.length - 1) - trendMeanX)));
  const trendPath = daily.length > 1 ? `M ${chartX(0)} ${chartY(trendStart)} L ${chartX(daily.length - 1)} ${chartY(trendEnd)}` : "";
  const funnel = [{ label: "Sesiones", value: summary.sessions }, { label: "Vieron producto", value: summary.productSessions }, { label: "Añadieron al carrito", value: summary.cartSessions }, { label: "Iniciaron checkout", value: summary.checkoutSessions }, { label: "Compra atribuida", value: summary.purchaseSessions }];
  const funnelMax = Math.max(1, funnel[0].value);
  const searchEvents = visibleEvents.filter(event => event.event === "search");
  const searchRows = useMemo(() => {
    const map = new Map<string, { count: number; sessions: Set<string>; noResults: number; latest: string }>();
    for (const event of searchEvents) {
      const term = String(event.payload.search_term || "").trim();
      if (!term) continue;
      const key = term.toLocaleLowerCase("es-MX");
      const current = map.get(key) || { count: 0, sessions: new Set<string>(), noResults: 0, latest: event.occurred_at };
      current.count++;
      current.sessions.add(event.session_id);
      if (Number(event.payload.results_count) === 0) current.noResults++;
      if (event.occurred_at > current.latest) current.latest = event.occurred_at;
      map.set(key, current);
    }
    return [...map.entries()].map(([term, value]) => ({ term, ...value })).sort((a,b) => b.count-a.count);
  }, [visibleEvents]);
  const noResultSearches = searchRows.filter(row => row.noResults > 0).sort((a,b) => b.noResults-a.noResults);
  const tabs: { id: Tab; label: string }[] = [{ id: "resumen", label: "Resumen" }, { id: "audiencia", label: "Audiencia" }, { id: "comportamiento", label: "Comportamiento" }, { id: "conversion", label: "Conversión" }, { id: "busquedas", label: "Búsquedas" }];

  return <>
    <header className="top"><a href="/admin/metricas">← Métricas</a><b>La Comarca · Inteligencia</b><div className="actions"><select aria-label="Periodo" value={days} onChange={e => setDays(Number(e.target.value))}><option value="1">Hoy</option><option value="2">Ayer y hoy</option><option value="7">7 días naturales</option><option value="30">30 días</option><option value="90">90 días</option></select><button className="btn2" onClick={load} disabled={loading}>↻ Actualizar</button></div></header>
    <main className="wrap" style={{ maxWidth: 1440 }}>
      <div className="panel" style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
          <div><div className="muted" style={{ fontSize: 12, letterSpacing: ".08em", textTransform: "uppercase" }}>Centro de inteligencia comercial</div><h1 style={{ margin: "5px 0", fontSize: "clamp(24px,3vw,34px)" }}>¿Qué está pasando en La Comarca?</h1><p className="muted" style={{ margin: 0 }}>{trafficMode === "external" ? "Tráfico externo · excluye dispositivos internos registrados" : "Tráfico total · incluye dispositivos internos"} · {days === 1 ? "Hoy" : days === 2 ? "Ayer y hoy" : `Últimos ${days} días naturales`} · hora de Campeche</p></div>
          <div className="muted" style={{ fontSize: 12 }}>{loading ? "Actualizando datos…" : `Actualizado ${new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}`}</div>
        </div>
        {error && <div className="notice" style={{ border: "1px solid #dc2626", marginTop: 14 }}>⚠️ {error}</div>}
        {truncated && <div className="notice" style={{ marginTop: 14 }}>Se alcanzó el límite de 5,000 eventos. Reduce el periodo para consultar más detalle.</div>}
        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", marginTop: 20, gap: 12 }}>
          <Metric label="Sesiones" value={summary.sessions.toLocaleString("es-MX")} detail="Navegadores registrados" />
          <Metric label="Páginas vistas" value={summary.views.toLocaleString("es-MX")} detail="Vistas registradas" />
          <Metric label="Interés en productos" value={summary.productViews.toLocaleString("es-MX")} detail="Interacciones capturadas" />
          <Metric label="Compras atribuidas" value={summary.purchases.toLocaleString("es-MX")} detail={money(summary.revenue) + " registrados"} />
        </div>
        <div style={{ display: "grid", gap: 8, marginTop: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span className="muted" style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".05em" }}>Vista activa:</span>
            <span role="status" style={{ display: "inline-flex", alignItems: "center", gap: 7, borderRadius: 999, padding: "6px 11px", background: trafficMode === "all" ? "rgba(22,163,74,.18)" : "rgba(59,130,246,.16)", color: trafficMode === "all" ? "#4ade80" : "#93c5fd", border: trafficMode === "all" ? "1px solid rgba(74,222,128,.45)" : "1px solid rgba(147,197,253,.4)", fontSize: 12, fontWeight: 800 }}>
              <span style={{ width: 8, height: 8, borderRadius: 99, background: trafficMode === "all" ? "#22c55e" : "#60a5fa" }} />
              {trafficMode === "all" ? "TODO EL TRÁFICO · incluye internos" : "SOLO CLIENTES · internos excluidos"}
            </span>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <button className="btn2" type="button" aria-pressed={trafficMode === "external"} onClick={() => setTrafficMode("external")} style={trafficMode === "external" ? { background: "rgba(59,130,246,.18)", color: "#bfdbfe", border: "2px solid #60a5fa", boxShadow: "0 0 0 2px rgba(96,165,250,.12)", fontWeight: 800 } : { opacity: .72 }}>Solo clientes {trafficMode === "external" ? "✓ ACTIVO" : ""}</button>
            <button className="btn2" type="button" aria-pressed={trafficMode === "all"} onClick={() => setTrafficMode("all")} style={trafficMode === "all" ? { background: "rgba(22,163,74,.18)", color: "#bbf7d0", border: "2px solid #22c55e", boxShadow: "0 0 0 2px rgba(34,197,94,.12)", fontWeight: 800 } : { opacity: .72 }}>Todo el tráfico {trafficMode === "all" ? "✓ ACTIVO" : ""}</button>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, borderRadius: 999, padding: "6px 11px", background: "rgba(22,163,74,.14)", color: "#4ade80", border: "1px solid rgba(74,222,128,.35)", fontSize: 12, fontWeight: 700 }}><span style={{ width: 8, height: 8, borderRadius: 99, background: "#22c55e" }} /> {internalSessionCount} sesiones internas registradas</span>
          </div>
        </div>
        <InternalTrafficEnrollment />
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 20, borderBottom: "1px solid var(--border, #e5e7eb)", paddingBottom: 8 }}>
          {tabs.map(t => <button key={t.id} onClick={() => setTab(t.id)} aria-pressed={tab === t.id} style={{ border: 0, borderRadius: 20, padding: "9px 14px", cursor: "pointer", background: tab === t.id ? "#166534" : "transparent", color: tab === t.id ? "white" : "inherit", fontWeight: tab === t.id ? 700 : 500 }}>{t.label}</button>)}
        </div>
      </div>

      {tab === "resumen" && <>
        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", gap: 16 }}>
          <section className="panel" style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <div><h2 style={{ marginBottom: 4 }}>Actividad del sitio</h2><p className="muted" style={{ margin: 0 }}>Visitas por día · tendencia del periodo</p></div>
              <div role="group" aria-label="Periodo de actividad" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{[7,30,90].map(period => <button key={period} type="button" className="btn2" aria-pressed={days === period} onClick={() => setDays(period)} style={days === period ? { border: "2px solid #16a34a", background: "rgba(22,163,74,.14)", fontWeight: 800 } : { opacity: .75 }}>{period} días</button>)}</div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(125px,1fr))", gap: 9, marginTop: 16 }}>
              <div style={{ border: "1px solid var(--border,#e5e7eb)", borderRadius: 10, padding: 11 }}><span className="muted" style={{ display: "block", fontSize: 11 }}>Visitas del periodo</span><b style={{ fontSize: 21 }}>{chartTotal.toLocaleString("es-MX")}</b></div>
              <div style={{ border: "1px solid var(--border,#e5e7eb)", borderRadius: 10, padding: 11 }}><span className="muted" style={{ display: "block", fontSize: 11 }}>Promedio diario</span><b style={{ fontSize: 21 }}>{chartAverage.toLocaleString("es-MX",{maximumFractionDigits:1})}</b></div>
              <div style={{ border: "1px solid var(--border,#e5e7eb)", borderRadius: 10, padding: 11 }}><span className="muted" style={{ display: "block", fontSize: 11 }}>Día de mayor actividad</span><b style={{ fontSize: 21 }}>{chartPeak.views.toLocaleString("es-MX")}</b><span className="muted" style={{ display: "block", fontSize: 11 }}>{localDateLabel(chartPeak.date)}</span></div>
            </div>
            {daily.some(item => item.views > 0) ? <div style={{ width: "100%", overflowX: "auto", marginTop: 12 }}>
              <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} role="img" aria-label={`Visitas por día durante ${days} días, total ${chartTotal.toLocaleString("es-MX")} visitas`} style={{ display: "block", width: "100%", minWidth: days === 90 ? 620 : 0, height: "auto", maxHeight: 340 }}>
                {Array.from({length:5},(_,i)=>{const value=chartTickStep*i;const y=chartY(value);return <g key={i}><line x1={chartLeft} y1={y} x2={chartWidth-chartRight} y2={y} stroke="currentColor" opacity={i===0?.28:.10} strokeDasharray={i===0?"0":"4 5"}/><text x={chartLeft-10} y={y+4} textAnchor="end" fontSize="12" fill="currentColor" opacity=".75">{Math.round(value).toLocaleString("es-MX")}</text></g>})}
                {daily.map((item,index)=>{const x=chartX(index)-chartBarWidth/2;const y=chartY(item.views);return <g key={zonedDateKey(item.date)}><title>{localDateLabel(item.date)}: {item.views.toLocaleString("es-MX")} visitas · {item.sessions.toLocaleString("es-MX")} sesiones</title><rect x={x} y={y} width={chartBarWidth} height={Math.max(0,chartTop+plotHeight-y)} rx={Math.min(4,chartBarWidth/3)} fill="#16a34a" opacity=".82"/></g>})}
                {trendPath && <path d={trendPath} fill="none" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" strokeDasharray="7 5"/>}
                {daily.map((item,index)=>{const show=days===7||index===0||index===daily.length-1||index%Math.ceil(days/7)===0;return show?<text key={zonedDateKey(item.date)} x={chartX(index)} y={chartHeight-15} textAnchor="middle" fontSize="11" fill="currentColor" opacity=".75">{new Intl.DateTimeFormat("es-MX",{timeZone:TIME_ZONE,day:"2-digit",month:days===7?"short":undefined}).format(item.date)}</text>:null})}
              </svg>
              <div className="muted" style={{ display: "flex", gap: 18, flexWrap: "wrap", alignItems: "center", fontSize: 12, marginTop: 2 }}><span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 2, background: "#16a34a" }}/> Visitas diarias</span><span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><span style={{ width: 18, borderTop: "3px dashed #f59e0b" }}/> Tendencia lineal</span><span>Eje vertical: cantidad de visitas</span></div>
            </div> : <p className="muted" style={{ padding: "24px 0" }}>Todavía no hay páginas vistas en este periodo.</p>}
          </section>
          <Ranking title="Páginas más visitadas" rows={topPages} empty="Aún no hay páginas registradas." />
        </div>
        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", gap: 16, marginTop: 16 }}>
          <Ranking title="Ciudades de origen" rows={topCities} empty="Ubicación no disponible todavía." />
          <Ranking title="Fuentes de tráfico" rows={sources} empty="Aún no hay fuentes registradas." />
          <Ranking title="Dispositivos" rows={devices} empty="Sin datos de dispositivos." />
        </div>
      </>}

      {tab === "audiencia" && <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))", gap: 16 }}>
        <Ranking title="Ciudades aproximadas" rows={topCities} empty="La ubicación se muestra cuando está disponible." />
        <Ranking title="Países" rows={topCountries} empty="Sin datos geográficos todavía." />
        <Ranking title="Dispositivos" rows={devices} empty="Sin datos de dispositivos todavía." />
        <Ranking title="Canales de entrada" rows={sources} empty="Sin fuentes identificadas." />
        <Ranking title="Campañas" rows={campaigns} empty="No se han identificado campañas etiquetadas." />
      </div>}

      {tab === "comportamiento" && <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))", gap: 16 }}>
        <Ranking title="Páginas más consultadas" rows={topPages} empty="Aún no hay datos." />
        <section className="panel" style={{ minWidth: 0 }}><h2>Productos con interacción</h2>{topProducts.length ? <div style={{ display: "grid", gap: 10 }}>{topProducts.map((product) => { const info = product.info; const expanded = expandedProductId === product.id; return <div key={product.id} style={{ border: "1px solid var(--border, #e5e7eb)", borderRadius: 12, overflow: "hidden" }}><button type="button" onClick={() => setExpandedProductId(expanded ? null : product.id)} aria-expanded={expanded} style={{ display: "flex", alignItems: "center", gap: 11, width: "100%", padding: 10, border: 0, background: "transparent", color: "inherit", textAlign: "left", cursor: "pointer" }}><span style={{ width: 48, height: 48, flex: "0 0 48px", borderRadius: 8, overflow: "hidden", background: "var(--muted, #e5e7eb)", display: "grid", placeItems: "center" }}>{info?.image_url ? <img src={info.image_url} alt={product.name} loading="lazy" style={{ width: "100%", height: "100%", objectFit: "contain" }} /> : <span aria-hidden="true">🃏</span>}</span><span style={{ flex: 1, minWidth: 0 }}><b style={{ display: "block", overflowWrap: "anywhere" }}>{product.name}</b><span className="muted" style={{ fontSize: 12 }}>{product.count.toLocaleString("es-MX")} interacciones · {info ? "Ficha disponible" : "Solo registro de actividad"}</span></span><b style={{ fontSize: 18 }}>{expanded ? "−" : "+"}</b></button>{expanded && <div style={{ borderTop: "1px solid var(--border, #e5e7eb)", padding: 12, display: "grid", gap: 9, fontSize: 13 }}><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 9 }}>{[["ID", info?.id || product.id],["Precio", info?.price != null ? money(Number(info.price)) : "No disponible"],["Existencia", info?.stock != null ? String(info.stock) : "No disponible"],["Idioma", info?.language || "No disponible"],["Condición", info?.condition || "No disponible"],["Publicado", info?.published == null ? "No disponible" : info.published ? "Sí" : "No"]].map(([label, value]) => <div key={label}><span className="muted" style={{ display: "block", fontSize: 11 }}>{label}</span><b style={{ overflowWrap: "anywhere" }}>{value}</b></div>)}</div><div><span className="muted" style={{ display: "block", fontSize: 11 }}>Registro del producto</span><b>{info?.created_at ? new Date(info.created_at).toLocaleString("es-MX", { timeZone: TIME_ZONE }) : "Fecha original no disponible"}</b></div>{info?.registered_at && <div><span className="muted" style={{ display: "block", fontSize: 11 }}>Último registro en historial</span><b>{new Date(info.registered_at).toLocaleString("es-MX", { timeZone: TIME_ZONE })}{info.audit_action ? ` · ${info.audit_action}` : ""}</b></div>}{info?.updated_at && <div><span className="muted" style={{ display: "block", fontSize: 11 }}>Última actualización de ficha</span><b>{new Date(info.updated_at).toLocaleString("es-MX", { timeZone: TIME_ZONE })}</b></div>}</div>}</div>; })}</div> : <p className="muted">Aún no hay interacciones con productos.</p>}</section>
        <Ranking title="Categorías consultadas" rows={categories} empty="Aún no hay interacciones por categoría." />
        <section className="panel"><h2>Acciones en la tienda</h2>{[["Búsquedas", visibleEvents.filter(e=>e.event==="search").length],["Carritos abiertos",summary.cartOpens],["Añadidos al carrito",summary.carts],["Checkouts iniciados",summary.checkouts]].map(([name,n])=><div className="row" key={String(name)}><span>{name}</span><b>{Number(n).toLocaleString("es-MX")}</b></div>)}</section>
      </div>}

      {tab === "busquedas" && <>
        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12 }}>
          <Metric label="Búsquedas registradas" value={searchEvents.length.toLocaleString("es-MX")} detail="Eventos capturados" />
          <Metric label="Términos distintos" value={searchRows.length.toLocaleString("es-MX")} detail="Búsquedas únicas por texto" />
          <Metric label="Intentos sin resultados" value={searchEvents.filter(event => Number(event.payload.results_count) === 0).length.toLocaleString("es-MX")} detail="El catálogo no mostró coincidencias" />
          <Metric label="Sesiones que buscaron" value={new Set(searchEvents.map(event => event.session_id)).size.toLocaleString("es-MX")} detail="Navegadores con búsqueda" />
        </div>
        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", gap: 16, marginTop: 16 }}>
          <section className="panel"><h2>Términos más buscados</h2>{searchRows.length ? <div style={{ overflowX: "auto" }}><table className="table"><thead><tr><th>Término</th><th>Búsquedas</th><th>Sesiones</th><th>Sin resultados</th></tr></thead><tbody>{searchRows.slice(0,20).map(row => <tr key={row.term}><td><b>{row.term}</b></td><td>{row.count}</td><td>{row.sessions.size}</td><td>{row.noResults}</td></tr>)}</tbody></table></div> : <p className="muted">Aún no hay términos de búsqueda disponibles. Los eventos antiguos que solo guardaban la longitud del texto no pueden reconstruir el término.</p>}</section>
          <section className="panel"><h2>Búsquedas sin resultados</h2>{noResultSearches.length ? <div style={{ overflowX: "auto" }}><table className="table"><thead><tr><th>Término</th><th>Intentos</th><th>Sesiones</th><th>Último intento</th></tr></thead><tbody>{noResultSearches.slice(0,20).map(row => <tr key={row.term}><td><b>{row.term}</b></td><td>{row.noResults}</td><td>{row.sessions.size}</td><td>{new Date(row.latest).toLocaleString("es-MX", { timeZone: TIME_ZONE })}</td></tr>)}</tbody></table></div> : <p className="muted">No se han registrado búsquedas sin resultados con término disponible en este periodo.</p>}</section>
        </div>
        <section className="panel" style={{ marginTop: 16 }}><h2>Actividad de búsqueda por sesión</h2><p className="muted">Identificadores anónimos del navegador; no permiten identificar directamente a una persona.</p>{searchEvents.length ? <div style={{ overflowX: "auto" }}><table className="table"><thead><tr><th>Fecha (Campeche)</th><th>Sesión</th><th>Término</th><th>Resultados</th><th>Ciudad</th></tr></thead><tbody>{searchEvents.slice(0,50).map(event => <tr key={event.id}><td>{new Date(event.occurred_at).toLocaleString("es-MX", { timeZone: TIME_ZONE })}</td><td><code>{event.session_id.slice(0,8)}</code></td><td>{String(event.payload.search_term || "Término no disponible")}</td><td>{event.payload.results_count === undefined ? "—" : String(event.payload.results_count)}</td><td>{decodeGeo(String(event.payload.city || "—"))}</td></tr>)}</tbody></table></div> : <p className="muted">No hay búsquedas registradas en el periodo seleccionado.</p>}</section>
      </>}

      {tab === "conversion" && <>
        <section className="panel"><h2>Embudo de compra</h2><p className="muted">Sesiones que registraron cada paso. Una misma sesión puede realizar varias acciones.</p><div style={{ display: "grid", gap: 18, maxWidth: 760, marginTop: 20 }}>{funnel.map((step, i) => <div key={step.label} style={{ display: "grid", gap: 7 }}><div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}><b>{i+1}. {step.label}</b><span>{step.value.toLocaleString("es-MX")} <span className="muted">· {summary.sessions ? ((step.value / summary.sessions) * 100).toFixed(1) : "0.0"}%</span></span></div><div style={{ height: 15, background: "var(--muted, #e5e7eb)", borderRadius: 20, overflow: "hidden" }}><div style={{ width: `${(step.value / funnelMax) * 100}%`, height: "100%", background: "#16a34a", borderRadius: 20, minWidth: step.value ? 3 : 0 }} /></div></div>)}</div><p className="muted" style={{ marginTop: 20, fontSize: 12 }}>La compra solo se atribuye cuando el pago confirmado regresa a la página de resultado y se registra en esa sesión. El embudo refleja los eventos disponibles, no necesariamente todas las compras reales.</p></section>
        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12 }}><Metric label="Carritos abiertos" value={summary.cartOpens} detail="Aperturas registradas" /><Metric label="Añadidos" value={summary.carts} detail="Eventos de carrito" /><Metric label="Checkouts" value={summary.checkouts} detail="Inicios registrados" /><Metric label="Ventas atribuidas" value={money(summary.revenue)} detail={`${summary.purchases} compras confirmadas`} /></div>
      </>}

      <section className="panel" style={{ marginTop: 16 }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}><div><h2 style={{ marginBottom: 4 }}>Actividad reciente</h2><p className="muted" style={{ margin: 0 }}>Sesiones anónimas del periodo · No identifica personas</p></div><span className="muted" style={{ fontSize: 12 }}>{sessions.length} sesiones</span></div>
        {loading ? <div className="empty">Cargando actividad…</div> : sessions.length ? <div style={{ overflowX: "auto", marginTop: 12 }}><table className="table"><thead><tr><th>Sesión</th><th>Tipo</th><th>Ubicación</th><th>Origen</th><th>Páginas</th><th>Acciones</th><th>Última actividad</th></tr></thead><tbody>{sessions.slice(0, 30).map(s => <tr key={s.id} style={s.internalDevice ? { background: "rgba(22,163,74,.10)" } : undefined}><td><code>{s.id.slice(0, 8)}</code></td><td>{s.internalDevice ? <span style={{ display: "inline-flex", alignItems: "center", gap: 5, borderRadius: 999, padding: "4px 9px", background: "rgba(22,163,74,.18)", color: "#4ade80", border: "1px solid rgba(74,222,128,.35)", fontSize: 11, fontWeight: 800, whiteSpace: "nowrap" }}><span style={{ width: 7, height: 7, borderRadius: 99, background: "#22c55e" }} />{s.internalDevice === "store_pc" ? "PC LA COMARCA" : s.internalDevice === "marco_mobile_chrome" ? "MÓVIL MARCO" : "INTERNO"}</span> : <span className="muted" style={{ fontSize: 12 }}>Cliente</span>}</td><td>{s.city}{s.region ? ", " + s.region : ""} · {s.country}</td><td>{s.source}</td><td>{s.pages.length ? s.pages.join(" → ") : "—"}</td><td>{s.rows.map(x => labels[x.event] || x.event).join(" · ")}</td><td>{new Date(s.latest.occurred_at).toLocaleString("es-MX")}</td></tr>)}</tbody></table></div> : <div className="empty">Todavía no hay sesiones registradas. Navega por la tienda para generar eventos.</div>}
      </section>
      <p className="muted" style={{ fontSize: 12, textAlign: "center", margin: "18px 0" }}>Datos anónimos. No se almacenan direcciones IP, nombres ni correos. Los términos de búsqueda se registran con filtros para omitir textos que parezcan datos de contacto. Las sesiones representan navegadores, no personas únicas.</p>
    </main>
  </>;
}
