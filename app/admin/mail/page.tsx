"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "../../../lib/supabase";

type Category = { id: string; name: string };
type Card = { id: string; name: string; category_id: string | null; price: number; stock: number; image_url: string | null; card_number: string | null; condition: string; categories?: { name: string }[] | null };

const frequencies = ["Diario", "Cada 3 días", "Semanal", "Quincenal", "Mensual"];
const esc = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] || c));
const shuffle = <T,>(items: T[]) => { const a = [...items]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export default function ComarcaMailPage() {
  const router = useRouter();
  const sb = supabaseBrowser();
  const [checking, setChecking] = useState(true);
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<Category[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [categoryId, setCategoryId] = useState("all");
  const [quantity, setQuantity] = useState(6);
  const [frequency, setFrequency] = useState("Semanal");
  const [recipient, setRecipient] = useState("");
  const [selection, setSelection] = useState<Card[]>([]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      const { data: auth } = await sb.auth.getUser();
      if (!auth.user) { router.replace("/login"); return; }
      const { data: profile } = await sb.from("profiles").select("role").eq("id", auth.user.id).maybeSingle();
      if (profile?.role !== "admin") { await sb.auth.signOut(); router.replace("/login"); return; }
      if (active) setChecking(false);
      const [catResult, cardResult] = await Promise.all([
        sb.from("categories").select("id,name").order("name"),
        sb.from("cards").select("id,name,category_id,price,stock,image_url,card_number,condition,categories(name)").eq("published", true).gt("stock", 0).order("created_at", { ascending: false }).limit(2000)
      ]);
      if (!active) return;
      if (catResult.error || cardResult.error) setMessage(catResult.error?.message || cardResult.error?.message || "No se pudo cargar el catálogo.");
      setCategories((catResult.data || []) as Category[]);
      setCards((cardResult.data || []) as Card[]);
      setLoading(false);
    })();
    return () => { active = false; };
  }, []);

  const available = useMemo(() => categoryId === "all" ? cards : cards.filter(c => c.category_id === categoryId), [cards, categoryId]);
  function generate() {
    const next = shuffle(available).slice(0, quantity);
    setSelection(next);
    setMessage(next.length ? `Selección generada: ${next.length} cartas.` : "No hay cartas disponibles en esta categoría.");
  }
  function makeHtml() {
    const categoryName = categories.find(c => c.id === categoryId)?.name || "Todas las categorías";
    const products = selection.map(c => {
      const url = "https://www.lacomarca.com.mx/catalogo?categoria=" + encodeURIComponent(c.categories?.[0]?.name || categoryName);
      return `<td width="33%" valign="top" style="padding:8px"><a href="${url}" style="color:#21170f;text-decoration:none"><img src="${esc(c.image_url || "https://www.lacomarca.com.mx/placeholder.svg")}" alt="${esc(c.name)}" width="100%" style="display:block;border-radius:10px;border:1px solid #d8c6a7"><strong style="display:block;padding-top:8px">${esc(c.name)}</strong><span style="color:#875b28">$ ${Number(c.price).toLocaleString("es-MX")} MXN</span></a></td>`;
    }).join("");
    const rows = selection.reduce<string[]>((acc, _, i) => { if (i % 3 === 0) acc.push(""); acc[acc.length - 1] += products.split("</td>")[i] + "</td>"; return acc; }, []);
    return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;background:#101720;font-family:Arial,sans-serif;color:#24180d"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#101720"><tr><td align="center" style="padding:24px 10px"><table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;background:#f4e8d0;border-radius:16px;overflow:hidden"><tr><td align="center" style="padding:28px;background:#172334;color:#f6c778"><h1 style="margin:0;font-family:Georgia,serif;font-size:34px">LA COMARCA</h1><p style="margin:8px 0 0;color:#fff">TCG · JUEGOS · COLECCIONISMO</p></td></tr><tr><td align="center" style="padding:24px 18px 8px"><h2 style="margin:0;color:#5a2519">Cartas para descubrir</h2><p style="margin:8px 0;color:#594b3a">Una selección de ${esc(categoryName)} disponible en nuestra tienda.</p></td></tr>${rows.map(row => `<tr>${row}</tr>`).join("")}<tr><td align="center" style="padding:24px"><a href="https://www.lacomarca.com.mx/catalogo" style="display:inline-block;background:#7b211d;color:#fff;text-decoration:none;padding:14px 28px;border-radius:28px;font-weight:bold">EXPLORAR CATÁLOGO</a></td></tr><tr><td align="center" style="padding:16px;background:#172334;color:#eee;font-size:12px">LaComarca.com.mx · Envíos a todo México<br><a href="{{unsubscribe_url}}" style="color:#f6c778">Cancelar suscripción</a></td></tr></table></td></tr></table></body></html>`;
  }
  async function copyHtml() {
    if (!selection.length) { setMessage("Primero genera una selección de cartas."); return; }
    try { await navigator.clipboard.writeText(makeHtml()); setMessage("HTML del correo copiado. Aún no se ha enviado."); }
    catch { setMessage("No se pudo copiar el HTML en este navegador."); }
  }

  if (checking) return <main className="wrap"><div className="panel">Verificando acceso de administrador...</div></main>;
  return <><header className="top"><a href="/admin">← Administración</a><b>La Comarca · COMARCA MAIL</b><a href="/catalogo">Ver catálogo</a></header><main className="wrap" style={{ maxWidth: 1180, paddingBottom: 50 }}>
    <section className="panel" style={{ borderColor: "#8a5b2a" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}><div><h1 style={{ margin: "0 0 6px", fontFamily: "Cinzel, Georgia, serif", color: "#f0b45b" }}>COMARCA MAIL</h1><p className="muted" style={{ margin: 0 }}>Boletines HTML automáticos desde el inventario publicado.</p></div><span className="notice">PRE · Modo de configuración</span></div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 14, marginTop: 22 }}>
        <label>Categoría<select value={categoryId} onChange={e => { setCategoryId(e.target.value); setSelection([]); }} style={{ display: "block", width: "100%", marginTop: 7 }}><option value="all">Todas las categorías</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>Cartas por correo<select value={quantity} onChange={e => setQuantity(Number(e.target.value))} style={{ display: "block", width: "100%", marginTop: 7 }}>{[3,6,9,12].map(n => <option key={n} value={n}>{n} cartas</option>)}</select></label>
        <label>Frecuencia<select value={frequency} onChange={e => setFrequency(e.target.value)} style={{ display: "block", width: "100%", marginTop: 7 }}>{frequencies.map(f => <option key={f}>{f}</option>)}</select></label>
        <label>Correo de prueba<input type="email" value={recipient} onChange={e => setRecipient(e.target.value)} placeholder="tu-correo@ejemplo.com" style={{ display: "block", width: "100%", marginTop: 7 }} /></label>
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 18 }}><button className="btn" onClick={generate} disabled={loading}>{loading ? "Cargando catálogo..." : "🎲 Generar tira aleatoria"}</button><button className="btn2" onClick={copyHtml} disabled={!selection.length}>Copiar HTML del correo</button></div>
      <p className="muted" style={{ marginBottom: 0, marginTop: 12 }}>{loading ? "Consultando productos publicados..." : `${available.length} cartas disponibles para esta selección · ${cards.length} cartas cargadas en total.`}</p>
      {message && <p role="status" style={{ color: "#f0b45b" }}>{message}</p>}
    </section>
    <section className="panel">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}><h2 style={{ margin: 0 }}>Vista previa del boletín</h2><span className="muted">{selection.length} / {quantity} productos</span></div>
      {!selection.length ? <div className="empty" style={{ padding: 42, marginTop: 16 }}>Genera una selección para visualizar las cartas del próximo correo.</div> : <div style={{ background: "#f4e8d0", color: "#25180f", borderRadius: 14, padding: 18, marginTop: 16 }}>
        <div style={{ textAlign: "center", background: "#172334", color: "#f6c778", padding: 22, borderRadius: 10 }}><div style={{ fontFamily: "Cinzel,Georgia,serif", fontSize: 30, fontWeight: 700 }}>LA COMARCA</div><div style={{ color: "#fff", fontSize: 12 }}>TCG · JUEGOS · COLECCIONISMO</div></div>
        <h2 style={{ textAlign: "center", color: "#5a2519" }}>Cartas para descubrir</h2><p style={{ textAlign: "center" }}>Selección de {categories.find(c => c.id === categoryId)?.name || "todas las categorías"}</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))", gap: 12 }}>{selection.map(card => <a key={card.id} href={`/catalogo?categoria=${encodeURIComponent(card.categories?.[0]?.name || "")}`} style={{ color: "#25180f", textDecoration: "none", background: "#fffaf0", borderRadius: 10, padding: 10 }}><img src={card.image_url || "/placeholder.svg"} alt={card.name} style={{ width: "100%", aspectRatio: "3/4", objectFit: "contain", background: "#eee5d5", borderRadius: 7 }} /><b style={{ display: "block", marginTop: 8 }}>{card.name}</b><small>{card.card_number || ""} · {card.condition}</small><strong style={{ display: "block", color: "#8c2d1e", marginTop: 5 }}>${Number(card.price).toLocaleString("es-MX")} MXN</strong></a>)}</div>
        <div style={{ textAlign: "center", padding: 20 }}><span style={{ background: "#7b211d", color: "#fff", padding: "12px 24px", borderRadius: 24, fontWeight: 700 }}>EXPLORAR CATÁLOGO</span></div>
      </div>}
    </section>
    <section className="panel"><h2 style={{ marginTop: 0 }}>Estado de la automatización</h2><p className="muted">La selección aleatoria y la plantilla HTML ya pueden probarse en PRE. El envío real y la programación quedan bloqueados hasta configurar un proveedor de correo, verificar el remitente y habilitar una lista de destinatarios con consentimiento. Esta pantalla no envía correos ni guarda campañas todavía.</p><div className="notice">Sin envíos automáticos · Sin cambios en Supabase de producción</div></section>
  </main></>;
}
