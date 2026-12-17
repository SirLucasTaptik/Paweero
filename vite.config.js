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
  { path: '/free-animal-tracking-app', priority: '0.6', changefreq: 'monthly' },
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
  en: { recent: 'Recently added', browse: 'Browse Animals', h2: 'Browse by goal', items: [
    ['/animals', 'Adopt a Pet', 'Browse rescued animals and submit an adoption application.'],
    ['/animals/foster', 'Foster an Animal', 'Provide a temporary home for an animal in need.'],
    ['/lost-found', 'Lost &amp; Found', 'Report a lost pet or view found animals.'],
    ['/help', 'Report an Animal', 'Spotted an injured or abandoned animal? Report it fast.'],
  ] },
  tr: { recent: 'Son eklenenler', browse: 'Hayvanlara Göz At', h2: 'Ne yapmak istiyorsun?', items: [
    ['/animals', 'Hayvan Sahiplen', 'Kurtarılmış hayvanlara göz at ve sahiplenme başvurusu gönder.'],
    ['/animals/foster', 'Geçici Bakım Ver', 'İhtiyacı olan bir hayvana geçici bir yuva sun.'],
    ['/lost-found', 'Kayıp &amp; Bulunan', 'Kayıp ilanı ver ya da bulunan hayvanları görüntüle.'],
    ['/help', 'Hayvan Bildir', 'Yaralı ya da terk edilmiş bir hayvan mı gördün? Hemen bildir.'],
  ] },
}
// Ana sayfanın ilk HTML'inde "Recently added" öncesine yazılan tanıtım metni:
// H1 ve ilk paragraf uygulamadaki hero metni (src/App.jsx T: heroH1/heroH1Em,
// heroP); hizmetler uygulamadaki mevcut özelliklerden (sahiplenme, geçici bakım,
// kayıp & bulunan, bildirim), ülkeler src/App.jsx
// COUNTRIES listesinden. index.html'deki İngilizce kopya bununla aynı kalmalı.
const HOME_INTRO = {
  en: '<h1>A free platform for animal welfare.</h1>'
    + '<p>Adopt, foster, find a pet sitter, post a lost &amp; found, or report animals in distress — always free, for every animal.</p>'
    + '<h2>What you can do on Paweero</h2>'
    + '<p>Paweero brings the steps of helping an animal together in one place, so a report, a temporary home and a new family are never far apart. Posting a listing or sending an application costs nothing.</p>'
    + '<ul>'
    + '<li><a href="/en/animals">Adopt a pet</a>: open an animal\'s listing, read its profile and send an adoption application. Our team reviews every application and replies by email.</li>'
    + '<li><a href="/en/animals/foster">Foster an animal</a>: give a rescued animal a temporary home, usually for 2–8 weeks, while a permanent family is found.</li>'
    + '<li><a href="/en/lost-found">Lost &amp; found pets</a>: post a lost pet report or share an animal you have found, with a clear description and your contact details, so the community can help bring them home.</li>'
    + '<li><a href="/en/help">Report an animal in distress</a>: if you see an injured, sick or abandoned animal, post a report so people nearby can see it and offer help. Cases that have been resolved appear on the <a href="/en/help/helped">Helped</a> page.</li>'
    + '</ul>'
    + '<h2>Who Paweero is for</h2>'
    + '<p>Animal lovers, pet owners, volunteers, foster families, adopters, veterinarians, shelters and rescue organizations. Anyone who wants to help an animal can take part, and every rescue that ends well becomes a story the whole community can see.</p>'
    + '<h2>Where Paweero works</h2>'
    + '<p>You can post listings and reports from Türkiye, Cyprus, Poland, the United Arab Emirates, Qatar, Kuwait, Bahrain, Oman, Saudi Arabia and the United States, choosing the city or area where the animal is.</p>'
    + '<p><a href="/en/animals">Browse animals waiting for a home</a> or <a href="/en/help">report an animal that needs help</a> today. Want to know more? Read <a href="/en/about">about Paweero</a>.</p>',
  tr: '<h1>Hayvan refahı için ücretsiz platform.</h1>'
    + '<p>Sahiplen, geçici bakım ver, bakıcı bul, kayıp ilanı ver ya da tehlikedeki hayvanları bildir — her zaman ücretsiz, her hayvan için.</p>'
    + '<h2>Paweero\'da neler yapabilirsin?</h2>'
    + '<p>Paweero, bir hayvana yardım etmenin adımlarını tek bir yerde topluyor; böylece bir bildirim, geçici bir yuva ve yeni bir aile birbirinden uzak kalmıyor. İlan vermek ya da başvuru göndermek ücretsiz.</p>'
    + '<ul>'
    + '<li><a href="/tr/animals">Hayvan sahiplen</a>: bir hayvanın ilanını aç, profilini oku ve sahiplenme başvurusu gönder. Ekibimiz her başvuruyu inceler ve e-postayla yanıt verir.</li>'
    + '<li><a href="/tr/animals/foster">Geçici bakım ver</a>: kurtarılmış bir hayvana, kalıcı bir aile bulunana kadar genellikle 2–8 hafta geçici bir yuva sun.</li>'
    + '<li><a href="/tr/lost-found">Kayıp ve bulunan hayvanlar</a>: kayıp ilanı ver ya da bulduğun bir hayvanı paylaş; net bir açıklama ve iletişim bilgilerini ekle ki topluluk onu evine döndürmeye yardım edebilsin.</li>'
    + '<li><a href="/tr/help">Tehlikedeki hayvanı bildir</a>: yaralı, hasta ya da terk edilmiş bir hayvan görürsen bildir; yakındaki insanlar durumu görsün ve yardım teklif etsin. Çözüme kavuşan vakalar <a href="/tr/help/helped">Yardım Edildi</a> sayfasında yer alır.</li>'
    + '</ul>'
    + '<h2>Paweero kimin için?</h2>'
    + '<p>Hayvanseverler, evcil hayvan sahipleri, gönüllüler, geçici bakım aileleri, sahiplenenler, veteriner hekimler, barınaklar ve kurtarma kuruluşları. Bir hayvana yardım etmek isteyen herkes katılabilir; mutlu sonla biten her kurtarma tüm topluluğun görebildiği bir hikâyeye dönüşür.</p>'
    + '<h2>Paweero nerede?</h2>'
    + '<p>Türkiye, Kıbrıs, Polonya, Birleşik Arap Emirlikleri, Katar, Kuveyt, Bahreyn, Umman, Suudi Arabistan ve ABD\'den ilan ve bildirim verebilir, hayvanın bulunduğu il ve semti seçebilirsin.</p>'
    + '<p><a href="/tr/animals">Yuva bekleyen hayvanlara göz at</a> ya da <a href="/tr/help">yardıma ihtiyacı olan bir hayvanı bildir</a>. Daha fazlasını merak ediyorsan <a href="/tr/about">Paweero hakkında</a> sayfasını oku.</p>',
}
const HOME_SECTION = Object.fromEntries(LANGS.map(lang => {
  const g = HOME_GOALS[lang]
  const items = g.items.map(([p, title, desc]) => `<li><a href="/${lang}${p}">${title}</a> — ${desc}</li>`).join('')
  // public/free-animal-tracker ve public/free-animal-life-cycle-printables yalnızca
  // İngilizce; linkleri de yalnızca İngilizce kopyada.
  const extra = lang === 'en' ? '<p><a href="/free-animal-tracker">Free animal tracker</a> — Follow lost and found pets and rescue reports.</p><p><a href="/free-animal-life-cycle-printables">Free animal life cycle printables</a> — Worksheets for kids to label and draw.</p><p><a href="/free-animal-tracking-app">Free animal tracking app</a> — Add Paweero to your phone and follow rescue cases.</p>' : ''
  return [lang, `${HOME_INTRO[lang]}<h2>${g.recent}</h2><p><a href="/${lang}/animals">${g.browse}</a></p><h2>${g.h2}</h2><ul>${items}</ul>${extra}`]
}))

