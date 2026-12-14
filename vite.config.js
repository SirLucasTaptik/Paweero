import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { pageMeta } from './src/pageMeta.js'

// Build damgası. Vercel bu değişkenleri build sırasında verir; yerelde tanımsız
// oldukları için "dev" damgası çıkar. Amaç: siteye bakıp hangi commit'in yayında
// olduğunu panele girmeden görebilmek — tarayıcı cache'i mi, yeni sürüm mü?
const sha = process.env.VERCEL_GIT_COMMIT_SHA || ''
const BUILD_INFO = {
  commit: sha ? sha.slice(0, 7) : 'dev',
  branch: process.env.VERCEL_GIT_COMMIT_REF || 'local',
  env: process.env.VERCEL_ENV || 'local',
  at: new Date().toISOString(),
}

const SITE = 'https://paweero.com'
const LANGS = ['tr', 'en']   // src/App.jsx içindeki LANGS ile aynı kalmalı
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://uyuqcpttdbejaakbwzyl.supabase.co'
const SUPABASE_KEY = process.env.VITE_SUPABASE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV5dXFjcHR0ZGJlamFha2J3enlsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg0Mjk2NTgsImV4cCI6MjA5NDAwNTY1OH0.y8dJOe0yyWeKeaUU9PfPxnGn6b-2yHyG84LBdqaNH9k'

// index.html tek başına Google'a yalnızca bir adres verir. Sitemap, ilan
// adreslerini de listeleyerek taranmalarını sağlar. İlanlar veritabanında
// durduğu için liste build anında çekilir; ağ erişimi yoksa yalnızca sabit
// sayfalar yazılır — build asla bu yüzden kırılmaz.
const slugify = (s) => String(s || '')
  .toLowerCase()
  .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u')
  .replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60)

const STATIC_ROUTES = [
  { path: '/',                 priority: '1.0', changefreq: 'daily'  },
  { path: '/animals',          priority: '0.9', changefreq: 'daily'  },
  { path: '/animals/foster',   priority: '0.8', changefreq: 'daily'  },
  { path: '/lost-found',       priority: '0.9', changefreq: 'hourly' },
  { path: '/help',             priority: '0.9', changefreq: 'hourly' },
  { path: '/help/helped',      priority: '0.6', changefreq: 'weekly' },
  { path: '/about',            priority: '0.7', changefreq: 'monthly' },
]

// Filtreler uygulamanın loadFromDB() sorgularıyla birebir aynı olmalı. Aksi hâlde
// sitemap, uygulamanın göstermediği bir kaydı listeler ve o adres 404 döner —
// Google'ın "sitemap'te ölü adres" olarak işaretlediği durum tam olarak budur.
async function fetchRows(table, columns, filter = '') {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?select=${columns}&limit=2000${filter}`, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
  })
  if (!res.ok) throw new Error(`${table}: HTTP ${res.status}`)
  return res.json()
}

function sitemapPlugin() {
  return {
    name: 'paweero-sitemap',
    apply: 'build',
    async closeBundle() {
      const urls = STATIC_ROUTES.map(r => ({ ...r, lastmod: BUILD_INFO.at.slice(0, 10) }))
      try {
        const [animals, lf, reports] = await Promise.all([
          // animals: uygulama yalnızca status=active kayıtları gösteriyor.
          fetchRows('animals', 'id,name,created_at', '&status=eq.active').catch(() => []),
          // lf_listings ve reports: uygulamada durum filtresi yok, hepsi listeleniyor.
          fetchRows('lf_listings', 'id,name,created_at').catch(() => []),
          fetchRows('reports', 'id,title,created_at').catch(() => []),
        ])
        const add = (rows, seg, nameOf) => rows.forEach(r => {
          const slug = slugify(nameOf(r))
          urls.push({
            path: `/${seg}/${r.id}${slug ? '-' + slug : ''}`,
            priority: '0.7', changefreq: 'weekly',
            lastmod: (r.created_at || BUILD_INFO.at).slice(0, 10),
          })
        })
        add(animals, 'animals', r => r.name)
        add(lf, 'lost-found', r => r.name)
        add(reports, 'help', r => r.title)
        console.log(`[sitemap] ${urls.length} sayfa x ${LANGS.length} dil (${animals.length} hayvan, ${lf.length} kayıp/bulunan, ${reports.length} rapor)`)
      } catch (e) {
        console.warn('[sitemap] ilanlar çekilemedi, yalnızca sabit sayfalar yazıldı:', e.message)
      }

      // Her adres iki dilde de listelenir ve <xhtml:link> ile birbirine bağlanır.
      // hreflang'i sitemap'e koymak önemli: sayfadaki etiketler JS ile yazıldığı
      // için Google onları ancak render kuyruğunda görüyor, sitemap ise anında.
      const alts = (path) => LANGS.map(l =>
        `    <xhtml:link rel="alternate" hreflang="${l}" href="${SITE}/${l}${path}"/>`
      ).concat(`    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}/en${path}"/>`).join('\n')

      const entries = urls.flatMap(u => {
        const bare = u.path === '/' ? '' : u.path
        return LANGS.map(l => `  <url>
    <loc>${SITE}/${l}${bare}</loc>
${alts(bare)}
    <lastmod>${u.lastmod}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`)
      })

      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.join('\n')}
