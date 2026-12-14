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
      setCards(((cardResult.data || []) as Card[]).filter(c => !c.name.trim().toLowerCase().startsWith("producto al azar")));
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
    const rows: string[] = [];
    for (let i = 0; i < selection.length; i += 2) {
      const cells = selection.slice(i, i + 2).map(c => {
        const category = c.categories?.[0]?.name || categoryName;
        const url = "https://www.lacomarca.com.mx/catalogo?categoria=" + encodeURIComponent(category);
        const image = esc(c.image_url || "https://www.lacomarca.com.mx/placeholder.svg");
        const details = [c.card_number, c.condition].filter(Boolean).map(esc).join(" · ");
        return `<td class="product-cell" width="50%" valign="top" style="padding:10px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#fffdf8;border:1px solid #eadfce;border-radius:12px;overflow:hidden"><tr><td align="center" style="padding:14px 14px 8px"><a href="${url}" style="text-decoration:none"><img src="${image}" alt="${esc(c.name)}" width="220" style="display:block;width:100%;max-width:220px;height:210px;object-fit:contain;border-radius:8px"></a></td></tr><tr><td style="padding:4px 16px 18px"><div style="font: bold 15px Arial,sans-serif;line-height:1.4;color:#29201b">${esc(c.name)}</div><div style="font:12px Arial,sans-serif;color:#897b6c;padding-top:5px">${details || "&nbsp;"}</div><div style="font:bold 18px Georgia,serif;color:#8b2635;padding-top:10px">$ ${Number(c.price).toLocaleString("es-MX")} MXN</div><div style="padding-top:12px"><a href="${url}" style="display:inline-block;background:#8b2635;color:#fff;text-decoration:none;font:bold 11px Arial,sans-serif;letter-spacing:1px;padding:10px 14px;border-radius:20px">VER PRODUCTO</a></div></td></tr></table></td>`;
      });
      if (cells.length === 1) cells.push('<td class="product-cell" width="50%" style="padding:10px"></td>');
      rows.push(`<tr>${cells.join("")}</tr>`);
    }
    return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>La Comarca · Selección para descubrir</title><style>body{margin:0;padding:0;background:#f1eee8}table{border-spacing:0}img{border:0}.product-cell{width:50%}@media only screen and (max-width:600px){.mail-shell{width:100%!important}.product-cell{display:block!important;width:100%!important;padding:8px 14px!important}.product-cell table{width:100%!important}.hero-title{font-size:30px!important}}</style></head><body style="margin:0;padding:0;background:#f1eee8;font-family:Arial,sans-serif;color:#29201b"><div style="display:none;font-size:1px;color:#f1eee8;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden">Una selección de productos disponibles en La Comarca.</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1eee8"><tr><td align="center" style="padding:28px 12px"><table role="presentation" class="mail-shell" width="640" cellspacing="0" cellpadding="0" style="width:640px;max-width:640px;background:#fbf8f1;border:1px solid #e7ddcf;border-radius:18px;overflow:hidden"><tr><td align="center" style="padding:34px 24px 30px;background:#281b20;background-image:linear-gradient(135deg,#281b20,#48232c)"><div style="font: bold 11px Arial,sans-serif;letter-spacing:4px;color:#d8b879">TCG · JUEGOS · COLECCIONISMO</div><div class="hero-title" style="font: bold 38px Georgia,serif;letter-spacing:2px;color:#f6e9d0;padding-top:12px">LA COMARCA</div><div style="width:54px;height:2px;background:#c9a66b;margin:17px auto 0"></div><div style="font:italic 14px Georgia,serif;color:#e8d5bd;padding-top:14px">Un mundo de coleccionismo por descubrir</div></td></tr><tr><td align="center" style="padding:34px 28px 18px"><div style="font:bold 10px Arial,sans-serif;letter-spacing:3px;color:#a17a49">SELECCIÓN DE LA TIENDA</div><h1 style="font:bold 28px Georgia,serif;color:#39252a;margin:10px 0 8px">Piezas para tu colección</h1><p style="font:15px/1.6 Arial,sans-serif;color:#75695d;margin:0">Descubre nuestra selección de <strong style="color:#8b2635">${esc(categoryName)}</strong>, disponibles ahora en La Comarca.</p></td></tr><tr><td style="padding:8px 14px 18px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0">${rows.join("")}</table></td></tr><tr><td align="center" style="padding:12px 24px 36px"><a href="https://www.lacomarca.com.mx/catalogo" style="display:inline-block;background:#8b2635;color:#fff;text-decoration:none;font:bold 12px Arial,sans-serif;letter-spacing:1.5px;padding:16px 30px;border-radius:28px">EXPLORAR EL CATÁLOGO</a><p style="font:12px Arial,sans-serif;color:#8b7d6e;margin:16px 0 0">Encuentra tu próxima pieza favorita.</p></td></tr><tr><td align="center" style="padding:25px 20px;background:#281b20;color:#e9ddcb"><div style="font:bold 18px Georgia,serif;letter-spacing:1px;color:#f4e6cd">LA COMARCA</div><div style="font:12px Arial,sans-serif;color:#cdbb9e;padding-top:8px">LaComarca.com.mx · Envíos a todo México por Mexpost y FedEx</div><div style="font:12px Arial,sans-serif;padding-top:12px"><a href="https://www.facebook.com/ComarcaTCG" style="color:#e2c58e;text-decoration:none">Facebook</a><span style="color:#806b60"> &nbsp;·&nbsp; </span><a href="https://www.instagram.com/LaComarcaTCG/" style="color:#e2c58e;text-decoration:none">Instagram</a></div><div style="font:11px Arial,sans-serif;color:#a99583;padding-top:16px"><a href="{{unsubscribe_url}}" style="color:#e2c58e;text-decoration:underline">Cancelar suscripción</a></div></td></tr></table></td></tr></table></body></html>`;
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
      {!selection.length ? <div className="empty" style={{ padding: 42, marginTop: 16 }}>Genera una selección para visualizar las cartas del próximo correo.</div> : <div style={{ background: "#fbf8f1", color: "#29201b", border: "1px solid #e7ddcf", borderRadius: 18, padding: 18, marginTop: 16, maxWidth: 680, marginInline: "auto" }}>
        <div style={{ textAlign: "center", background: "linear-gradient(135deg,#281b20,#48232c)", color: "#f6e9d0", padding: "28px 18px", borderRadius: 12 }}>
          <div style={{ fontSize: 10, letterSpacing: 3, color: "#d8b879" }}>TCG · JUEGOS · COLECCIONISMO</div>
          <div style={{ fontFamily: "Georgia,serif", fontSize: 32, fontWeight: 700, letterSpacing: 2, marginTop: 10 }}>LA COMARCA</div>
          <div style={{ width: 54, height: 2, background: "#c9a66b", margin: "15px auto 0" }} />
          <div style={{ fontFamily: "Georgia,serif", fontStyle: "italic", color: "#e8d5bd", fontSize: 13, marginTop: 12 }}>Un mundo de coleccionismo por descubrir</div>
        </div>
        <div style={{ textAlign: "center", padding: "28px 12px 18px" }}>
          <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: 3, color: "#a17a49" }}>SELECCIÓN DE LA TIENDA</div>
          <h2 style={{ color: "#39252a", fontFamily: "Georgia,serif", margin: "10px 0 8px" }}>Piezas para tu colección</h2>
          <p style={{ color: "#75695d", margin: 0 }}>Descubre nuestra selección de {categories.find(c => c.id === categoryId)?.name || "todas las categorías"}, disponibles ahora en La Comarca.</p>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 12 }}>
          {selection.map(card => <a key={card.id} href={`/catalogo?categoria=${encodeURIComponent(card.categories?.[0]?.name || "")}`} style={{ minWidth: 0, color: "#29201b", textDecoration: "none", background: "#fffdf8", border: "1px solid #eadfce", borderRadius: 12, padding: 12 }}>
            <div style={{ display: "flex", justifyContent: "center", alignItems: "center", background: "#f3eee5", borderRadius: 8, padding: 8, minHeight: 180 }}>
              <img src={card.image_url || "/placeholder.svg"} alt={card.name} style={{ width: "100%", height: 180, objectFit: "contain" }} />
            </div>
            <b style={{ display: "block", marginTop: 10, lineHeight: 1.4 }}>{card.name}</b>
            <small style={{ display: "block", color: "#897b6c", marginTop: 5 }}>{[card.card_number, card.condition].filter(Boolean).join(" · ")}</small>
            <strong style={{ display: "block", color: "#8b2635", fontFamily: "Georgia,serif", fontSize: 18, marginTop: 9 }}>${Number(card.price).toLocaleString("es-MX")} MXN</strong>
            <span style={{ display: "inline-block", background: "#8b2635", color: "#fff", borderRadius: 20, padding: "8px 12px", fontSize: 10, fontWeight: 700, letterSpacing: 1, marginTop: 10 }}>VER PRODUCTO</span>
          </a>)}
        </div>
        <div style={{ textAlign: "center", padding: "26px 12px 12px" }}>
          <span style={{ display: "inline-block", background: "#8b2635", color: "#fff", padding: "14px 25px", borderRadius: 26, fontWeight: 700, letterSpacing: 1 }}>EXPLORAR EL CATÁLOGO</span>
        </div>
        <div style={{ textAlign: "center", background: "#281b20", color: "#e9ddcb", padding: 18, borderRadius: 10, marginTop: 14, fontSize: 12 }}>
          <b style={{ fontFamily: "Georgia,serif", fontSize: 17, color: "#f4e6cd" }}>LA COMARCA</b>
          <div style={{ color: "#cdbb9e", marginTop: 7 }}>LaComarca.com.mx · Envíos a todo México por Mexpost y FedEx</div>
          <div style={{ marginTop: 9, color: "#e2c58e" }}>Facebook · Instagram</div>
        </div>
      </div>}
    </section>
    <section className="panel"><h2 style={{ marginTop: 0 }}>Estado de la automatización</h2><p className="muted">La selección aleatoria y la plantilla HTML ya pueden probarse en PRE. El envío real y la programación quedan bloqueados hasta configurar un proveedor de correo, verificar el remitente y habilitar una lista de destinatarios con consentimiento. Esta pantalla no envía correos ni guarda campañas todavía.</p><div className="notice">Sin envíos automáticos · Sin cambios en Supabase de producción</div></section>
  </main></>;
}
