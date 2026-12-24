// robots.txt Google'a https://paweero.com/sitemap.xml adresini gösteriyordu ama
// böyle bir dosya yoktu: vercel.json'daki genel yönlendirme bu adrese de
// index.html'i döndürüyordu. Google site haritası yerine bir HTML sayfası
// görüyor, ilan sayfalarını yalnızca linkleri takip ederek bulabiliyordu.
//
// Bu fonksiyon site haritasını Supabase'deki güncel ilanlardan üretir. Adresler
// uygulamadaki itemPath / tabPath ile aynı kuralla kurulur (src/App.jsx); her
// adres tr ve en sürümüyle birbirine bağlanır (hreflang).

const SITE = "https://paweero.com";
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || "https://uyuqcpttdbejaakbwzyl.supabase.co";
const SUPABASE_KEY = process.env.VITE_SUPABASE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV5dXFjcHR0ZGJlamFha2J3enlsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg0Mjk2NTgsImV4cCI6MjA5NDAwNTY1OH0.y8dJOe0yyWeKeaUU9PfPxnGn6b-2yHyG84LBdqaNH9k";

const LANGS = ["tr", "en"];

// Uygulamadaki slugify ile birebir aynı olmalı; yoksa haritadaki adres ile
// sayfanın canonical'ı farklılaşır.
const slugify = (s) => String(s || "")
  .toLowerCase()
  .replace(/ı/g,"i").replace(/ğ/g,"g").replace(/ü/g,"u").replace(/ş/g,"s").replace(/ö/g,"o").replace(/ç/g,"c")
  .normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

// Dil önekinden sonraki kısım. Varsayılan alt görünümler (adopt, active)
// adrese yazılmaz, uygulama da yazmıyor.
const STATIC_PAGES = [
  { path: "",                 changefreq: "daily",   priority: "1.0" },
  { path: "/animals",         changefreq: "daily",   priority: "0.9" },
  { path: "/animals/foster",  changefreq: "daily",   priority: "0.8" },
  { path: "/lost-found",      changefreq: "hourly",  priority: "0.9" },
  { path: "/help",            changefreq: "hourly",  priority: "0.8" },
  { path: "/help/helped",     changefreq: "daily",   priority: "0.6" },
  { path: "/about",           changefreq: "monthly", priority: "0.5" },
];

// Hangi kayıtlar haritaya girer: uygulamanın listelerde gösterdikleri.
// Kaldırılan ilanlar ve onay bekleyen hayvanlar dışarıda. (neq tek başına
// durumu boş olan satırları da eler; o yüzden "boş ya da kaldırılmamış".)
const SOURCES = [
  { table: "animals",     seg: "animals",    col: "name",  filter: "status=eq.active",   name: (r) => r.name || "" },
  { table: "lf_listings", seg: "lost-found", col: "name",  filter: "or=(status.is.null,status.neq.removed)", name: (r) => r.name || "Unknown" },
  { table: "reports",     seg: "help",       col: "title", filter: "or=(status.is.null,status.neq.removed)", name: (r) => r.title || "" },
];

const esc = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function fetchRows({ table, col, filter }) {
  const url = `${SUPABASE_URL}/rest/v1/${table}?select=id,${col},created_at&${filter}&order=created_at.desc&limit=5000`;
  const r = await fetch(url, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } });
  if (!r.ok) throw new Error(`${table}: ${r.status}`);
  return r.json();
}

// Bir adresin tr ve en sürümleri: her biri ayrı <url>, ikisi de birbirini gösterir.
function entries(rest, extra = "") {
  const alts = LANGS.map(l => `<xhtml:link rel="alternate" hreflang="${l}" href="${esc(SITE + "/" + l + rest)}"/>`)
    .concat(`<xhtml:link rel="alternate" hreflang="x-default" href="${esc(SITE + "/en" + rest)}"/>`)
    .join("");
  return LANGS.map(l => `<url><loc>${esc(SITE + "/" + l + rest)}</loc>${alts}${extra}</url>`).join("\n");
}

export default async function handler(req, res) {
  // Sabit sayfalara da lastmod yazılır: ana sayfa ve liste sayfaları en yeni
  // ilanları gösterdiği için tarihleri, o sayfada görünen en yeni ilanın tarihi.
  const fetched = await Promise.all(SOURCES.map(src => fetchRows(src).catch(e => {
    // Bir tablo okunamazsa haritanın geri kalanı yine de dönsün.
    console.error("sitemap:", e.message);
    return [];
  })));
  const newest = (rows) => rows.reduce((m, r) => (r.created_at && r.created_at > m ? r.created_at : m), "");
  const newestBySeg = Object.fromEntries(SOURCES.map((src, i) => [src.seg, newest(fetched[i])]));
  const newestAll = Object.values(newestBySeg).reduce((m, d) => (d > m ? d : m), "");
  const staticLastmod = (path) => {
    const d = path === "" ? newestAll : newestBySeg[path.split("/")[1]];
    return d ? `<lastmod>${new Date(d).toISOString().slice(0, 10)}</lastmod>` : "";
  };

  const parts = STATIC_PAGES.map(p =>
    entries(p.path, `${staticLastmod(p.path)}<changefreq>${p.changefreq}</changefreq><priority>${p.priority}</priority>`));
  // Dil öneki olmayan tek dilli statik sayfalar (public/free-animal-tracker,
  // public/free-animal-life-cycle-printables, public/free-animal-tracking-app).
  parts.push(`<url><loc>${SITE}/free-animal-tracker</loc><changefreq>monthly</changefreq><priority>0.6</priority></url>`);
  parts.push(`<url><loc>${SITE}/free-animal-life-cycle-printables</loc><changefreq>monthly</changefreq><priority>0.5</priority></url>`);
  parts.push(`<url><loc>${SITE}/free-animal-tracking-app</loc><changefreq>monthly</changefreq><priority>0.6</priority></url>`);
  parts.push(`<url><loc>${SITE}/animal-rescue-cyprus</loc><changefreq>monthly</changefreq><priority>0.6</priority></url>`);
  parts.push(`<url><loc>${SITE}/adopt-a-cyprus-cat</loc><changefreq>monthly</changefreq><priority>0.6</priority></url>`);
  parts.push(`<url><loc>${SITE}/animal-care-cyprus</loc><changefreq>monthly</changefreq><priority>0.6</priority></url>`);
  parts.push(`<url><loc>${SITE}/contact</loc><changefreq>monthly</changefreq><priority>0.5</priority></url>`);

  SOURCES.forEach((src, i) => {
    for (const row of fetched[i]) {
      const slug = slugify(src.name(row));
      const rest = `/${src.seg}/${row.id}${slug ? "-" + slug : ""}`;
      const lastmod = row.created_at ? `<lastmod>${new Date(row.created_at).toISOString().slice(0, 10)}</lastmod>` : "";
      parts.push(entries(rest, lastmod));
    }
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${parts.join("\n")}
</urlset>`;

  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  res.status(200).send(xml);
}
