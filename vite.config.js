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

// index.html'deki <section data-seo="home"> (ana sayfanın "Browse by goal"
// bölümü, H2 ara başlığıyla) ana sayfa kopyalarında o dilin metinleriyle
// (src/App.jsx T: browseByGoal, adoptTitle/adoptDesc ...) yeniden yazılır,
// diğer sayfaların kopyalarından silinir.
const HOME_GOALS = {
  en: { h2: 'Browse by goal', items: [
    ['/animals', 'Adopt a Pet', 'Browse rescued animals and submit an adoption application.'],
    ['/animals/foster', 'Foster an Animal', 'Provide a temporary home for an animal in need.'],
    ['/lost-found', 'Lost &amp; Found', 'Report a lost pet or view found animals.'],
    ['/help', 'Report an Animal', 'Spotted an injured or abandoned animal? Report it fast.'],
  ] },
  tr: { h2: 'Ne yapmak istiyorsun?', items: [
    ['/animals', 'Hayvan Sahiplen', 'Kurtarılmış hayvanlara göz at ve sahiplenme başvurusu gönder.'],
    ['/animals/foster', 'Geçici Bakım Ver', 'İhtiyacı olan bir hayvana geçici bir yuva sun.'],
    ['/lost-found', 'Kayıp &amp; Bulunan', 'Kayıp ilanı ver ya da bulunan hayvanları görüntüle.'],
    ['/help', 'Hayvan Bildir', 'Yaralı ya da terk edilmiş bir hayvan mı gördün? Hemen bildir.'],
  ] },
}
const HOME_SECTION = Object.fromEntries(LANGS.map(lang => {
  const g = HOME_GOALS[lang]
  const items = g.items.map(([p, title, desc]) => `<li><a href="/${lang}${p}">${title}</a> — ${desc}</li>`).join('')
  return [lang, `<h2>${g.h2}</h2><ul>${items}</ul>`]
}))

