"use client";
import {useEffect,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {supabaseBrowser} from "../lib/supabase";
import {trackEvent} from "../lib/analytics";
type Card={id:string,name:string,card_number:string|null,rarity:string|null,language:string,condition:string,image_url:string|null,price:number,stock:number,set_id:string|null,category_id:string|null,sets?:{id:string,name:string}[]|null};
type CartItem={card:Card,qty:number}; type Category={id:string,name:string}; type ShippingKey="mexpost"|"fedex"|"pickup";
const normalize=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
const HIDDEN_RANDOM_PRODUCTS=new Set(["producto al azar","producto al azar 1","producto al azar 2"]);
// Quote PostgREST filter literals and escape LIKE metacharacters supplied by visitors.
function escapeSearchTerm(value:string){return value.replace(/\\/g,"\\\\").replace(/[%_]/g,"\\$&");}
function filterLiteral(value:string){return `"${value.replace(/\\/g,"\\\\").replace(/"/g,'\\"')}"`;}

function modelismoFallback(src:string,alt:string){
  const id=src.match(/lc-000(\d+)\.jpg(?:\?.*)?$/i)?.[1];
  const specs:Record<string,{title:string,subtitle:string,color:string,kind:"paint"|"bottle"|"marker"|"set"}>= {
    "300":{title:"PLASTIC WELDER",subtitle:"PLASTIC CEMENT EXTRA THIN · 15 ml",color:"#e7e5dc",kind:"bottle"},
    "301":{title:"PLASTIC CEMENT",subtitle:"15 ml · GP506",color:"#e5e3d9",kind:"bottle"},
    "302":{title:"PLASTIC CEMENT",subtitle:"EXTRA THIN · 15 ml · GP509",color:"#dfddd4",kind:"bottle"},
    "303":{title:"RONIN",subtitle:"BLUE GLUE · 15 ml",color:"#3d6ea6",kind:"bottle"},
    "304":{title:"FX LINE",subtitle:"PANEL LINE · DARK BROWN",color:"#5a4030",kind:"paint"},
    "305":{title:"FX LINE",subtitle:"PANEL LINE · BLACK",color:"#26282b",kind:"paint"},
    "306":{title:"FX LINE",subtitle:"PANEL LINE · WHITE",color:"#deded8",kind:"paint"},
    "307":{title:"FX LINE",subtitle:"WEATHER FX · EARTH FX",color:"#826544",kind:"paint"},
    "308":{title:"FX LINE",subtitle:"WEATHER FX · DUST FX",color:"#b79c75",kind:"paint"},
    "309":{title:"FX LINE",subtitle:"PANEL LINE · DARK GREY",color:"#555a60",kind:"paint"},
    "310":{title:"FX LINE",subtitle:"PANEL LINE · MEDIUM GREY",color:"#8a8d90",kind:"paint"},
    "311":{title:"RONIN SHADES",subtitle:"BLACK",color:"#252628",kind:"paint"},
    "312":{title:"RONIN SHADES",subtitle:"BLUE",color:"#436f9f",kind:"paint"},
    "313":{title:"RONIN SHADES",subtitle:"ORANGE",color:"#c86f30",kind:"paint"},
    "314":{title:"RONIN SHADES",subtitle:"RED",color:"#a23d37",kind:"paint"},
    "315":{title:"RONIN SHADES",subtitle:"PURPLE",color:"#6a5287",kind:"paint"},
    "316":{title:"RONIN SHADES",subtitle:"YELLOW",color:"#d6b43b",kind:"paint"},
    "317":{title:"RONIN SHADES",subtitle:"GREEN",color:"#438052",kind:"paint"},
    "318":{title:"RONIN SHADES",subtitle:"BROWN",color:"#795842",kind:"paint"},
    "319":{title:"RONIN SHADES",subtitle:"DARK BROWN",color:"#5b3c2d",kind:"paint"},
    "320":{title:"RONIN SHADES",subtitle:"RAW SIENNA",color:"#9b6a47",kind:"paint"},
    "321":{title:"RONIN SHADES",subtitle:"FLESH SHADE",color:"#bd8b70",kind:"paint"},
    "322":{title:"RONIN SHADES",subtitle:"OLIVE GREEN",color:"#65754d",kind:"paint"},
    "323":{title:"RONIN SHADES",subtitle:"GREY",color:"#7c7f81",kind:"paint"},
    "324":{title:"RONIN SHADES",subtitle:"DARK GREY",color:"#4d5053",kind:"paint"},
    "325":{title:"RONIN SHADES",subtitle:"BLUE GREY",color:"#6b7b8d",kind:"paint"},
    "326":{title:"RONIN SHADES",subtitle:"RUST",color:"#955039",kind:"paint"},
    "327":{title:"RONIN WASH",subtitle:"WHITE",color:"#e2e1da",kind:"paint"},
    "328":{title:"RONIN WASH",subtitle:"GREY",color:"#7a7d80",kind:"paint"},
    "329":{title:"RONIN WASH",subtitle:"RAW UMBER",color:"#6b4934",kind:"paint"},
    "330":{title:"RONIN WASH",subtitle:"RED",color:"#913a34",kind:"paint"},
    "331":{title:"RONIN WASH",subtitle:"GREEN",color:"#416749",kind:"paint"},
    "332":{title:"RONIN WASH",subtitle:"BLUE",color:"#43617f",kind:"paint"},
    "333":{title:"RONIN WASH",subtitle:"PURPLE",color:"#685177",kind:"paint"},
    "334":{title:"RONIN WASH",subtitle:"ORANGE",color:"#b96b31",kind:"paint"},
    "335":{title:"RONIN WASH",subtitle:"LIGHT RUST",color:"#a65e45",kind:"paint"},
    "336":{title:"RONIN WASH",subtitle:"DUST",color:"#b39a73",kind:"paint"},
    "337":{title:"MOSHI MODEL",subtitle:"GLUE PEN · MS-057 · 3.0 mm",color:"#e8e7e0",kind:"marker"},
    "338":{title:"MOSHI TOOL",subtitle:"MS047 · 3.0 mm",color:"#d7d6cf",kind:"marker"},
    "339":{title:"MOSHI TOOL",subtitle:"MODEL MARKER · SET 5 COLORES",color:"#d0cfca",kind:"set"},
    "340":{title:"METALLIC BRUSH PEN",subtitle:"DORADO",color:"#d6a72f",kind:"marker"},
    "341":{title:"METALLIC BRUSH PEN",subtitle:"PLATEADO",color:"#bbc1c7",kind:"marker"},
    "342":{title:"DEMEI CHROME",subtitle:"PAINT MARKER · 2 mm · PLATEADO",color:"#afb7bf",kind:"marker"},
    "343":{title:"DEMEI CHROME",subtitle:"PAINT MARKER · 2 mm · GOLD",color:"#d3a128",kind:"marker"},
    "344":{title:"DEMEI",subtitle:"PAINT MARKER · WHITE · 1 mm",color:"#efeee8",kind:"marker"},
    "345":{title:"RONIN ACRYLICS",subtitle:"BASIC COLOR SET · 6 COLORES",color:"#aeb0aa",kind:"set"}
  };
  const s=id?specs[id]:undefined;
  const isRandom=/^Producto al azar/i.test(alt);
  if(!s&&!isRandom)return null;
  const esc=(v:string)=>v.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const safe=s||{title:"MODELISMO",subtitle:"PRODUCTO DE MODELISMO",color:"#8c948d",kind:"set" as const};
  const shade=(hex:string,delta:number)=>{const n=parseInt(hex.replace("#",""),16);const r=Math.max(0,Math.min(255,(n>>16)+delta)),g=Math.max(0,Math.min(255,((n>>8)&255)+delta)),b=Math.max(0,Math.min(255,(n&255)+delta));return `rgb(${r},${g},${b})`};
  const paintMiniature=`<g transform="translate(355 111)"><ellipse cx="88" cy="219" rx="74" ry="13" fill="#bdb9b0" opacity=".46"/><path d="M54 202 L58 160 L50 136 L59 108 L72 102 L73 79 L87 69 L101 79 L102 102 L115 108 L124 136 L116 160 L120 202 Z" fill="${safe.color}" stroke="#2b2d2f" stroke-width="3"/><path d="M73 103 Q87 90 101 103 L100 125 Q87 132 74 125Z" fill="${shade(safe.color,-34)}"/><path d="M55 112 L38 125 L46 139 L63 129 M119 112 L136 125 L128 139 L111 129" fill="${safe.color}" stroke="#2b2d2f" stroke-width="3"/><path d="M74 79 L87 64 L101 79 L100 96 L74 96Z" fill="#52565a" stroke="#25282a" stroke-width="3"/><path d="M82 68 L82 57 L92 57 L92 68" fill="#8f9294"/><path d="M72 144 L64 201 M102 144 L110 201" stroke="#24272a" stroke-width="8" stroke-linecap="round"/><path d="M64 201 L55 218 L76 218 L82 202 M110 201 L100 218 L121 218 L118 201" fill="#303337"/><path d="M78 139 Q88 150 98 139" fill="none" stroke="#c9c7c0" stroke-width="3" opacity=".7"/></g>`;
  const bottle=`<g transform="translate(74 103)"><ellipse cx="124" cy="255" rx="97" ry="17" fill="#aaa79f" opacity=".35"/><rect x="53" y="18" width="142" height="39" rx="12" fill="#24272a"/><rect x="71" y="52" width="106" height="31" rx="9" fill="#d9d7cf" stroke="#a3a19a"/><path d="M58 78 Q50 88 50 103 L46 225 Q46 245 66 250 L182 250 Q202 245 202 225 L198 103 Q198 88 190 78Z" fill="#f3f1ea" stroke="#b7b4ac" stroke-width="3"/><rect x="67" y="117" width="114" height="95" rx="10" fill="${safe.color}"/><rect x="72" y="122" width="104" height="18" rx="5" fill="#202327" opacity=".9"/><text x="124" y="136" text-anchor="middle" font-family="Arial,sans-serif" font-size="10" font-weight="700" letter-spacing="1.6" fill="#fff">${esc(safe.title)}</text><text x="124" y="158" text-anchor="middle" font-family="Arial,sans-serif" font-size="8.4" fill="#fff">${esc(safe.subtitle).slice(0,34)}</text><rect x="82" y="173" width="84" height="26" rx="7" fill="#fff" opacity=".82"/><text x="124" y="190" text-anchor="middle" font-family="Arial,sans-serif" font-size="8.5" font-weight="700" fill="#383a3d">15–20 ml · MODELISMO</text></g>`;
  const marker=`<g transform="translate(65 126)"><ellipse cx="195" cy="162" rx="158" ry="17" fill="#aaa79f" opacity=".35"/><rect x="42" y="70" width="305" height="73" rx="33" fill="#222529"/><rect x="64" y="77" width="210" height="59" rx="11" fill="${safe.color}"/><rect x="278" y="70" width="68" height="73" rx="27" fill="#d8d6ce"/><path d="M42 88 L5 106 L42 124Z" fill="#b8b6ae" stroke="#6f6e69"/><rect x="92" y="89" width="130" height="34" rx="8" fill="#181a1d" opacity=".92"/><text x="157" y="104" text-anchor="middle" font-family="Arial,sans-serif" font-size="10" font-weight="800" letter-spacing="1.1" fill="#fff">${esc(safe.title).slice(0,20)}</text><text x="157" y="116" text-anchor="middle" font-family="Arial,sans-serif" font-size="8.4" fill="#ddd">${esc(safe.subtitle).slice(0,29)}</text></g>`;
  const setArt=`<g transform="translate(45 102)"><ellipse cx="182" cy="252" rx="155" ry="17" fill="#aaa79f" opacity=".34"/>${[0,1,2,3,4,5].map((i)=>{const cols=["#d4453f","#e2b83f","#4f8d55","#4677a8","#875fa0","#86705a"];return `<g transform="translate(${i*58} ${i%2?12:0})"><rect x="16" y="24" width="46" height="18" rx="6" fill="#202326"/><rect x="10" y="39" width="58" height="68" rx="12" fill="#f0eee7" stroke="#b6b3ab"/><rect x="15" y="57" width="48" height="33" rx="7" fill="${cols[i]}"/></g>`}).join("")}</g>`;
  const art=safe.kind==="paint"?`${bottle}${paintMiniature}`:safe.kind==="marker"?marker:safe.kind==="set"?`${setArt}${paintMiniature}`:bottle;
  const tag=safe.kind==="paint"?"COLOR + MINIATURA":safe.kind==="marker"?"HERRAMIENTA DE PRECISIÓN":safe.kind==="set"?"SET DE COLORES":"ADHESIVO / MEDIUM";
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="560" height="420" viewBox="0 0 560 420"><defs><linearGradient id="bg" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#faf9f6"/><stop offset="1" stop-color="#e9e6df"/></linearGradient><radialGradient id="glow"><stop offset="0" stop-color="#fff" stop-opacity=".82"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="560" height="420" rx="18" fill="url(#bg)"/><circle cx="420" cy="72" r="165" fill="url(#glow)"/><path d="M24 340 H536" stroke="#d1cec6" stroke-width="1"/><text x="32" y="39" font-family="Arial,sans-serif" font-size="11" font-weight="700" letter-spacing="2.8" fill="#6b6b67">LA COMARCA · MODELISMO</text><text x="528" y="39" text-anchor="end" font-family="Arial,sans-serif" font-size="10" font-weight="700" letter-spacing="1.8" fill="#8a8882">${tag}</text>${art}<g transform="translate(32 355)"><text x="0" y="0" font-family="Arial,sans-serif" font-size="14" font-weight="800" fill="#24272a">${esc(safe.title)}</text><text x="0" y="20" font-family="Arial,sans-serif" font-size="10.5" fill="#61615d">${esc(safe.subtitle).slice(0,60)}</text></g></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}
function catalogImageSrc(src:string,alt:string){if(/^Producto al azar/i.test(alt))return editorialFallback(alt);const fallback=modelismoFallback(src,alt);if(fallback)return fallback;const m=src.match(/^https:\/\/images\.pokemontcg\.io\/([^/]+)\/([^/]+)\.png$/);if(!m)return src;const [,setId,number]=m;if(["me2pt5","me3","me5"].includes(setId))return `https://images.scrydex.com/pokemon/${setId}-${number}/small`;return src;}
function editorialFallback(alt:string){
 const palettes=[["#0d1b2a","#4c9be8"],["#171126","#8b5cf6"],["#10231b","#4caf78"]];
 const hash=[...alt].reduce((a,c)=>a+c.charCodeAt(0),0),[bg,accent]=palettes[hash%palettes.length];
 const svg=[
  '<svg xmlns="http://www.w3.org/2000/svg" width="560" height="420" viewBox="0 0 560 420">',
  '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="'+bg+'"/><stop offset="1" stop-color="#070b12"/></linearGradient><radialGradient id="glow"><stop stop-color="'+accent+'" stop-opacity=".5"/><stop offset="1" stop-color="'+accent+'" stop-opacity="0"/></radialGradient></defs>',
  '<rect width="560" height="420" rx="18" fill="url(#bg)"/><circle cx="420" cy="145" r="190" fill="url(#glow)"/>',
  '<text x="30" y="38" font-family="Arial" font-size="10" font-weight="700" letter-spacing="2.5" fill="#dce9f5">LA COMARCA · COLECCIONISMO</text>',
  '<g transform="translate(162 62)"><path d="M0 35L185 0L235 28L48 64Z" fill="#1b2532" stroke="'+accent+'" stroke-width="2"/><path d="M0 35L48 64V286L0 255Z" fill="#111923" stroke="'+accent+'" stroke-width="2"/><path d="M48 64L235 28V250L48 286Z" fill="#182331" stroke="'+accent+'" stroke-width="2"/><path d="M62 86L218 55V226L62 254Z" fill="#0c141d"/><circle cx="140" cy="151" r="62" fill="'+accent+'" opacity=".12"/><text x="140" y="172" text-anchor="middle" font-family="Arial" font-size="92" font-weight="900" fill="#f8f1d5">?</text><text x="140" y="205" text-anchor="middle" font-family="Arial" font-size="17" font-weight="900" fill="#fff">PRODUCTO</text><text x="140" y="226" text-anchor="middle" font-family="Arial" font-size="17" font-weight="900" fill="#fff">AL AZAR</text><text x="140" y="245" text-anchor="middle" font-family="Arial" font-size="8" font-weight="700" letter-spacing="1.3" fill="#f4c95d">COLECCIONA · JUEGA · DESCUBRE</text></g>',
  '<ellipse cx="280" cy="354" rx="145" ry="15" fill="#000" opacity=".45"/><text x="30" y="389" font-family="Arial" font-size="10" letter-spacing="1.8" fill="#cbd7e3">IMAGEN DE CATÁLOGO · PRODUCTO SORPRESA</text></svg>'
 ].join("");
 return "data:image/svg+xml;charset=UTF-8,"+encodeURIComponent(svg);
}
function CatalogImage(props: { src: string; alt: string; onOpen: (src: string, alt: string) => void }) { const { src, alt, onOpen } = props; const clean=src||"";const resolved=catalogImageSrc(clean,alt);const useEditorial=!clean||clean==="/placeholder.svg"||/^Producto al azar/i.test(alt);const finalSrc=useEditorial?editorialFallback(alt):resolved;return <button type="button" className="cardImage imageZoomTrigger" onClick={()=>onOpen(finalSrc,alt)} aria-label={`Ampliar imagen de ${alt}`} title="Clic para ampliar"><img src={finalSrc} alt={alt}/><span className="imageZoomHint">⌕ Ampliar</span></button>;}
function CartThumb({card}:{card:Card}){return <div className="cartThumb"><img src={catalogImageSrc(card.image_url||"/placeholder.svg",card.name)} alt={card.name}/></div>;}
function categoryIcon(name:string){const n=normalize(name);if(/pokemon|pok[eé]mon/.test(n))return "◉";if(/magic/.test(n))return "✦";if(/yu.?gi/.test(n))return "◇";if(/one piece/.test(n))return "☠";if(/lorcana/.test(n))return "✧";if(/dungeons|dragons|rol/.test(n))return "⌘";if(/gundam/.test(n))return "✥";if(/heroclix/.test(n))return "♟";if(/miniatura/.test(n))return "♜";if(/modelismo/.test(n))return "⚒";if(/weiss/.test(n))return "⚜";if(/hololive/.test(n))return "▶";if(/riftbound/.test(n))return "◈";if(/juegos de mesa/.test(n))return "⚄";if(/accesorios/.test(n))return "⬡";if(/coleccionables/.test(n))return "☆";if(/ropa/.test(n))return "♧";return "✧";}
export default function Catalog(){const PAGE_SIZE=48;const [viewMode,setViewMode]=useState<"grid"|"list"|"text">("grid"),[expandedTextId,setExpandedTextId]=useState<string|null>(null);const [cards,setCards]=useState<Card[]>([]),[viewer,setViewer]=useState<{src:string,alt:string}|null>(null),[viewerZoom,setViewerZoom]=useState(false),[q,setQ]=useState(""),[set,setSet]=useState(""),[sortBy,setSortBy]=useState("name-asc"),[category,setCategory]=useState(""),[sets,setSets]=useState<any[]>([]),[categories,setCategories]=useState<Category[]>([]),[cart,setCart]=useState<CartItem[]>([]),[open,setOpen]=useState(false),[loading,setLoading]=useState(true),[loadingMore,setLoadingMore]=useState(false),[metadataLoaded,setMetadataLoaded]=useState(false),[hasMore,setHasMore]=useState(false),[nextOffset,setNextOffset]=useState(0),[refreshKey,setRefreshKey]=useState(0),[error,setError]=useState(""),[user,setUser]=useState<any>(null);const sb=supabaseBrowser();const router=useRouter();const requestId=useRef(0),loadingMoreRef=useRef(false),queryReadyRef=useRef(false),querySignatureRef=useRef("");const querySignature=JSON.stringify([q,set,sortBy,category,refreshKey,metadataLoaded]);if(querySignatureRef.current!==querySignature){querySignatureRef.current=querySignature;requestId.current+=1;queryReadyRef.current=false;loadingMoreRef.current=false;}useEffect(()=>{let active=true;(async()=>{try{const [catResult,setResult,userResult]=await Promise.all([sb.from("categories").select("id,name").order("name"),sb.from("sets").select("id,name").order("name"),sb.auth.getUser()]);if(catResult.error)throw catResult.error;if(setResult.error)throw setResult.error;if(!active)return;const loadedCategories=(catResult.data||[]) as Category[];setCategories(loadedCategories);setSets(setResult.data||[]);setUser(userResult.data.user||null);const requestedCategory=new URLSearchParams(window.location.search).get("categoria");if(requestedCategory){const match=loadedCategories.find(c=>normalize(c.name)===normalize(requestedCategory));if(match)setCategory(match.id)}}catch(err:any){if(active)setError(err?.message||String(err))}finally{if(active)setMetadataLoaded(true)}})();return()=>{active=false}},[]);useEffect(()=>{if(!viewer)return;const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape"){setViewer(null);setViewerZoom(false)}};window.addEventListener("keydown",onKey);return()=>window.removeEventListener("keydown",onKey)},[viewer]);
function buildCardsQuery(){let query=sb.from("cards").select("id,name,card_number,rarity,language,condition,image_url,price,stock,set_id,category_id,sets(id,name)").eq("published",true).gt("stock",0);if(category)query=query.eq("category_id",category);if(set)query=query.eq("set_id",set);const term=q.trim();if(term){const pattern=filterLiteral(`%${escapeSearchTerm(term)}%`);query=query.or(`name.ilike.${pattern},card_number.ilike.${pattern},rarity.ilike.${pattern}`);}if(sortBy==="name-desc")query=query.order("name",{ascending:false});else if(sortBy==="price-asc")query=query.order("price",{ascending:true}).order("name").order("id");else if(sortBy==="price-desc")query=query.order("price",{ascending:false}).order("name").order("id");else query=query.order("name",{ascending:true}).order("id");if(sortBy==="name-desc")query=query.order("id");return query;}
useEffect(()=>{if(!metadataLoaded)return;let active=true;const current=++requestId.current;queryReadyRef.current=false;loadingMoreRef.current=false;setLoading(true);setLoadingMore(false);setHasMore(false);setError("");const timer=window.setTimeout(async()=>{try{const {data,error}=await buildCardsQuery().range(0,PAGE_SIZE-1);if(error)throw error;if(!active||current!==requestId.current)return;const rows=data||[];const page=rows.filter((x:any)=>!HIDDEN_RANDOM_PRODUCTS.has(String(x.name||"").trim().toLowerCase())) as Card[];setCards(page);setNextOffset(rows.length);setHasMore(rows.length===PAGE_SIZE);queryReadyRef.current=true}catch(err:any){if(active&&current===requestId.current){setError(err?.message||String(err));setCards([]);setNextOffset(0);queryReadyRef.current=true}}finally{if(active&&current===requestId.current)setLoading(false)}},q.trim()?250:0);return()=>{active=false;window.clearTimeout(timer)}},[q,set,sortBy,category,refreshKey,metadataLoaded]);async function loadMore(){if(!queryReadyRef.current||loadingMoreRef.current||!hasMore||loading)return;const current=requestId.current,offset=nextOffset;loadingMoreRef.current=true;setLoadingMore(true);setError("");try{const {data,error}=await buildCardsQuery().range(offset,offset+PAGE_SIZE-1);if(error)throw error;if(current!==requestId.current)return;const rows=data||[];const page=rows.filter((x:any)=>!HIDDEN_RANDOM_PRODUCTS.has(String(x.name||"").trim().toLowerCase())) as Card[];setCards(old=>[...old,...page]);setNextOffset(offset+rows.length);setHasMore(rows.length===PAGE_SIZE)}catch(err:any){if(current===requestId.current)setError(err?.message||String(err))}finally{if(current===requestId.current){loadingMoreRef.current=false;setLoadingMore(false)}}}const filtered=cards;const sortedFiltered=cards;
useEffect(()=>{const term=q.trim();if(term.length<2)return;const timer=window.setTimeout(()=>{const activeCategory=categories.find(item=>item.id===category);trackEvent("search",{search_term:term,query_length:term.length,results_count:cards.length,results_complete:!hasMore,...(category?{category_id:category}:{}),...(activeCategory?{category_name:activeCategory.name}:{})})},700);return()=>window.clearTimeout(timer)},[q,category,categories,cards.length,hasMore]);function add(c:Card){trackEvent("product_view",{product_id:c.id,category_id:c.category_id});if(!user){window.alert("Necesitas una cuenta de cliente para comprar. Regístrate o inicia sesión para continuar.");router.push('/cuenta');return}trackEvent("add_to_cart",{product_id:c.id,category_id:c.category_id});setCart(old=>{const x=old.find(i=>i.card.id===c.id);if(x)return old.map(i=>i.card.id===c.id?{...i,qty:Math.min(i.qty+1,c.stock)}:i);return [...old,{card:c,qty:1}]})}function updateQty(id:string,qty:number){setCart(old=>old.map(i=>i.card.id===id?{...i,qty:Math.max(1,Math.min(Math.floor(qty)||1,i.card.stock))}:i))}function removeItem(id:string){setCart(old=>old.filter(i=>i.card.id!==id))}const total=cart.reduce((a,i)=>a+Number(i.card.price)*i.qty,0);return <div className="publicStore"><header className="top"><a href="/">← La Comarca</a><b>La Comarca · Catálogo</b><a href="/cuenta">👤 Clientes</a></header><main className="wrap"><section className="panel categoryPanel"><div className="categoryHeader"><div><h2>Comprar por categoría</h2><p className="muted">Elige una línea de productos para explorar su catálogo.</p></div><button className="btn2" onClick={()=>{setCategory("");trackEvent("category_view",{category_name:"Todas"});}}>Ver todo</button></div><div className="categoryGrid">{categories.map(c=><button key={c.id} className={`categoryCard ${category===c.id?"active":""}`} onClick={()=>{setCategory(c.id);trackEvent("category_view",{category_id:c.id,category_name:c.name});}}><span className="categoryIcon" aria-hidden="true">{categoryIcon(c.name)}</span><span className="categoryLabel">{c.name}</span><small>Explorar productos</small></button>)}</div></section><div className="panel catalogControls"><div className="row catalogControlsRow"><div className="search catalogSearch"><label>Buscar producto</label><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Charizard, Pikachu, 151..."/></div><div className="catalogSetFilter"><label>Set</label><select value={set} onChange={e=>setSet(e.target.value)}><option value="">Todos</option>{sets.map((s:any)=><option key={s.id} value={s.id}>{s.name}</option>)}</select></div><div className="catalogSortFilter"><label>Ordenar por</label><select value={sortBy} onChange={e=>setSortBy(e.target.value)}><option value="name-asc">Nombre: A–Z</option><option value="name-desc">Nombre: Z–A</option><option value="price-desc">Precio: mayor a menor</option><option value="price-asc">Precio: menor a mayor</option></select></div><div className="catalogViewToggle" role="group" aria-label="Vista del catálogo"><button type="button" className={viewMode==="grid"?"active":""} aria-pressed={viewMode==="grid"} onClick={()=>setViewMode("grid")}>▦ Cuadrícula</button><button type="button" className={viewMode==="list"?"active":""} aria-pressed={viewMode==="list"} onClick={()=>setViewMode("list")}>☷ Lista</button><button type="button" className={viewMode==="text"?"active":""} aria-pressed={viewMode==="text"} onClick={()=>{setViewMode("text");setExpandedTextId(null)}}>☰ Texto</button></div></div></div>{error&&<div className="panel">{error}</div>}{loading?<div className="empty">Cargando catálogo...</div>:viewMode==="text"?<section className="catalogTextView" aria-label="Catálogo en vista de texto">{sortedFiltered.length>0&&<div className="catalogTextCount">{sortedFiltered.length} producto(s) · Selecciona una fila para ver todos sus detalles</div>}{sortedFiltered.length?sortedFiltered.map(c=>{const expanded=expandedTextId===c.id;const price=new Intl.NumberFormat("es-MX",{style:"currency",currency:"MXN",maximumFractionDigits:0}).format(Number(c.price));return <article className={`catalogTextItem ${expanded?"expanded":""}`} key={c.id}><button type="button" className="catalogTextSummary" aria-expanded={expanded} aria-controls={`catalog-text-details-${c.id}`} onClick={()=>setExpandedTextId(expanded?null:c.id)}><span className="catalogTextChevron" aria-hidden="true">{expanded?"⌄":"›"}</span><span className="catalogTextName">{c.name}</span><span className="catalogTextSet">{c.sets?.[0]?.name||"Sin set"}{c.card_number?` · ${c.card_number}`:""}</span><span className="catalogTextPrice">{price} MXN</span><span className={`catalogTextStock ${c.stock>0?"inStock":"outStock"}`}>{c.stock>0?`${c.stock} disp.`:"Agotado"}</span></button>{expanded&&<div className="catalogTextDetails" id={`catalog-text-details-${c.id}`}><div className="catalogTextImage"><CatalogImage src={c.image_url||"/placeholder.svg"} alt={c.name} onOpen={(src,alt)=>{setViewer({src,alt});setViewerZoom(false)}}/></div><div className="catalogTextFields"><div><small>Set / edición</small><b>{c.sets?.[0]?.name||"Sin especificar"}</b></div><div><small>Número</small><b>{c.card_number||"—"}</b></div><div><small>Rareza</small><b>{c.rarity||"—"}</b></div><div><small>Idioma</small><b>{c.language||"—"}</b></div><div><small>Condición</small><b>{c.condition||"—"}</b></div><div><small>Disponibilidad</small><b>{c.stock} unidad(es)</b></div><div className="catalogTextDetailPrice"><small>Precio</small><b>{price} MXN</b></div><button className="btn catalogTextAdd" type="button" onClick={()=>add(c)}>Agregar al carrito</button></div></div>}</article>}):<div className="empty">No hay productos disponibles en esta categoría.</div>}</section>:<div className={`grid ${viewMode==="list"?"catalogListView":""}`}>{sortedFiltered.length?sortedFiltered.map(c=><article className={`card ${viewMode==="list"?"catalogListCard":""}`} key={c.id}><CatalogImage src={c.image_url||"/placeholder.svg"} alt={c.name} onOpen={(src,alt)=>{setViewer({src,alt});setViewerZoom(false)}}/><div className="info"><b>{c.name}</b><div className="muted">{c.sets?.[0]?.name||""} · {c.card_number||""}</div><div className="muted">{c.rarity||""} · {c.language} · {c.condition}</div><div className="price">{new Intl.NumberFormat("es-MX",{style:"currency",currency:"MXN",maximumFractionDigits:0}).format(Number(c.price))} <small style={{fontSize:"0.62em",fontWeight:600}}>MXN</small></div><div className="stock">{c.stock} disponible(s)</div><button className="btn" style={{width:"100%",marginTop:10}} onClick={()=>add(c)}>Agregar al carrito</button></div></article>):<div className="empty">No hay productos disponibles en esta categoría.</div>}</div>}{!loading&&hasMore&&<div className="catalogLoadMore"><button className="btn2" type="button" onClick={loadMore} disabled={loadingMore}>{loadingMore?"Cargando...":"Cargar más productos"}</button></div>}
<style>{`
.catalogLoadMore{display:flex;justify-content:center;padding:22px 0 8px}.catalogViewToggle{display:flex;gap:6px;align-items:end;flex-wrap:nowrap}
.catalogViewToggle button{border:1px solid rgba(240,180,91,.35);background:#111a27;color:#d6dce5;border-radius:8px;padding:9px 12px;font-size:12px;cursor:pointer;white-space:nowrap}
.catalogViewToggle button.active{background:#e6a84f;color:#17120b;border-color:#e6a84f;font-weight:700}
.catalogListView{display:flex;flex-direction:column;gap:10px}
.catalogListCard{display:grid;grid-template-columns:116px minmax(0,1fr);align-items:stretch;min-height:126px}
.catalogListCard .cardImage{width:116px;height:100%;min-height:126px;max-height:150px;overflow:hidden}
.catalogListCard .cardImage img{width:100%;height:100%;object-fit:contain}
.catalogListCard .info{display:grid;grid-template-columns:minmax(0,1fr) auto;align-content:center;align-items:center;column-gap:16px;row-gap:5px;padding:12px 16px}
.catalogListCard .info>b,.catalogListCard .info>.muted{grid-column:1}
.catalogListCard .info>.price,.catalogListCard .info>.stock{grid-column:2;grid-row:auto;text-align:right;white-space:nowrap}
.catalogListCard .info>.btn{grid-column:2;grid-row:1 / span 3;align-self:center;width:auto!important;margin:0!important;min-width:150px}
@media(max-width:650px){
 .catalogViewToggle{width:100%;justify-content:flex-end}
 .catalogListCard{grid-template-columns:88px minmax(0,1fr);min-height:112px}
 .catalogListCard .cardImage{width:88px;min-height:112px}
 .catalogListCard .info{grid-template-columns:minmax(0,1fr) auto;gap:4px 8px;padding:9px}
 .catalogListCard .info>.btn{grid-column:1 / -1;grid-row:auto;width:100%!important;min-width:0;margin-top:5px!important}
 .catalogListCard .info>.price,.catalogListCard .info>.stock{grid-column:2;text-align:right}
}
/* Catálogo: módulo de categorías refinado y filtros responsive, sin alterar la lógica de compra. */
.publicStore .categoryPanel{
  position:relative;isolation:isolate;overflow:hidden;
  padding:24px;
  border:1px solid rgba(196,148,79,.72);
  border-radius:22px;
  background:
    radial-gradient(ellipse at 88% 100%,rgba(37,82,122,.24),transparent 38%),
    radial-gradient(ellipse at 8% 0%,rgba(40,91,137,.18),transparent 44%),
    linear-gradient(145deg,#122337 0%,#0b1725 62%,#0a1420 100%);
  box-shadow:0 14px 34px rgba(0,0,0,.28),inset 0 1px rgba(255,255,255,.045);
}
.publicStore .categoryPanel:after{
  content:"";position:absolute;z-index:-1;pointer-events:none;right:-30px;bottom:-70px;
  width:310px;height:190px;opacity:.16;
  background:radial-gradient(ellipse at bottom,rgba(107,153,190,.45),transparent 68%);
}
.publicStore .categoryPanel .categoryHeader{align-items:center;margin-bottom:18px}
.publicStore .categoryPanel .categoryHeader h2{
  color:#f5dfb4;font-family:'Cinzel',Georgia,serif;letter-spacing:.015em;
}
.publicStore .categoryPanel .categoryHeader .btn2{
  flex:0 0 auto;border-color:rgba(211,166,99,.72);border-radius:999px;
  padding:10px 20px;background:linear-gradient(180deg,#17283a,#0d1b2a);
  color:#f4d9a7;font-weight:700;
}
.publicStore .categoryGrid{
  display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:9px;
}
.publicStore .categoryCard{
  position:relative;min-width:0;min-height:60px;padding:10px 13px;
  display:grid;grid-template-columns:30px minmax(0,1fr);grid-template-rows:1fr auto;
  align-items:center;column-gap:9px;row-gap:1px;
  border:1px solid rgba(180,143,91,.48);border-radius:999px;
  background:linear-gradient(145deg,rgba(17,34,51,.98),rgba(7,17,28,.98));
  color:#f0eee8;text-align:left;
  box-shadow:inset 0 1px rgba(255,255,255,.045),0 3px 9px rgba(0,0,0,.16);
  transition:border-color .18s,background .18s,box-shadow .18s,transform .18s;
}
.publicStore .categoryCard .categoryIcon{
  grid-column:1;grid-row:1 / span 2;display:grid;place-items:center;
  width:28px;height:28px;color:#e9b65e;font-size:23px;line-height:1;
  text-shadow:0 0 12px rgba(229,166,72,.24);
}
.publicStore .categoryCard .categoryLabel{
  grid-column:2;grid-row:1;align-self:end;min-width:0;
  font-size:13px;font-weight:750;line-height:1.2;overflow-wrap:anywhere;
}
.publicStore .categoryCard small{
  grid-column:2;grid-row:2;align-self:start;margin-top:2px;
  color:#94a6b8;font-size:10px;line-height:1.15;
}
.publicStore .categoryCard:hover{
  transform:translateY(-1px);border-color:#d5a252;
  background:linear-gradient(145deg,#1b354d,#101f30);
  box-shadow:0 5px 16px rgba(0,0,0,.25),0 0 12px rgba(216,165,83,.09);
}
.publicStore .categoryCard.active{
  border-color:#f1bd57;
  background:linear-gradient(110deg,#714416,#3d2b15 72%,#172536);
  color:#fff0cf;
  box-shadow:0 0 0 1px rgba(255,201,104,.22),0 0 17px rgba(225,157,47,.22),inset 0 1px rgba(255,237,187,.16);
}
.publicStore .categoryCard.active .categoryIcon{color:#ffe0a0}
.publicStore .categoryCard.active small{color:#f0d4a0}
.publicStore .catalogControlsRow{
  display:grid;grid-template-columns:minmax(230px,1.25fr) minmax(155px,.9fr) minmax(185px,.95fr) auto;
  align-items:end;gap:12px;
}
.publicStore .catalogControlsRow>*{min-width:0}
.publicStore .catalogControls .catalogSearch{max-width:none;width:100%}
.publicStore .catalogControls label{margin:0 0 7px}
.publicStore .catalogControls .catalogViewToggle{align-items:end}
@media(max-width:900px){
  .publicStore .catalogControlsRow{grid-template-columns:minmax(190px,1.2fr) minmax(130px,.8fr) minmax(160px,.9fr)}
  .publicStore .catalogControls .catalogViewToggle{grid-column:1 / -1;justify-content:flex-end}
}
@media(max-width:700px){
  .publicStore .categoryPanel{padding:17px 14px;border-radius:18px}
  .publicStore .categoryPanel .categoryHeader{flex-direction:row;align-items:center;gap:10px;margin-bottom:14px}
  .publicStore .categoryPanel .categoryHeader h2{font-size:19px;line-height:1.2}
  .publicStore .categoryPanel .categoryHeader p{font-size:11px;line-height:1.35;margin-top:4px}
  .publicStore .categoryPanel .categoryHeader .btn2{padding:8px 12px;font-size:11px}
  .publicStore .categoryGrid{
    grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;
    overflow:visible;padding:0;
  }
  .publicStore .categoryCard{
    min-height:57px;padding:8px 9px;grid-template-columns:25px minmax(0,1fr);
    column-gap:6px;border-radius:13px;
  }
  .publicStore .categoryCard .categoryIcon{width:24px;height:24px;font-size:19px}
  .publicStore .categoryCard .categoryLabel{font-size:11px;line-height:1.15}
  .publicStore .categoryCard small{font-size:9px}
  .publicStore .catalogControls{padding:15px 13px}
  .publicStore .catalogControlsRow{
    display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 10px;
  }
  .publicStore .catalogControls .catalogSearch{
    grid-column:1 / -1;width:100%;max-width:none;
  }
  .publicStore .catalogControls .catalogSearch input{min-height:50px;font-size:15px}
  .publicStore .catalogControls .catalogSetFilter,
  .publicStore .catalogControls .catalogSortFilter{min-width:0}
  .publicStore .catalogControls .catalogViewToggle{
    grid-column:1 / -1;width:100%;justify-content:center;gap:9px;
  }
  .publicStore .catalogControls .catalogViewToggle button{flex:1;max-width:190px;min-height:42px}
}
@media(prefers-reduced-motion:reduce){
  .publicStore .categoryCard{transition:none}
}

/* Vista Texto: filas sin imágenes, detalles expandibles y lectura compacta. */
.catalogTextView{display:flex;flex-direction:column;gap:6px;margin-top:4px}
.catalogTextCount{color:#aeb9c7;font-size:12px;padding:2px 3px 7px}
.catalogTextItem{overflow:hidden;border:1px solid rgba(194,151,91,.42);border-radius:12px;background:linear-gradient(110deg,rgba(15,31,47,.98),rgba(8,19,30,.98));box-shadow:inset 0 1px rgba(255,255,255,.025)}
.catalogTextItem.expanded{border-color:#e7b45d;box-shadow:0 0 0 1px rgba(231,180,93,.16),0 5px 16px rgba(0,0,0,.2)}
.catalogTextSummary{width:100%;min-height:48px;display:grid;grid-template-columns:22px minmax(190px,1.7fr) minmax(130px,1fr) auto auto;align-items:center;gap:12px;padding:9px 13px;border:0;background:transparent;color:#edf1f5;text-align:left;cursor:pointer}
.catalogTextSummary:hover{background:rgba(212,164,91,.075)}
.catalogTextChevron{color:#efbd65;font-size:24px;line-height:1;text-align:center}
.catalogTextName{font-size:13px;font-weight:700;min-width:0;overflow-wrap:anywhere}
.catalogTextSet{font-size:11px;color:#aab7c5;min-width:0;overflow-wrap:anywhere}
.catalogTextPrice{font-size:13px;font-weight:800;color:#f3bd60;white-space:nowrap}
.catalogTextStock{font-size:10px;font-weight:700;white-space:nowrap;padding:5px 8px;border-radius:999px}
.catalogTextStock.inStock{color:#a6e5b4;background:rgba(37,128,69,.16);border:1px solid rgba(73,175,103,.35)}
.catalogTextStock.outStock{color:#f0aaaa;background:rgba(155,54,54,.14);border:1px solid rgba(190,82,82,.3)}
.catalogTextDetails{display:grid;grid-template-columns:180px minmax(0,1fr);gap:16px;padding:13px 16px 15px;border-top:1px solid rgba(205,161,93,.24);background:rgba(4,12,20,.38)}
.catalogTextImage{min-width:0;align-self:start;overflow:hidden;border:1px solid rgba(205,161,93,.3);border-radius:10px;background:#080f18}
.catalogTextImage .cardImage{display:flex;width:100%;height:190px;min-height:190px;max-height:220px;align-items:center;justify-content:center;overflow:hidden}
.catalogTextImage .cardImage img{width:100%;height:100%;object-fit:contain}
.catalogTextImage .imageZoomHint{font-size:10px}
.catalogTextFields{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));align-content:start;gap:12px;min-width:0}
.catalogTextFields>div{display:flex;flex-direction:column;gap:4px;min-width:0}
.catalogTextFields small{font-size:10px;color:#d7ad68;text-transform:uppercase;letter-spacing:.045em}
.catalogTextFields b{font-size:12px;color:#e7ebf0;font-weight:600;overflow-wrap:anywhere}
.catalogTextFields .catalogTextDetailPrice b{font-size:17px;color:#f3bd60}
.catalogTextAdd{grid-column:6;align-self:end;min-height:38px;white-space:nowrap}
@media(max-width:850px){.catalogTextSummary{grid-template-columns:20px minmax(0,1fr) auto;gap:8px}.catalogTextSet{grid-column:2;grid-row:2}.catalogTextPrice{grid-column:3;grid-row:1}.catalogTextStock{grid-column:3;grid-row:2;justify-self:end}.catalogTextDetails{grid-template-columns:150px minmax(0,1fr);gap:12px}.catalogTextImage .cardImage{height:170px;min-height:170px}.catalogTextFields{grid-template-columns:repeat(3,minmax(0,1fr))}.catalogTextAdd{grid-column:1/-1}}
@media(max-width:520px){.catalogTextSummary{grid-template-columns:18px minmax(0,1fr) auto;padding:9px 8px;gap:6px}.catalogTextName{font-size:11px}.catalogTextSet{font-size:10px}.catalogTextPrice{font-size:11px}.catalogTextStock{font-size:9px;padding:4px 6px}.catalogTextDetails{grid-template-columns:minmax(0,1fr);gap:11px;padding:11px}.catalogTextImage{max-width:210px;width:100%;justify-self:center}.catalogTextImage .cardImage{height:210px;min-height:210px}.catalogTextFields{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.catalogTextFields b{font-size:11px}.catalogTextFields .catalogTextDetailPrice b{font-size:15px}.catalogTextAdd{grid-column:1/-1}}
`}</style><button className="cart" onClick={()=>{if(!user){window.alert("Necesitas una cuenta de cliente para comprar. Regístrate o inicia sesión para continuar.");router.push('/cuenta');return}trackEvent("cart_open",{item_count:cart.reduce((a,x)=>a+x.qty,0)});setOpen(true)}}>🛒 Carrito ({cart.reduce((a,x)=>a+x.qty,0)})</button></main>{open&&<div className="modal cartModal"><div className="modalbox cartModalBox"><div className="cartModalHeader"><div><span className="cartEyebrow">LA COMARCA · COMPRA SEGURA</span><h2><span aria-hidden="true">🛒</span> Tu carrito</h2></div><button type="button" className="cartClose" aria-label="Cerrar carrito" onClick={()=>setOpen(false)}>×</button></div>{cart.length?cart.map(i=><div className="panel cartLine" key={i.card.id}><div className="row"><div style={{display:"flex",gap:12,alignItems:"flex-start",width:"100%"}}><CartThumb card={i.card}/><div style={{minWidth:0,flex:1}}><b>{i.card.name}</b><div className="muted">${Number(i.card.price).toLocaleString("es-MX")} c/u · máximo {i.card.stock}</div><div className="actions" style={{marginTop:8,alignItems:"center"}}><button type="button" className="btn2" onClick={()=>updateQty(i.card.id,i.qty-1)} disabled={i.qty<=1}>−</button><input aria-label={`Cantidad de ${i.card.name}`} type="number" min="1" max={i.card.stock} value={i.qty} onChange={e=>updateQty(i.card.id,Number(e.target.value))} style={{width:70,textAlign:"center"}}/><button type="button" className="btn2" onClick={()=>updateQty(i.card.id,i.qty+1)} disabled={i.qty>=i.card.stock}>+</button></div></div><button className="danger" onClick={()=>removeItem(i.card.id)}>Quitar</button></div></div></div>):<div className="empty">Carrito vacío.</div>}<div className="cartProductsTotal"><span>Total de productos</span><strong>${total.toLocaleString("es-MX")} <small>MXN</small></strong></div>{cart.length>0&&<OrderForm cart={cart} onDone={()=>{setCart([]);setOpen(false);setRefreshKey(value=>value+1)}}/>}<div className="cartModalFooter"><span>La Comarca · Coleccionismo</span><button type="button" className="btn2" onClick={()=>setOpen(false)}>Seguir comprando</button></div></div></div>}{viewer&&<div className="imageViewer" role="dialog" aria-modal="true" aria-label={`Imagen ampliada: ${viewer.alt}`} onClick={()=>{setViewer(null);setViewerZoom(false)}}><button type="button" className="imageViewerClose" aria-label="Cerrar" onClick={e=>{e.stopPropagation();setViewer(null);setViewerZoom(false)}}>×</button><div className="imageViewerStage" onClick={e=>{e.stopPropagation();setViewerZoom(v=>!v)}}><img className={viewerZoom?"zoomed":""} src={viewer.src} alt={viewer.alt}/></div><div className="imageViewerCaption">{viewer.alt} · {viewerZoom?"Clic para reducir":"Clic en la imagen para acercar"} · Esc para cerrar</div></div>}</div>;}
function OrderForm({cart,onDone}:{cart:CartItem[],onDone:()=>void}){const [notes,setNotes]=useState(""),[shipping,setShipping]=useState<ShippingKey>("mexpost"),[busy,setBusy]=useState(false),[msg,setMsg]=useState(""),[pendingOrderId,setPendingOrderId]=useState<string|null>(null),[serverTotal,setServerTotal]=useState<number|null>(null);const shippingOptions={mexpost:{method:"Mexpost 3 kg",cost:200,label:"Mexpost · 3 kg",detail:"Incluye tracking y seguro"},fedex:{method:"FedEx 3 kg",cost:380,label:"FedEx · 3 kg",detail:"Incluye tracking y seguro"},pickup:{method:"Recoger en tienda",cost:0,label:"Recoger en tienda",detail:"Sin costo de envío. Pago únicamente por tus productos."}} as const;const shippingKey:ShippingKey=shipping==="fedex"?"fedex":shipping==="pickup"?"pickup":"mexpost";const selected=shippingOptions[shippingKey];const productsTotal=cart.reduce((a,i)=>a+Number(i.card.price)*i.qty,0);const grandTotal=serverTotal??(productsTotal+selected.cost);async function send(e:any){e.preventDefault();setBusy(true);setMsg("");trackEvent("checkout_started",{value:grandTotal});try{const sb=supabaseBrowser();const chosen=shippingOptions[shippingKey];const {data:u}=await sb.auth.getUser();if(!u.user)throw new Error("Necesitas una cuenta de cliente para crear un pedido.");const {data:profile,error:profileError}=await sb.from("profiles").select("phone,email,shipping_address,shipping_city,shipping_state,shipping_postal_code,shipping_country,username").eq("id",u.user.id).single();if(profileError||!profile)throw new Error("No fue posible cargar tus datos de envío. Actualiza tu cuenta.");if(!profile.phone)throw new Error("Tu cuenta no tiene completo el número de contacto.");if(shippingKey!=="pickup"&&(!profile.shipping_address||!profile.shipping_city||!profile.shipping_state||!profile.shipping_postal_code))throw new Error("Tu cuenta no tiene completos los datos obligatorios de contacto y envío.");const name=u.user.user_metadata?.full_name||profile.username||"Cliente",email=u.user.email||profile.email||"",items=cart.map(i=>({card_id:i.card.id,quantity:i.qty}));let orderId=pendingOrderId;if(!orderId){const {data:createdOrder,error:orderError}=await sb.rpc("create_order_with_items",{p_customer_name:name,p_customer_email:email||null,p_customer_phone:profile.phone,p_notes:notes||null,p_items:items,p_shipping_method:shippingKey,p_shipping_cost:chosen.cost});if(orderError||!createdOrder)throw new Error(orderError?.message||"No fue posible crear el pedido");orderId=createdOrder;setPendingOrderId(orderId);await sb.functions.invoke("send-order-confirmation",{body:{order:{id:orderId,customer_name:name,customer_phone:profile.phone,customer_email:email,shipping_address:profile.shipping_address,shipping_city:profile.shipping_city,shipping_state:profile.shipping_state,shipping_postal_code:profile.shipping_postal_code,shipping_country:profile.shipping_country||"México",shipping_method:chosen.method,shipping_cost:chosen.cost,notes,total:productsTotal+chosen.cost,items:cart.map(i=>({name:i.card.name,quantity:i.qty,unit_price:i.card.price}))}}});}const {data:orderSummary,error:summaryError}=await sb.from("orders").select("total,shipping_cost,shipping_method").eq("id",orderId).single();if(summaryError||!orderSummary)throw new Error(summaryError?.message||"No fue posible verificar el total del pedido");setServerTotal(Number(orderSummary.total));const method=String(orderSummary.shipping_method||"");if(method.includes("fedex"))setShipping("fedex");else if(method==="pickup")setShipping("pickup");else setShipping("mexpost");setMsg("Pedido creado. Total confirmado: "+Number(orderSummary.total).toLocaleString("es-MX")+" MXN. Redirigiendo a Clip...");const {data:clip,error:clipError}=await sb.functions.invoke("create-clip-checkout",{body:{orderId}});if(clipError||!clip?.checkout_url)throw new Error(clipError?.message||clip?.error||"No fue posible iniciar el pago con Clip");window.location.assign(clip.checkout_url)}catch(err:any){setMsg(err?.message||"Ocurrió un error al procesar el pedido.");setBusy(false)}}return <form onSubmit={send} className="panel checkoutPanel"><h3>Confirmar y pagar</h3><p className="muted">Usaremos automáticamente tus datos de contacto y envío. Elige cómo deseas recibir tu pedido antes de continuar.</p><div style={{display:"grid",gap:10,margin:"14px 0"}}>{Object.entries(shippingOptions).map(([key,opt])=><label key={key} className={`panel shippingChoice ${shippingKey===key?"selected":""}`}><span className="shippingChoiceIcon" aria-hidden="true">{key==="mexpost"?"✉":key==="fedex"?"➤":"⌂"}</span><span className="shippingChoiceCopy"><b>{opt.label}</b><strong>${opt.cost.toLocaleString("es-MX")} MXN</strong><small>{opt.detail}</small></span><input type="radio" name="shipping" value={key} checked={shippingKey===key} disabled={!!pendingOrderId} onChange={e=>{const value=e.currentTarget.value as ShippingKey;setShipping(value)}} aria-label={opt.label}/></label>)}</div><div role="note" style={{margin:"8px 0 12px",padding:"9px 12px",border:"1px solid rgba(224,122,37,.45)",borderRadius:10,fontSize:13,lineHeight:1.45}}><b>⚠️ Pago en tienda de conveniencia:</b> la confirmación puede tardar hasta 48 h. <b>No aplica para pagos con tarjeta.</b><br/><span className="muted">Envía tu comprobante a lacomarcaventas@gmail.com para ayudarte.</span></div><div className="panel" style={{margin:"12px 0"}}><div className="muted">Productos: ${productsTotal.toLocaleString("es-MX")} MXN</div><div className="muted">Entrega ({selected.method}): ${selected.cost.toLocaleString("es-MX")} MXN</div><b>Total a pagar: ${grandTotal.toLocaleString("es-MX")} MXN</b></div><label>Notas</label><textarea value={notes} onChange={e=>setNotes(e.target.value)}/><button type="submit" className="btn" disabled={busy}>{busy?"Preparando pago...":`Pagar ${grandTotal.toLocaleString("es-MX")} MXN con Clip`}</button>{msg&&<p>{msg}</p>}</form>}