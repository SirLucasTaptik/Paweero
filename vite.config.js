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
  { path: '/translator',       priority: '0.8', changefreq: 'monthly' },
]

// Dil öneki olmayan, uygulamadan bağımsız statik sayfalar (public/ altında,
// tek dilli). hreflang eşleri olmadığı için ayrı listelenir.
const STANDALONE_PAGES = [
  { path: '/free-animal-tracker', priority: '0.6', changefreq: 'monthly' },
  { path: '/free-animal-life-cycle-printables', priority: '0.5', changefreq: 'monthly' },
  { path: '/free-animal-tracking-app', priority: '0.6', changefreq: 'monthly' },
  { path: '/animal-rescue-cyprus', priority: '0.6', changefreq: 'monthly' },
  { path: '/adopt-a-cyprus-cat', priority: '0.6', changefreq: 'monthly' },
  { path: '/animal-care-cyprus', priority: '0.6', changefreq: 'monthly' },
  { path: '/cyprus-animal-protection', priority: '0.6', changefreq: 'monthly' },
  { path: '/contact', priority: '0.5', changefreq: 'monthly' },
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

// Yayındaki hayvan ilanları: sitemap ve ilk HTML'deki ilan linkleri aynı
// listeyi kullanır. closeBundle kancaları paralel çalıştığı için tek bir
// istek paylaşılır; hata olursa boş liste döner, build kırılmaz.
let activeAnimalsPromise
const activeAnimals = () => (activeAnimalsPromise ||= fetchRows(
  'animals', 'id,name,city,created_at', '&status=eq.active&order=created_at.desc',
).catch(() => []))
const animalPath = (r) => {
  const slug = slugify(r.name)
  return `/animals/${r.id}${slug ? '-' + slug : ''}`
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
          activeAnimals(),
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
  { path: '/translator',    key: 'translator' },
]

// index.html'deki <nav data-seo="links"> içeriği, her dilin kopyasında o dilin
// menü etiketleriyle (src/App.jsx T, src/About.jsx navLabel) yeniden yazılır.
const NAV_LABELS = {
  en: ['Home', 'Adopt &amp; Foster', 'Foster', 'Lost &amp; Found', 'Report', 'Helped', 'About Paweero', 'Animal Translator'],
  tr: ['Ana Sayfa', 'Sahiplen &amp; Bakım', 'Geçici Bakım', 'Kayıp &amp; Bulunan', 'Bildir', 'Yardım Edildi', 'Paweero Hakkında', 'Hayvan Çevirmeni'],
}
const NAV_LINKS = Object.fromEntries(LANGS.map(lang => {
  const other = LANGS.find(l => l !== lang)
  const links = PRERENDER_ROUTES.map((r, i) => `<a href="/${lang}${r.path}">${NAV_LABELS[lang][i]}</a>`)
  // İletişim sayfası (public/contact, yalnızca İngilizce; telefon ve Instagram src/About.jsx ABOUT_CONFIG ile aynı).
  links.push(`<a href="/contact">${lang === 'tr' ? 'İletişim' : 'Contact'}</a>`)
  // Telefon src/About.jsx ABOUT_CONFIG.phone / phoneHref ile aynı; orası değişirse burası da.
  links.push(`<a href="tel:+971581033420">+971 58 103 3420</a>`)
  links.push(`<a href="/${other}" hreflang="${other}">${other.toUpperCase()}</a>`)
  return [lang, links.join(' ')]
}))

// index.html'deki <section data-seo="home"> (ana sayfanın "Recently added" ve
// "Browse by goal" bölümleri, H2 ara başlıklarıyla) ana sayfa kopyalarında o
// dilin metinleriyle (src/App.jsx T: recentlyAdded, browseAnimals, browseByGoal,
// adoptTitle/adoptDesc ...) yeniden yazılır,
// diğer sayfaların kopyalarından silinir.
const HOME_GOALS = {
  en: { h1: 'A free animal welfare platform for Turkey, Cyprus &amp; the Gulf.',
    lead: 'Adopt, foster, find a pet sitter, post a lost &amp; found, or report animals in distress — always free, for every animal.',
    recent: 'Recently added', browse: 'Browse Animals', h2: 'Browse by goal', items: [
    ['/animals', 'Adopt a Pet', 'Browse rescued animals and submit an adoption application.'],
    ['/animals/foster', 'Foster an Animal', 'Provide a temporary home for an animal in need.'],
    ['/lost-found', 'Lost &amp; Found', 'Report a lost pet or view found animals.'],
    ['/help', 'Report an Animal', 'Spotted an injured or abandoned animal? Report it fast.'],
  ] },
  tr: { h1: 'Türkiye, Kıbrıs ve Körfez için ücretsiz hayvan refahı platformu.',
    lead: 'Sahiplen, geçici bakım ver, bakıcı bul, kayıp ilanı ver ya da tehlikedeki hayvanları bildir — her zaman ücretsiz, her hayvan için.',
    recent: 'Son eklenenler', browse: 'Hayvanlara Göz At', h2: 'Ne yapmak istiyorsun?', items: [
    ['/animals', 'Hayvan Sahiplen', 'Kurtarılmış hayvanlara göz at ve sahiplenme başvurusu gönder.'],
    ['/animals/foster', 'Geçici Bakım Ver', 'İhtiyacı olan bir hayvana geçici bir yuva sun.'],
    ['/lost-found', 'Kayıp &amp; Bulunan', 'Kayıp ilanı ver ya da bulunan hayvanları görüntüle.'],
    ['/help', 'Hayvan Bildir', 'Yaralı ya da terk edilmiş bir hayvan mı gördün? Hemen bildir.'],
  ] },
}
// Ana sayfanın ilk HTML'inde H1 (src/App.jsx T: heroH1 + heroH1Em), giriş
// (heroP) ve hizmetleri anlatan kısa bölüm. Metinler sitenin kendi içeriğinden
// derlenir (src/About.jsx: how/who, src/App.jsx T: postAdoptFosterDesc); ülke
// listesi src/App.jsx'teki COUNTRIES ile aynıdır — orası değişirse burası da.
const HOME_ABOUT = {
  en: '<h2>How Paweero works</h2><p>When someone reports an animal that needs help, people nearby can see the situation and offer help. Volunteers coordinate transport, food, medical support or temporary care, the animal receives veterinary or temporary care, and foster and adoption listings help it move toward a safe, permanent home.</p>'
    + '<h2>Who Paweero is for</h2><p>Paweero brings together animal lovers who spot an animal in need, volunteers who can offer their time, transport or resources, foster families, adopters, veterinarians, shelters and rescue organizations. Rescuers can list one animal for adoption, foster and help at the same time.</p>'
    + '<h2>Where Paweero works</h2><p>Paweero is free to use in Turkey, Cyprus, Poland, the United Arab Emirates, Qatar, Kuwait, Bahrain, Oman, Saudi Arabia and the United States. Learn more <a href="/en/about">about Paweero and its mission</a>.</p>'
    // Türkiye bölümü: site metinleri (src/App.jsx, /help) ve site sahibinin panel cevapları (aracı platform, fiziksel adres yok, hayvan satışı yasak).
    + '<h2>Turkey animal welfare on Paweero</h2><p>Paweero is free to use for animal welfare in Turkey. If you see an injured or abandoned animal, <a href="/en/help">report it</a> so volunteers nearby can offer transport, food, medical support or temporary care. Rescuers in Turkey can list animals for <a href="/en/animals">adoption</a> and <a href="/en/animals/foster">foster care</a>, and pet owners can post <a href="/en/lost-found">lost and found listings</a>. The platform is also available <a href="/tr">in Turkish</a>.</p>'
    + '<p>Paweero is a digital platform that brings animal volunteers together: the animals are not kept by Paweero, and Paweero has no physical address. Selling animals on Paweero is not allowed. If you see a listing that offers an animal for sale, please report it and do not trust it.</p>'
    + '<p>For an emergency in Turkey you can also call 156 (Jandarma). Questions about using Paweero in Turkey? <a href="/contact">Contact Paweero</a>.</p>'
    + '<p>Spotted an injured or abandoned animal? <a href="/en/help">Report it now</a>, or <a href="/en/animals">browse animals waiting for a home</a>.</p>'
    + '<p>Wondering what a cat or dog is trying to say? Let your phone listen and learn what the sound means with the <a href="/en/translator">free animal translator for cats and dogs</a>.</p>',
  tr: '<h2>Paweero nasıl çalışır?</h2><p>Biri yardıma ihtiyacı olan bir hayvanı bildirdiğinde yakındaki insanlar durumu görüp yardım teklif edebilir. Gönüllüler ulaşım, mama, tıbbi destek ya da geçici bakımı organize eder; hayvan gerekli veteriner ya da geçici bakımı alır, geçici bakım ve sahiplenme ilanları da onun güvenli, kalıcı bir yuvaya ulaşmasına yardımcı olur.</p>'
    + '<h2>Paweero kimler için?</h2><p>Paweero; yardıma ihtiyacı olan bir hayvan gören hayvanseverleri, zamanını, aracını ya da imkânlarını sunabilen gönüllüleri, geçici bakım ailelerini, sahiplenenleri, veteriner hekimleri, barınakları ve kurtarma kuruluşlarını bir araya getirir. Kurtarıcılar bir hayvanı aynı anda sahiplenme, geçici bakım ve yardım için ilana koyabilir.</p>'
    + '<h2>Paweero nerede?</h2><p>Paweero; Türkiye, Kıbrıs, Polonya, Birleşik Arap Emirlikleri, Katar, Kuveyt, Bahreyn, Umman, Suudi Arabistan ve ABD\'de ücretsiz kullanılabilir. <a href="/tr/about">Paweero ve misyonu hakkında daha fazla bilgi al</a>.</p>'
    + '<p>Yaralı ya da terk edilmiş bir hayvan mı gördün? <a href="/tr/help">Hemen bildir</a> ya da <a href="/tr/animals">yuva bekleyen hayvanlara göz at</a>.</p>'
    + '<p>Hayvanını mı kaybettin ya da sokakta sahibini arayan bir hayvan mı buldun? <a href="/tr/lost-found">Ücretsiz kayıp ya da bulunan hayvan ilanı ver</a>.</p>'
    + '<p>Bir kedinin ya da köpeğin ne anlatmaya çalıştığını mı merak ediyorsun? Telefonuna dinlet, sesinin ne anlama geldiğini <a href="/tr/translator">ücretsiz kedi ve köpek çevirmeni</a> ile öğren.</p>',
}
// İlan linkleri: Google ilan sayfalarını yalnızca JavaScript çalıştıktan
// sonra çizilen kartlardan bulabiliyordu. Ad ve şehir ilanın kendi kaydından.
const animalLinks = (lang, animals) => animals.length
  ? `<ul>${animals.map(r => `<li><a href="/${lang}${animalPath(r)}">${escAttr(r.name || (lang === 'tr' ? 'Hayvan' : 'Animal'))}${r.city ? ' — ' + escAttr(r.city) : ''}</a></li>`).join('')}</ul>`
  : ''
const ANIMAL_LIST_TITLE = { en: 'Animals waiting for a home', tr: 'Yuva bekleyen hayvanlar' }
const homeSection = (lang, animals) => {
  const g = HOME_GOALS[lang]
  const items = g.items.map(([p, title, desc]) => `<li><a href="/${lang}${p}">${title}</a> — ${desc}</li>`).join('')
  // public/free-animal-tracker ve public/free-animal-life-cycle-printables yalnızca
  // İngilizce; linkleri de yalnızca İngilizce kopyada.
  const extra = lang === 'en' ? '<p><a href="/free-animal-tracker">Free animal tracker</a> — Follow lost and found pets and rescue reports.</p><p><a href="/free-animal-life-cycle-printables">Free animal life cycle printables</a> — Worksheets for kids to label and draw.</p><p><a href="/free-animal-tracking-app">Free animal tracking app</a> — Add Paweero to your phone and follow rescue cases.</p><p><a href="/animal-rescue-cyprus">Animal rescue in Cyprus</a> — Report, adopt, foster and find lost pets across North and South Cyprus.</p><p><a href="/adopt-a-cyprus-cat">Adopt a Cyprus cat</a> — Browse cats listed by rescuers in Cyprus and apply to adopt.</p><p><a href="/animal-care-cyprus">Animal care in Cyprus</a> — Foster, offer transport, food or medical help, or report an animal in need.</p><p><a href="/cyprus-animal-protection">Cyprus animal protection</a> — Speak up for animals in distress, foster, adopt and report animal sale listings.</p>' : ''
  return `<h1>${g.h1}</h1><p>${g.lead}</p><h2>${g.recent}</h2>${animalLinks(lang, animals.slice(0, 12))}<p><a href="/${lang}/animals">${g.browse}</a></p><h2>${g.h2}</h2><ul>${items}</ul>${extra}${HOME_ABOUT[lang]}`
}
// Ana sayfa bölümünde soru biçimindeki H2 başlıkları ("Paweero nasıl çalışır?"
// ...) ve hemen altındaki paragraf, sayfada görünen metnin aynısıyla FAQPage
// yapısal verisine çevrilir. Metin HOME_ABOUT'tan okunduğu için ikisi hep aynı
// kalır; en az 2 soru-cevap yoksa (ör. İngilizce kopya) etiket yazılmaz.
const plainText = (h) => h.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').trim()
const HOME_FAQ = Object.fromEntries(LANGS.map(lang => {
  const qa = [...HOME_ABOUT[lang].matchAll(/<h2>([^<]*\?)<\/h2><p>([\s\S]*?)<\/p>/g)]
    .map(([, q, a]) => ({ '@type': 'Question', name: plainText(q), acceptedAnswer: { '@type': 'Answer', text: plainText(a) } }))
  if (qa.length < 2) return [lang, '']
  const json = JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', inLanguage: lang, mainEntity: qa })
    .replace(/</g, '\\u003c')
  return [lang, `  <script type="application/ld+json" data-seo="faq">${json}</script>\n  </head>`]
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
      '<h2>What to include in a listing</h2><p>A listing asks for the pet\'s name, species, breed and colour, the city and area or neighbourhood, your phone number or email, and a description. If you lost your pet, you can also add a reward (optional).</p>',
      '<p>Spotted an injured or abandoned animal? <a href="/en/help">Report it fast</a>.</p>',
    ],
    '/help': [
      '<p>Spotted an injured or abandoned animal? Report it and rescuers will be notified immediately.</p>',
      '<h2>When to submit a report</h2><p>This form is only for animals needing urgent rescue — injured, sick, or in immediate danger. Not an emergency? <a href="/en/animals">Post for adoption or foster instead</a>, or <a href="/en/lost-found">report a lost or found pet instead</a>.</p>',
      '<h2>How to submit a report</h2><ol><li>Choose Submit a New Report.</li><li>Select the animal type and describe the situation.</li><li>Add a title and the location of the animal.</li><li>Upload a photo if you can (JPG or PNG, up to 10 MB).</li></ol><p>When the report is submitted, responders are notified.</p>',
      '<h2>How volunteers respond</h2><p>Active reports show animals still needing help. A volunteer selects I can help and chooses when they expect to arrive, so everyone can see that help is on the way.</p>',
      '<p>You can also report by phone: Turkey 156 (Jandarma) · KKTC 0392 444 0 156 · UAE 800 ADDA (2332).</p>',
      '<p><a href="/en/help">See active reports or submit a new report</a> — free and open to everyone.</p>',
    ],
    '/help/helped': [
      '<h2>How a report is marked as helped</h2><p>After reaching the animal, the volunteer uploads a current photo of it. The photo must show the animal\'s current condition so the reporter and our team can confirm the rescue; a report cannot be marked as helped without it.</p>',
      '<h2>Other ways to support animals</h2><p>On animal listings you can choose Offer Help and support in another way: financial support, transport, temporary shelter, medical assistance, or food and supplies.</p>',
      '<h2>Animal Rescue Turkey: how Paweero helps</h2><p>Paweero is a free platform for animal rescue in Turkey, available in Turkish and English. The animals are not kept by Paweero: it brings together the people who find an animal in need and the volunteers, foster families, adopters, veterinarians, shelters and rescue organizations who can help.</p>'
        + '<p>When an animal in Turkey is reported, volunteers nearby can coordinate transport, food, medical support or temporary care. The rescuer can then list the same animal for adoption, foster and help at the same time, so it can <a href="/en/animals">find a permanent home</a> or <a href="/en/animals/foster">a foster family</a>.</p>'
        + '<p>You can follow rescue cases with the <a href="/free-animal-tracking-app">free tracking app</a> you add to your phone\'s home screen; no GPS device is needed. Selling animals is not allowed on Paweero: if you see a sale listing, please report it. Questions? <a href="/contact">Contact Paweero</a>.</p>',
      '<p>Spotted an animal in distress that is not listed yet? <a href="/en/help">Submit a new report</a> so volunteers can respond.</p>',
    ],
    // Metinler src/Translator.jsx'teki sayfa metinleriyle (lead, how, faq) aynı.
    '/translator': [
      '<h2>What is it trying to tell you?</h2><p>Let your phone listen to a cat or a dog. Paweero recognises the kind of sound and tells you what it usually means and what to do next. You can also pick a recording or video, or choose the body-language signs you see.</p>',
      '<h2>How it works, honestly</h2><p>Animals do not speak in words, so a real translation is not possible today. What can be done reliably is recognising the kind of sound: meow, purr, hiss, yowl, bark, growl, whimper, howl. Paweero does that on your phone with an open sound-recognition model.</p><p>The meaning shown is what that sound usually signals, taken from what is known about cat and dog behaviour. The same sound can mean different things, which is why every result says "probably" and tells you what to look at next. It is not a medical tool.</p>',
      '<h2>Is it really free?</h2><p>Yes. No sign-up, no limits, no ads.</p>',
      '<h2>Do you record or keep my audio?</h2><p>No. The sound is analysed inside your browser and is gone when you close the page.</p>',
      '<h2>Which animals does it understand?</h2><p>Cats and dogs. Other animals are not supported yet.</p>',
      '<p>Does the animal seem hurt, trapped or alone? <a href="/en/help">Report it</a> so someone nearby can help.</p>',
    ],
  },
  tr: {
    '/animals': [
      '<p>Sahiplenmek veya geçici bakım için hayvan bul.</p>',
      '<h2>Sahiplenme nasıl işler?</h2><p>Hayvanın ilanını aç ve Sahiplenme Başvurusu\'nu seç. Başvuruda evin (konut tipi, mülkiyet, dış alan, çocuk, kişi sayısı), hayvanlarla deneyimin ve bu hayvanı neden sahiplenmek istediğin sorulur.</p>',
      '<ol><li>Başvuru alındı — başvurun sistemimizde.</li><li>Ekip incelemesi — profilini değerlendiriyoruz.</li><li>Karar e-postayla bildirilir — 3–5 iş günü içinde yanıt gönderilir.</li><li>Ev ziyareti — onaydan önce kısa bir ziyaret ayarlanabilir.</li></ol>',
      '<h2>Sahiplenme Profili Oluştur</h2><p>Hayvan sahiplerine eviniz hakkında bilgi ver; hayvanlarını emanet etmek konusunda kendilerini güvende hissetsinler.</p>',
      '<h2>Hayvan İlanı Ver</h2><p>Bir hayvan için ilan ver — aynı anda sahiplenme, geçici bakım ve/veya yardım için uygun olabilir.</p>',
      '<p>Kendi hayvanını mı arıyorsun? <a href="/tr/lost-found">Kayıp ve bulunan hayvan ilanlarına bak</a> ya da kayıp ilanı ver.</p>',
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
      '<h2>İlana neler yazılır?</h2><p>İlanda hayvanın adı, türü, ırkı ve rengi, şehir ile semt ya da mahalle, telefon numaran veya e-postan ve bir açıklama istenir. Hayvanını kaybettiysen isteğe bağlı olarak ödül de ekleyebilirsin.</p>',
      '<p>Yaralı ya da terk edilmiş bir hayvan mı gördün? <a href="/tr/help">Hemen bildir</a>.</p>',
    ],
    '/help': [
      '<p>Yaralı ya da terk edilmiş bir hayvan gördün mü? Bildir, kurtarma ekibi hemen haberdar edilsin.</p>',
      '<h2>Ne zaman bildirim gönderilir?</h2><p>Bu form sadece acil kurtarmaya ihtiyacı olan hayvanlar içindir — yaralı, hasta veya tehlikede olanlar. Acil bir durum değil mi? <a href="/tr/animals">Bunun yerine sahiplenme ya da geçici bakım ilanı ver</a> veya <a href="/tr/lost-found">kayıp/bulunan ilanı ver</a>.</p>',
      '<h2>Bildirim nasıl gönderilir?</h2><ol><li>Yeni Bildirim Gönder\'i seç.</li><li>Hayvan türünü seç ve durumu anlat.</li><li>Bir başlık ve hayvanın konumunu ekle.</li><li>Mümkünse bir fotoğraf yükle (JPG veya PNG, en fazla 10 MB).</li></ol><p>Bildirim gönderildiğinde kurtarma ekibi haberdar edilir.</p>',
      '<h2>Gönüllüler nasıl yanıt verir?</h2><p>Aktif bildirimler hâlâ yardım bekleyen hayvanları gösterir. Bir gönüllü Yardım edebilirim\'i seçip ne zaman ulaşabileceğini belirtir; böylece herkes yardımın yolda olduğunu görür.</p>',
      '<p>Telefonla da bildirebilirsin: Türkiye 156 (Jandarma) · KKTC 0392 444 0 156 · BAE 800 ADDA (2332).</p>',
      '<p><a href="/tr/help">Aktif bildirimleri gör ya da yeni bildirim gönder</a> — ücretsiz ve herkese açık.</p>',
    ],
    '/help/helped': [
      '<h2>Bir bildirim nasıl yardım edildi olarak işaretlenir?</h2><p>Hayvana ulaşan gönüllü, onun güncel bir fotoğrafını yükler. Fotoğraf, bildireni ve ekibimizi kurtarmadan emin kılmak için hayvanın mevcut durumunu göstermelidir; fotoğraf olmadan bildirim yardım edildi olarak işaretlenemez.</p>',
      '<h2>Hayvanlara başka nasıl destek olunur?</h2><p>Hayvan ilanlarında Yardım Teklif Et\'i seçerek başka bir şekilde destek olabilirsin: maddi destek, ulaşım, geçici barınak, tıbbi yardım ya da mama ve malzeme.</p>',
      '<p>Henüz listelenmemiş tehlikedeki bir hayvan mı gördün? <a href="/tr/help">Yeni bildirim gönder</a>, gönüllüler yanıt verebilsin.</p>',
      '<p>Bulduğun hayvan yaralı değil ama sahibini mi arıyor? <a href="/tr/lost-found">Bulunan hayvan ilanı ver</a>, ailesine kavuşmasına yardımcı ol.</p>',
    ],
    '/translator': [
      '<h2>Sana ne anlatmaya çalışıyor?</h2><p>Telefonun bir kediyi ya da köpeği dinlesin. Paweero sesin türünü tanır, genellikle ne anlama geldiğini ve ne yapman gerektiğini söyler. Bir kayıt ya da video da seçebilir, gördüğün vücut dili işaretlerini işaretleyebilirsin.</p>',
      '<h2>Nasıl çalışıyor, dürüstçe</h2><p>Hayvanlar kelimelerle konuşmaz; bu yüzden gerçek bir çeviri bugün mümkün değil. Güvenilir biçimde yapılabilen şey sesin türünü tanımak: miyav, mırlama, tıslama, feryat, havlama, hırlama, inleme, uluma. Paweero bunu açık bir ses tanıma modeliyle telefonunda yapıyor.</p><p>Gösterilen anlam, o sesin genellikle neye işaret ettiğidir ve kedi ile köpek davranışı hakkında bilinenlere dayanır. Aynı ses farklı anlamlara gelebilir; her sonucun "muhtemelen" demesi ve sırada neye bakacağını söylemesi bundan. Tıbbi bir araç değildir.</p>',
      '<h2>Gerçekten ücretsiz mi?</h2><p>Evet. Üyelik yok, sınır yok, reklam yok.</p>',
      '<h2>Sesimi kaydediyor ya da saklıyor musunuz?</h2><p>Hayır. Ses tarayıcının içinde çözümlenir ve sayfayı kapattığında kaybolur.</p>',
      '<h2>Hangi hayvanları anlıyor?</h2><p>Kediler ve köpekler. Diğer hayvanlar henüz desteklenmiyor.</p>',
      '<p>Hayvan yaralı, mahsur ya da yalnız mı görünüyor? <a href="/tr/help">Bildir</a>, yakındaki biri yardım edebilsin.</p>',
    ],
  },
}
// Giriş metninin sonundaki ilgili sayfa linkleri (NAV_LABELS'taki etiketlerle).
const INTRO_LINKS = {
  '/animals':        ['/animals/foster', '/lost-found', '/help', '/translator'],
  '/animals/foster': ['/animals', '/lost-found', '/help', '/translator'],
  '/lost-found':     ['/help', '/animals', '/animals/foster'],
  '/help':           ['/help/helped', '/lost-found', '/animals'],
  '/help/helped':    ['/help', '/animals', '/animals/foster'],
  '/translator':     ['/help', '/lost-found', '/animals'],
}
const INTRO_LINKS_TITLE = { en: 'Also on Paweero', tr: "Paweero'da ayrıca" }
const pageIntro = (lang, path, desc, animals) => {
  const parts = PAGE_INTRO[lang][path]
  if (!parts) return ''
  const list = path === '/animals' && animals.length
    ? `<h2>${ANIMAL_LIST_TITLE[lang]}</h2>${animalLinks(lang, animals)}` : ''
  const links = INTRO_LINKS[path].map(p => {
    const i = PRERENDER_ROUTES.findIndex(r => r.path === p)
    return `<li><a href="/${lang}${p}">${NAV_LABELS[lang][i]}</a></li>`
  }).join('')
    // Ana sayfaya açıklayıcı metinli link (metin: ana sayfanın H1'i, HOME_GOALS).
    // Menüdeki "Ana Sayfa" linki tek başına sayfanın konusunu anlatmıyordu.
    + `<li><a href="/${lang}">${HOME_GOALS[lang].h1.replace(/\.$/, '')}</a></li>`
  return `<section data-seo="intro" style="font-family:sans-serif;padding:0 20px 16px"><p>${desc}</p>${parts.join('')}${list}<h2>${INTRO_LINKS_TITLE[lang]}</h2><ul>${links}</ul></section>`
}

const escAttr = (v) => String(v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function prerenderPlugin() {
  return {
    name: 'paweero-prerender',
    apply: 'build',
    async closeBundle() {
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
      const animals = await activeAnimals()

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
              ? [/(?<=<section data-seo="home"[^>]*>)[\s\S]*?(?=<\/section>)/, homeSection(lang, animals)]
              : [/<section data-seo="home"[^>]*>[\s\S]*?<\/section>/,
                 `<h1 data-seo="h1" style="font-family:sans-serif;padding:0 20px;font-size:24px">${escAttr(meta.title.split(' | ')[0])}</h1>${pageIntro(lang, r.path, desc, animals)}`],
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
          if (r.key === 'home' && HOME_FAQ[lang]) swaps.push([/<\/head>/, HOME_FAQ[lang]])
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
