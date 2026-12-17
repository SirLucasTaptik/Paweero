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

// Dil öneki olmayan, uygulamadan bağımsız statik sayfalar (public/ altında,
// tek dilli). hreflang eşleri olmadığı için ayrı listelenir.
const STANDALONE_PAGES = [
  { path: '/free-animal-tracker', priority: '0.6', changefreq: 'monthly' },
  { path: '/free-animal-life-cycle-printables', priority: '0.5', changefreq: 'monthly' },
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
${STANDALONE_PAGES.map(p => `  <url>
    <loc>${SITE}${p.path}</loc>
    <lastmod>${BUILD_INFO.at.slice(0, 10)}</lastmod>
    <changefreq>${p.changefreq}</changefreq>
    <priority>${p.priority}</priority>
  </url>`).join('\n')}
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
const HOME_GOALS = {
  en: { h1: 'A free platform for animal welfare.',
    lead: 'Adopt, foster, find a pet sitter, post a lost &amp; found, or report animals in distress — always free, for every animal.',
    whatH2: 'Animal rescue, adoption and foster care in one place',
    what: 'Paweero is a free animal help platform. Instead of scattered social media posts and lost messages, it brings rescue reports, adoption, foster care and lost and found pets together, so people who want to help can find each other faster. Animal lovers, pet owners, volunteers, foster families, adopters, veterinarians, shelters and rescue organizations can all take part. Paweero is used in Türkiye, Cyprus, Poland, the UAE, Qatar, Kuwait, Bahrain, Oman, Saudi Arabia and the United States.',
    howH2: 'How a rescue moves forward', how: [
      'Someone reports an injured, sick or abandoned animal.',
      'People nearby see the report and offer help: transport, food, veterinary support or temporary care.',
      'A foster family gives the animal a safe temporary home.',
      'Adopters apply to give the animal a permanent home.',
      'Helped animals stay visible, so everyone can see what the community has resolved.',
    ],
    cta: ['Spotted an animal that needs help?', 'Report it now', 'It is free and open to everyone.', 'Learn more about Paweero'],
    recent: 'Recently added', browse: 'Browse Animals', h2: 'Browse by goal', items: [
    ['/animals', 'Adopt a Pet', 'Browse rescued animals and submit an adoption application.'],
    ['/animals/foster', 'Foster an Animal', 'Provide a temporary home for an animal in need.'],
    ['/lost-found', 'Lost &amp; Found', 'Report a lost pet or view found animals.'],
    ['/help', 'Report an Animal', 'Spotted an injured or abandoned animal? Report it fast.'],
  ] },
  tr: { h1: 'Hayvan refahı için ücretsiz platform.',
    lead: 'Sahiplen, geçici bakım ver, bakıcı bul, kayıp ilanı ver ya da tehlikedeki hayvanları bildir — her zaman ücretsiz, her hayvan için.',
    whatH2: 'Hayvan kurtarma, sahiplendirme ve geçici bakım tek yerde',
    what: "Paweero ücretsiz bir hayvan yardım platformu. Dağınık sosyal medya paylaşımları ve kaybolan mesajlar yerine kurtarma bildirimlerini, sahiplendirmeyi, geçici bakımı ve kayıp-bulunan ilanlarını bir araya getirir; yardım etmek isteyenler birbirini daha hızlı bulur. Hayvanseverler, evcil hayvan sahipleri, gönüllüler, geçici bakım aileleri, sahiplenenler, veteriner hekimler, barınaklar ve kurtarma kuruluşları katılabilir. Paweero Türkiye, Kıbrıs, Polonya, BAE, Katar, Kuveyt, Bahreyn, Umman, Suudi Arabistan ve ABD'de kullanılıyor.",
    howH2: 'Bir kurtarma nasıl ilerler?', how: [
      'Biri yaralı, hasta ya da terk edilmiş bir hayvanı bildirir.',
      'Yakındaki insanlar bildirimi görür ve yardım teklif eder: ulaşım, mama, veteriner desteği ya da geçici bakım.',
      'Bir geçici bakım ailesi hayvana güvenli bir geçici yuva sunar.',
      'Sahiplenmek isteyenler hayvana kalıcı bir yuva vermek için başvurur.',
      'Yardım edilen hayvanlar görünür kalır; herkes topluluğun neleri çözdüğünü görebilir.',
    ],
    cta: ['Yardıma ihtiyacı olan bir hayvan mı gördün?', 'Hemen bildir', 'Ücretsiz ve herkese açık.', 'Paweero hakkında daha fazlası'],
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
  // public/free-animal-tracker ve public/free-animal-life-cycle-printables yalnızca
  // İngilizce; linkleri de yalnızca İngilizce kopyada.
  const extra = lang === 'en' ? '<p><a href="/free-animal-tracker">Free animal tracker</a> — Follow lost and found pets and rescue reports.</p><p><a href="/free-animal-life-cycle-printables">Free animal life cycle printables</a> — Worksheets for kids to label and draw.</p>' : ''
  // Ana sayfanın ham HTML'inde çok az metin vardı: H1, kısa tanıtım ve
  // "kurtarma nasıl ilerler" bölümü eklenir (src/App.jsx hero metni ve
  // src/About.jsx içeriğindeki bilgilerle; ülkeler src/App.jsx COUNTRIES).
  // index.html'deki İngilizce kopya bununla aynı kalmalı.
  const intro = `<h1>${g.h1}</h1><p>${g.lead}</p><h2>${g.whatH2}</h2><p>${g.what}</p>`
  const how = g.how.map(s => `<li>${s}</li>`).join('')
  const [ctaQ, ctaLink, ctaNote, aboutLink] = g.cta
  const outro = `<h2>${g.howH2}</h2><ol>${how}</ol><p>${ctaQ} <a href="/${lang}/help">${ctaLink}</a>. ${ctaNote} <a href="/${lang}/about">${aboutLink}</a>.</p>`
  return [lang, `${intro}<h2>${g.recent}</h2><p><a href="/${lang}/animals">${g.browse}</a></p><h2>${g.h2}</h2><ul>${items}</ul>${extra}${outro}`]
}))