// İnce içerikli alt sayfaların ilk HTML'inde H1'in altına yazılan kısa giriş.
// Metinler uygulamadaki mevcut metinlerden alınır (src/pageMeta.js açıklaması,
// src/App.jsx T: findPet, postAdoptFosterTitle/Desc, fosterWhat/fosterNote,
// lostFoundSub, postLostFoundNote, appStep1-4, adoptionProfileNote,
// postLostDesc, descLost/FoundPlaceholder ...) ve o sayfayla ilgili diğer sayfalara
// link verilir. React açılınca #root'u kendisi çizdiği için bu metin kaybolur.
const PAGE_INTRO = {
  en: {
    '/animals': [
      '<p>Find a pet to adopt or foster.</p>',
      '<h2>How adoption works</h2><p>Open an animal\'s listing and choose Apply to Adopt. The adoption application asks about your home (home type, own or rent, outdoor space, children, household size), your experience with animals and why you want to adopt.</p>',
      '<ol><li>Application received — your submission is in our system.</li><li>Team review — we assess your profile.</li><li>Decision emailed — you\'ll hear back within 3–5 days.</li><li>Home visit — a visit may be arranged before approval.</li></ol>',
      '<h2>Create an Adoption Profile</h2><p>Tell pet owners about your home so they feel confident placing their animal with you.</p>',
      '<h2>List an Animal</h2><p>Post an animal — it can be up for adoption, foster, and/or help, all at once.</p>',
      '<p><a href="/en/animals">Browse animals and apply to adopt</a> — Paweero is always free.</p>',
    ],
    '/animals/foster': [
      '<h2>What is fostering?</h2><p>You temporarily care for an animal (2–8 weeks) while we find a permanent home.</p>',
      '<h2>How to apply to foster</h2><p>Choose an animal marked Foster and select Apply to Foster. In the foster application you share your experience with pets, when you are available, how long you can foster and whether you can provide the care the animal needs.</p>',
      '<ol><li>Application received — your submission is in our system.</li><li>Team review — we assess your profile.</li><li>Decision emailed — you\'ll hear back within 3–5 days.</li><li>Foster briefing — we\'ll brief you on care requirements.</li></ol>',
      '<p>Rescuers can mark a listing as available for foster, adoption or both, so a temporary home can be the first step toward a forever family.</p>',
      '<p><a href="/en/animals/foster">See animals looking for foster care</a> and offer a temporary home today.</p>',
    ],
    '/lost-found': [
      '<p>Reuniting pets with their owners.</p>',
      '<h2>Post a Listing</h2><p>Post a listing whether you\'ve lost a pet or found one. Include a clear description and your contact details.</p>',
      '<h2>I lost my pet</h2><p>Create a lost pet report to help the community find them. Mention distinctive features, the collar, and where and when your pet was last seen.</p>',
      '<h2>I found an animal</h2><p>Post a found animal listing with a description of the animal, where you found it and its current status, to help reunite it with its family. When a pet is back home, the listing is marked Reunited.</p>',
      '<p>Spotted an injured or abandoned animal? <a href="/en/help">Report it fast</a>.</p>',
    ],
  },
  tr: {
    '/animals': [
      '<p>Sahiplenmek veya geçici bakım için hayvan bul.</p>',
      '<h2>Sahiplenme nasıl işler?</h2><p>Hayvanın ilanını aç ve Sahiplenme Başvurusu\'nu seç. Başvuruda evin (konut tipi, mülkiyet, dış alan, çocuk, kişi sayısı), hayvanlarla deneyimin ve bu hayvanı neden sahiplenmek istediğin sorulur.</p>',
      '<ol><li>Başvuru alındı — başvurun sistemimizde.</li><li>Ekip incelemesi — profilini değerlendiriyoruz.</li><li>Karar e-postayla bildirilir — 3–5 iş günü içinde yanıt gönderilir.</li><li>Ev ziyareti — onaydan önce kısa bir ziyaret ayarlanabilir.</li></ol>',
      '<h2>Sahiplenme Profili Oluştur</h2><p>Hayvan sahiplerine eviniz hakkında bilgi ver; hayvanlarını emanet etmek konusunda kendilerini güvende hissetsinler.</p>',
      '<h2>Hayvan İlanı Ver</h2><p>Bir hayvan için ilan ver — aynı anda sahiplenme, geçici bakım ve/veya yardım için uygun olabilir.</p>',
      '<p><a href="/tr/animals">Hayvanlara göz at ve sahiplenme başvurusu gönder</a> — Paweero her zaman ücretsiz.</p>',
    ],
    '/animals/foster': [
      '<h2>Geçici bakım nedir?</h2><p>Kalıcı yuva bulana kadar 2–8 hafta boyunca hayvana geçici bakım verirsin.</p>',
      '<h2>Geçici bakım başvurusu nasıl yapılır?</h2><p>Geçici Bakım etiketli bir hayvan seç ve Geçici Bakım Başvurusu\'nu gönder. Başvuruda hayvan deneyimini, ne zamandan itibaren uygun olduğunu, ne kadar süre bakabileceğini ve hayvanın ihtiyaç duyduğu bakımı üstlenip üstlenemeyeceğini paylaşırsın.</p>',
      '<ol><li>Başvuru alındı — başvurun sistemimizde.</li><li>Ekip incelemesi — profilini değerlendiriyoruz.</li><li>Karar e-postayla bildirilir — 3–5 iş günü içinde yanıt gönderilir.</li><li>Bakım brifingi — bakım gereksinimleri hakkında seni bilgilendiririz.</li></ol>',
      '<p>Kurtarıcılar bir ilanı geçici bakım, sahiplenme ya da ikisi için birden açabilir; böylece geçici bir yuva, kalıcı bir ailenin ilk adımı olabilir.</p>',
      '<p><a href="/tr/animals/foster">Geçici bakım bekleyen hayvanlara göz at</a> ve bugün geçici bir yuva sun.</p>',
    ],
    '/lost-found': [
      '<p>Hayvanları sahipleriyle buluşturuyoruz.</p>',
      '<h2>İlan Ver</h2><p>Kayıp ilanı veya bulunan hayvan ilanı ver. Net bir açıklama ve iletişim bilgilerini ekle.</p>',
      '<h2>Hayvanımı kaybettim</h2><p>Topluluğun onu bulmasına yardımcı olmak için bir kayıp ilanı oluştur. Belirgin özelliklerini, tasmasını, nerede ve ne zaman kaybolduğunu yaz.</p>',
      '<h2>Bir hayvan buldum</h2><p>Hayvanın tanımını, nerede bulunduğunu ve şu anki durumunu yazarak bulunan hayvan ilanı ver; ailesine kavuşmasına yardımcı ol. Hayvan evine döndüğünde ilan Kavuştu olarak işaretlenir.</p>',
      '<p>Yaralı ya da terk edilmiş bir hayvan mı gördün? <a href="/tr/help">Hemen bildir</a>.</p>',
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