const escAttr = (v) => String(v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// Alt sayfaların ham HTML'inde yalnızca menü linkleri vardı (15–21 kelime).
// Bu sayfaların kopyalarına, ana sayfa bölümünün yerine sayfaya özel kısa bir
// giriş yazılır: H1 (sayfa başlığı), açıklama (src/pageMeta.js) ve uygulamanın
// kendi metinleri (src/App.jsx T) ile iç linkler. Yeni bilgi yok; metinler
// uygulamada zaten görünen cümlelerdir. React açılınca #root'u kendisi çizer.
const PAGE_INTRO = {
  en: {
    animals: {
      body: [
        ['h2', 'Adopt a Pet'],
        ['p', 'Browse rescued animals and submit an adoption application. A visit may be arranged before approval. We\'ll respond within 3–5 business days.'],
        ['p', 'Post an animal — it can be up for adoption, foster, and/or help, all at once.'],
      ],
      links: [['/animals/foster', 'Foster an Animal'], ['/lost-found', 'Lost & Found'], ['/help', 'Report an Animal'], ['/about', 'About Paweero']],
    },
    'animals/foster': {
      body: [
        ['h2', 'What is fostering?'],
        ['p', 'You temporarily care for an animal (2–8 weeks) while we find a permanent home.'],
        ['p', 'Foster briefing: we\'ll brief you on care requirements.'],
      ],
      links: [['/animals', 'Adopt a Pet'], ['/lost-found', 'Lost & Found'], ['/help', 'Report an Animal'], ['/about', 'About Paweero']],
    },
    lostfound: {
      body: [
        ['p', 'Reuniting pets with their owners.'],
        ['h2', 'I Lost My Pet'],
        ['p', 'Create a lost pet report to help find them.'],
        ['h2', 'I Found an Animal'],
        ['p', 'Create a found report to reunite them with their family.'],
        ['p', 'Post a listing whether you\'ve lost a pet or found one. Include a clear description and your contact details.'],
      ],
      links: [['/animals', 'Adopt & Foster'], ['/help', 'Report an Animal'], ['/about', 'About Paweero']],
    },
    help: {
      body: [
        ['p', 'Spotted an injured or abandoned animal? Report it and rescuers will be notified immediately.'],
        ['p', 'This form is only for animals needing urgent rescue — injured, sick, or in immediate danger.'],
      ],
      links: [['/help/helped', 'Helped'], ['/lost-found', 'Report a lost or found pet instead'], ['/animals', 'Post for adoption/foster instead'], ['/about', 'About Paweero']],
    },
  },
  tr: {
    animals: {
      body: [
        ['h2', 'Hayvan Sahiplen'],
        ['p', 'Kurtarılmış hayvanlara göz at ve sahiplenme başvurusu gönder. Onaydan önce kısa bir ziyaret ayarlanabilir. 3–5 iş günü içinde yanıt alırsın.'],
        ['p', 'Bir hayvan için ilan ver — aynı anda sahiplenme, geçici bakım ve/veya yardım için uygun olabilir.'],
      ],
      links: [['/animals/foster', 'Geçici Bakım Ver'], ['/lost-found', 'Kayıp & Bulunan'], ['/help', 'Hayvan Bildir'], ['/about', 'Paweero Hakkında']],
    },
    'animals/foster': {
      body: [
        ['h2', 'Geçici bakım nedir?'],
        ['p', 'Kalıcı yuva bulana kadar 2–8 hafta boyunca hayvana geçici bakım verirsin.'],
        ['p', 'Bakım brifingi: bakım gereksinimleri hakkında seni bilgilendireceğiz.'],
      ],
      links: [['/animals', 'Hayvan Sahiplen'], ['/lost-found', 'Kayıp & Bulunan'], ['/help', 'Hayvan Bildir'], ['/about', 'Paweero Hakkında']],
    },
    lostfound: {
      body: [
        ['p', 'Hayvanları sahipleriyle buluşturuyoruz.'],
        ['h2', 'Hayvanımı Kaybettim'],
        ['p', 'Hayvanını bulmana yardımcı olacak bir kayıp ilanı oluştur.'],
        ['h2', 'Bir Hayvan Buldum'],
        ['p', 'Ailesine kavuşması için bulunan hayvan ilanı oluştur.'],
        ['p', 'Kayıp ilanı veya bulunan hayvan ilanı ver. Net bir açıklama ve iletişim bilgilerini ekle.'],
      ],
      links: [['/animals', 'Sahiplen & Bakım'], ['/help', 'Hayvan Bildir'], ['/about', 'Paweero Hakkında']],
    },
    help: {
      body: [
        ['p', 'Yaralı ya da terk edilmiş bir hayvan gördün mü? Bildir, kurtarma ekibi hemen haberdar edilsin.'],
        ['p', 'Bu form sadece acil kurtarmaya ihtiyacı olan hayvanlar içindir — yaralı, hasta veya tehlikede olanlar.'],
      ],
      links: [['/help/helped', 'Yardım Edildi'], ['/lost-found', 'Bunun yerine kayıp/bulunan ilanı ver'], ['/animals', 'Bunun yerine sahiplenme/geçici bakım ilanı ver'], ['/about', 'Paweero Hakkında']],
    },
  },
}
const pageIntroHtml = (lang, id, meta) => {
  const intro = PAGE_INTRO[lang][id]
  if (!intro) return ''
  const body = intro.body.map(([tag, text]) => `<${tag}>${escAttr(text)}</${tag}>`).join('')
  const links = intro.links.map(([p, label]) => `<li><a href="/${lang}${p}">${escAttr(label)}</a></li>`).join('')
  return `<section data-seo="page" style="font-family:sans-serif;padding:0 20px 16px">`
    + `<h1>${escAttr(meta.title.split(' | ')[0])}</h1><p>${escAttr(meta.desc)}</p>${body}<ul>${links}</ul></section>`
}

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
            r.key === 'home'
              ? [/(?<=<section data-seo="home"[^>]*>)[\s\S]*?(?=<\/section>)/, HOME_SECTION[lang]]
              : [/<section data-seo="home"[^>]*>[\s\S]*?<\/section>/, pageIntroHtml(lang, r.key || r.sub, meta)],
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