</urlset>
`
      writeFileSync(resolve(process.cwd(), 'dist/sitemap.xml'), xml)
    },
  }
}

// Sabit sayfaların ilk HTML'i. Uygulama tek bir index.html'den çiziliyor; o
// dosyada ana sayfanın başlığı ve canonical'ı yazdığı için JavaScript
// çalıştırmayan tarayıcılar (Bing'in bir kısmı, yapay zekâ arama botları) her
// adresi ana sayfa sanıyordu. Burada her dil/sayfa için index.html'in bir kopyası
// kendi başlığı, açıklaması, canonical'ı ve hreflang'i ile dist/<dil>/<yol>/
// altına yazılır. Vercel önce dosyaya baktığı için bu adresler doğrudan bu
// kopyayı döndürür; uygulama aynı şekilde açılır, meta etiketlerini zaten
// aynı metinlerle (src/pageMeta.js) yeniden yazar.
// İlan sayfaları veritabanından geldiği için burada değil.
const PRERENDER_ROUTES = [
  { path: '',               key: 'home' },
  { path: '/animals',       key: 'animals' },
  { path: '/animals/foster', sub: 'animals/foster' },
  { path: '/lost-found',    key: 'lostfound' },
  { path: '/help',          key: 'help' },
  { path: '/help/helped',   sub: 'help/helped' },
  { path: '/about',         key: 'about' },
]

// index.html'deki <nav data-seo="links"> içeriği, her dilin kopyasında o dilin
// menü etiketleriyle (src/App.jsx T, src/About.jsx navLabel) yeniden yazılır.
const NAV_LABELS = {
  en: ['Home', 'Adopt &amp; Foster', 'Foster', 'Lost &amp; Found', 'Report', 'Helped', 'About Paweero'],
  tr: ['Ana Sayfa', 'Sahiplen &amp; Bakım', 'Geçici Bakım', 'Kayıp &amp; Bulunan', 'Bildir', 'Yardım Edildi', 'Paweero Hakkında'],
}
const NAV_LINKS = Object.fromEntries(LANGS.map(lang => {
  const other = LANGS.find(l => l !== lang)
  const links = PRERENDER_ROUTES.map((r, i) => `<a href="/${lang}${r.path}">${NAV_LABELS[lang][i]}</a>`)
  links.push(`<a href="/${other}" hreflang="${other}">${other.toUpperCase()}</a>`)
  return [lang, links.join(' ')]
}))

// index.html'deki <section data-seo="home"> (ana sayfanın "Recently added" ve
// "Browse by goal" bölümleri, H2 ara başlıklarıyla) ana sayfa kopyalarında o
// dilin metinleriyle (src/App.jsx T: recentlyAdded, browseAnimals, browseByGoal,
// adoptTitle/adoptDesc ...) yeniden yazılır,
// diğer sayfaların kopyalarından silinir.
// h1/intro (src/App.jsx T: heroH1, heroP; ülkeler COUNTRIES) ve how/who/cta
// (src/About.jsx: how, who) ana sayfanın JavaScript'siz HTML'ine tanıtım metni verir.
const HOME_GOALS = {
  en: {
    h1: 'Paweero — a free platform for animal welfare',
    intro: 'Adopt, foster, find a pet sitter, post a lost &amp; found, or report animals in distress — always free, for every animal. Paweero is available in Türkiye, Cyprus, Poland, the UAE, Qatar, Kuwait, Bahrain, Oman, Saudi Arabia and the US.',
    howH2: 'How Paweero works',
    how: 'Instead of scattered social media posts and lost messages, Paweero brings the rescue journey together in one place. Someone reports an animal that needs help, and people nearby can see the situation and offer help. Volunteers coordinate transportation, food, medical support or temporary care, and foster and adoption listings help the animal move toward a safe, permanent home.',
    who: 'Paweero is for citizens, volunteers, foster families, adopters, veterinarians, shelters and rescue organizations.',
    cta: ['/help', 'Report an animal in need', 'or', '/animals', 'find an animal to adopt or foster', '/about', 'Learn more about Paweero'],
    recent: 'Recently added', browse: 'Browse Animals', h2: 'Browse by goal', items: [
    ['/animals', 'Adopt a Pet', 'Browse rescued animals and submit an adoption application.'],
    ['/animals/foster', 'Foster an Animal', 'Provide a temporary home for an animal in need.'],
    ['/lost-found', 'Lost &amp; Found', 'Report a lost pet or view found animals.'],
    ['/help', 'Report an Animal', 'Spotted an injured or abandoned animal? Report it fast.'],
  ] },
  tr: {
    h1: 'Paweero — hayvan refahı için ücretsiz platform',
    intro: 'Sahiplen, geçici bakım ver, bakıcı bul, kayıp ilanı ver ya da tehlikedeki hayvanları bildir — her zaman ücretsiz, her hayvan için. Paweero; Türkiye, Kıbrıs, Polonya, BAE, Katar, Kuveyt, Bahreyn, Umman, Suudi Arabistan ve ABD’de kullanılabilir.',
    howH2: 'Paweero nasıl çalışır?',
    how: 'Dağınık sosyal medya paylaşımları ve kaybolan mesajlar yerine Paweero, kurtarma yolculuğunu tek bir yerde topluyor. Biri yardıma ihtiyacı olan bir hayvanı bildirir, yakındaki insanlar durumu görür ve yardım teklif eder. Gönüllüler ulaşımı, mamayı, tıbbi desteği ya da geçici bakımı örgütler; geçici bakım ve sahiplendirme ilanları da hayvanı güvenli, kalıcı bir yuvaya yaklaştırır.',
    who: 'Paweero; vatandaşlar, gönüllüler, geçici bakım aileleri, sahiplenenler, veteriner hekimler, barınaklar ve kurtarma kuruluşları için.',
    cta: ['/help', 'Yardıma ihtiyacı olan bir hayvanı bildir', 'ya da', '/animals', 'sahiplenmek veya geçici bakım vermek için bir hayvan bul', '/about', 'Paweero hakkında daha fazlası'],
    recent: 'Son eklenenler', browse: 'Hayvanlara Göz At', h2: 'Ne yapmak istiyorsun?', items: [
    ['/animals', 'Hayvan Sahiplen', 'Kurtarılmış hayvanlara göz at ve sahiplenme başvurusu gönder.'],
    ['/animals/foster', 'Geçici Bakım Ver', 'İhtiyacı olan bir hayvana geçici bir yuva sun.'],
    ['/lost-found', 'Kayıp &amp; Bulunan', 'Kayıp ilanı ver ya da bulunan hayvanları görüntüle.'],
    ['/help', 'Hayvan Bildir', 'Yaralı ya da terk edilmiş bir hayvan mı gördün? Hemen bildir.'],
  ] },
}
const HOME_SECTION = Object.fromEntries(LANGS.map(lang => {
  const g = HOME_GOALS[lang]
  const items = g.items.map(([p, title, desc]) => `<li><a href="/${lang}${p}">${title}</a> — ${desc}</li>`).join('')
  const [p1, l1, or, p2, l2, p3, l3] = g.cta
  return [lang, `<h1>${g.h1}</h1><p>${g.intro}</p>`
    + `<h2>${g.recent}</h2><p><a href="/${lang}/animals">${g.browse}</a></p><h2>${g.h2}</h2><ul>${items}</ul>`
    + `<h2>${g.howH2}</h2><p>${g.how}</p><p>${g.who}</p>`
    + `<p><a href="/${lang}${p1}">${l1}</a> ${or} <a href="/${lang}${p2}">${l2}</a>. <a href="/${lang}${p3}">${l3}</a></p>`]
}))

const escAttr = (v) => String(v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function prerenderPlugin() {
  return {
    name: 'paweero-prerender',
    apply: 'build',
    closeBundle() {
      const dist = resolve(process.cwd(), 'dist')
      let template, countryCount
      try {
        template = readFileSync(resolve(dist, 'index.html'), 'utf8')
        // Ülke sayısı uygulamadaki COUNTRIES listesinden ("All Countries" hariç).
        const src = readFileSync(resolve(process.cwd(), 'src/App.jsx'), 'utf8')
        const m = src.match(/const COUNTRIES = (\[[^\]]*\]);/)
        countryCount = JSON.parse(m[1]).length - 1
      } catch (e) {
        console.warn('[prerender] atlandı:', e.message)
        return
      }
      const { PAGE_META, SUB_META } = pageMeta(countryCount)

      // vercel.json yalnızca uygulamanın tanıdığı adresleri index.html'e
      // yönlendirir; geri kalanlar gerçek 404 kodu ile bu sayfayı alır. Uygulama
      // tanımadığı adreste zaten "Sayfa bulunamadı" ekranını çizer; burada sadece
      // ham HTML'e noindex yazılır ki Google bu sayfayı hiç dizine almasın.
      const robotsRe = /<meta name="robots" content="[^"]*" \/>/
      if (robotsRe.test(template)) {
        writeFileSync(resolve(dist, '404.html'),
          template.replace(robotsRe, () => '<meta name="robots" content="noindex" />'))
      } else {
        console.warn('[prerender] 404.html atlandı: index.html\'de robots etiketi yok')
      }

      let written = 0
      for (const lang of LANGS) {
        for (const r of PRERENDER_ROUTES) {
          const meta = (r.sub ? SUB_META[r.sub] : PAGE_META[r.key])[lang]
          const path = `/${lang}${r.path}`
          const url = SITE + path
          const title = escAttr(meta.title)
          const desc = escAttr(meta.desc)
          // data-seo: uygulamanın applyHreflang'i bunları silip kendininkini yazar, kopya kalmaz.
          const hreflang = LANGS.map(l =>
            `<link rel="alternate" hreflang="${l}" href="${SITE}/${l}${r.path}" data-seo="hreflang" />`
          ).concat(`<link rel="alternate" hreflang="x-default" href="${SITE}/en${r.path}" data-seo="hreflang" />`)
            .join('\n    ')

          // Her değiştirme tam bir eşleşme bulmalı; bulamazsa (index.html
          // değişmişse) yanlış etiketli sayfa yazmak yerine o sayfa atlanır ve
          // adres eskisi gibi genel index.html'e düşer.
          const swaps = [
            [/<html lang="[^"]*">/, `<html lang="${lang}">`],
            [/<title>[^<]*<\/title>/, `<title>${title}</title>`],
            [/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${desc}" />`],
            [/<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${url}" />\n    ${hreflang}`],
            [/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${title}" />`],
            [/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${desc}" />`],
            [/<meta property="og:type" content="[^"]*" \/>/, `<meta property="og:type" content="${r.path ? 'article' : 'website'}" />`],
            [/<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${url}" />`],
            [/<meta property="og:locale" content="[^"]*" \/>/, `<meta property="og:locale" content="${lang === 'tr' ? 'tr_TR' : 'en_US'}" />`],
            [/<meta name="twitter:title" content="[^"]*" \/>/, `<meta name="twitter:title" content="${title}" />`],
            [/<meta name="twitter:description" content="[^"]*" \/>/, `<meta name="twitter:description" content="${desc}" />`],
            [/(?<=<nav data-seo="links"[^>]*>)[\s\S]*?(?=<\/nav>)/, NAV_LINKS[lang]],
            // Alt sayfalarda ana sayfa bölümünün yerine sayfanın tek H1 başlığı
            // yazılır (sayfa başlığının "| Paweero" öncesi). React açılınca
            // #root'un içeriğini kendisi çizdiği için bu başlık da kaybolur.
            r.key === 'home'
              ? [/(?<=<section data-seo="home"[^>]*>)[\s\S]*?(?=<\/section>)/, HOME_SECTION[lang]]
              : [/<section data-seo="home"[^>]*>[\s\S]*?<\/section>/,
                 `<h1 data-seo="h1" style="font-family:sans-serif;padding:0 20px;font-size:24px">${escAttr(meta.title.split(' | ')[0])}</h1>`],
          ]
          // Alt sayfalarda kırıntı yolu (BreadcrumbList). src/App.jsx'teki
          // applyBreadcrumb ile aynı yapı ve aynı data-seo etiketi: uygulama
          // açılınca bu etiketi bulup üzerine yazar, kopya kalmaz.
          if (r.path) {
            const crumbs = JSON.stringify({
              '@context': 'https://schema.org', '@type': 'BreadcrumbList',
              itemListElement: [
                { name: lang === 'tr' ? 'Ana Sayfa' : 'Home', item: SITE + '/' },
                { name: meta.title.split(' | ')[0], item: url },
              ].map((c, i) => ({ '@type': 'ListItem', position: i + 1, ...c })),
            }).replace(/</g, '\\u003c')
            swaps.push([/<\/head>/, `  <script type="application/ld+json" data-seo="breadcrumb">${crumbs}</script>\n  </head>`])
          }
          let html = template
          const missing = swaps.filter(([re]) => !re.test(html))
          if (missing.length) {
            console.warn(`[prerender] ${path} atlandı: index.html'de beklenen etiket yok (${missing[0][0]})`)
            continue
          }
          for (const [re, rep] of swaps) html = html.replace(re, () => rep)

          const dir = resolve(dist, `${lang}${r.path}`)
          mkdirSync(dir, { recursive: true })
          writeFileSync(resolve(dir, 'index.html'), html)
          written++
        }
      }
      console.log(`[prerender] ${written} sayfa yazıldı`)
    },
  }
}

export default defineConfig({
  plugins: [react(), sitemapPlugin(), prerenderPlugin()],
  define: { __BUILD_INFO__: JSON.stringify(BUILD_INFO) },
  build: {
    rollupOptions: {
      output: {
        // React kendi parçasında dursun: uygulama kodu her deploy'da değişiyor,
        // React değişmiyor. Ayrı tutulunca dönen ziyaretçi onu önbellekten alır.
        // Supabase zaten dinamik import ile ayrı parçaya düşüyor.
        manualChunks: { react: ['react', 'react-dom'] },
      },
    },
  },
})