// İnce içerikli alt sayfaların ilk HTML'inde H1'in altına yazılan kısa giriş.
// Metinler uygulamadaki mevcut metinlerden alınır (src/pageMeta.js açıklaması,
// src/App.jsx T: findPet, postAdoptFosterTitle/Desc, fosterWhat/fosterNote,
// lostFoundSub, postLostFoundNote ...) ve o sayfayla ilgili diğer sayfalara
// link verilir. React açılınca #root'u kendisi çizdiği için bu metin kaybolur.
const PAGE_INTRO = {
  en: {
    '/animals': [
      '<p>Find a pet to adopt or foster.</p>',
      '<h2>List an Animal</h2><p>Post an animal — it can be up for adoption, foster, and/or help, all at once.</p>',
    ],
    '/animals/foster': [
      '<h2>What is fostering?</h2><p>You temporarily care for an animal (2–8 weeks) while we find a permanent home.</p>',
    ],
    '/lost-found': [
      '<p>Reuniting pets with their owners.</p>',
      '<h2>Post a Listing</h2><p>Post a listing whether you\'ve lost a pet or found one. Include a clear description and your contact details.</p>',
    ],
  },
  tr: {
    '/animals': [
      '<p>Sahiplenmek veya geçici bakım için hayvan bul.</p>',
      '<h2>Hayvan İlanı Ver</h2><p>Bir hayvan için ilan ver — aynı anda sahiplenme, geçici bakım ve/veya yardım için uygun olabilir.</p>',
    ],
    '/animals/foster': [
      '<h2>Geçici bakım nedir?</h2><p>Kalıcı yuva bulana kadar 2–8 hafta boyunca hayvana geçici bakım verirsin.</p>',
    ],
    '/lost-found': [
      '<p>Hayvanları sahipleriyle buluşturuyoruz.</p>',
      '<h2>İlan Ver</h2><p>Kayıp ilanı veya bulunan hayvan ilanı ver. Net bir açıklama ve iletişim bilgilerini ekle.</p>',
    ],
  },
}
// Giriş metninin sonundaki ilgili sayfa linkleri (NAV_LABELS'taki etiketlerle).
const INTRO_LINKS = {
  '/animals':        ['/animals/foster', '/lost-found', '/help'],
  '/animals/foster': ['/animals', '/lost-found', '/help'],
  '/lost-found':     ['/help', '/animals', '/animals/foster'],
}
const INTRO_LINKS_TITLE = { en: 'Also on Paweero', tr: "Paweero'da ayrıca" }
const pageIntro = (lang, path, desc) => {
  const parts = PAGE_INTRO[lang][path]
  if (!parts) return ''
  const links = INTRO_LINKS[path].map(p => {
    const i = PRERENDER_ROUTES.findIndex(r => r.path === p)
    return `<li><a href="/${lang}${p}">${NAV_LABELS[lang][i]}</a></li>`
  }).join('')
  return `<section data-seo="intro" style="font-family:sans-serif;padding:0 20px 16px"><p>${desc}</p>${parts.join('')}<h2>${INTRO_LINKS_TITLE[lang]}</h2><ul>${links}</ul></section>`
}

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
                 `<h1 data-seo="h1" style="font-family:sans-serif;padding:0 20px;font-size:24px">${escAttr(meta.title.split(' | ')[0])}</h1>${pageIntro(lang, r.path, desc)}`],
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
