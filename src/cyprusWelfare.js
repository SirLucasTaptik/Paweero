// ─────────────────────────────────────────────────────────────────────────────
// PAWEERO — KIBRIS HAYVAN REFAHI SAYFASI (/cyprus-animal-welfare)
//
// Sayfanın tek içerik kaynağı. Hem uygulama (src/App.jsx) hem de build adımı
// (vite.config.js, prerender) aynı HTML'i buradan alır: JavaScript çalıştırmayan
// tarayıcılar ve arama botları ilk HTML'de metnin tamamını görür, uygulama
// açılınca aynı metin çizilir — iki kopya birbirinden kopmaz.
//
// Yalnızca sitede zaten bulunan bilgiler kullanıldı: platformun bölümleri
// (sahiplen, geçici bakım, kayıp & bulunan, bildir, yardım edilenler), Kıbrıs
// için uygulamadaki şehir listesi (src/App.jsx PROVINCES) ve kurumsal sayfadaki
// iletişim bilgisi (src/About.jsx ABOUT_CONFIG). Rakam, ödül, yorum yok.
// ─────────────────────────────────────────────────────────────────────────────
// İletişim: src/About.jsx ABOUT_CONFIG.phone ile aynı numara. About.jsx JSX
// içerdiği için build adımı (vite.config.js) onu içe aktaramıyor; numara
// değişirse iki yerde de güncellenmeli.
const CONTACT = { phone: "+971 58 103 3420", phoneHref: "tel:+971581033420" };

export const CYPRUS_SEGMENT = "cyprus-animal-welfare";

const C = {
  en: {
    kicker: "Paweero in Cyprus",
    h1: "Cyprus Animal Welfare",
    lead: "Paweero is a free platform for Cyprus animal welfare. It brings people who want to help animals on the island together in one place: you can report an animal in distress, foster or adopt a rescued animal, and post a lost or found pet.",
    sections: [
      { h2: "What is this page for, and who is it for?", p: [
        "Animal rescue in Cyprus often happens through scattered social media posts and private messages, which makes it hard to see who needs help and who has already stepped in. Paweero gathers these efforts on one platform so that a report can turn into real help.",
        "It is for anyone on the island who cares about animals: residents and visitors who spot an animal in need, volunteers, foster families, adopters, veterinarians, shelters and rescue organisations. Using Paweero is free.",
      ] },
      { h2: "How it works, step by step", list: [
        "<strong>Report.</strong> Someone sees an injured, sick or abandoned animal and posts it on the <a href=\"/en/help\">Report</a> page.",
        "<strong>Connect.</strong> People nearby see the rescue call and offer help.",
        "<strong>Rescue and care.</strong> Volunteers organise transport, food, veterinary support or temporary care.",
        "<strong>Foster or adopt.</strong> The animal can be listed on <a href=\"/en/animals\">Adopt &amp; Foster</a> to find a temporary or permanent home.",
        "<strong>Helped.</strong> Resolved cases move to the <a href=\"/en/help/helped\">Rescued Animals</a> page so everyone can see the outcome.",
      ] },
      { h2: "Where in Cyprus?", p: [
        "Paweero covers the whole island. Listings can be filtered by location, including Nicosia (Lefkoşa), Kyrenia (Girne), Limassol, Larnaca, Paphos, Famagusta (Gazimağusa), Güzelyurt, İskele and Lefke, so you can focus on animals close to you.",
      ] },
      { h2: "Ways to help animals in Cyprus", list: [
        "<a href=\"/en/animals\">Adopt a rescued animal</a> and give it a permanent home.",
        "<a href=\"/en/animals/foster\">Foster an animal</a> if you can offer a temporary home while it waits for adoption.",
        "<a href=\"/en/lost-found\">Lost &amp; Found</a>: post a missing pet or an animal you have found, so owners and finders can reach each other.",
        "<a href=\"/en/help\">Report an animal in distress</a> and follow active rescue calls near you.",
      ] },
      { h2: "Why Paweero?", p: [
        "Paweero is built for animal rescue rather than general classifieds. Reports, foster offers, adoption applications and lost &amp; found posts live side by side, so one case can move from a first report to a safe home without getting lost between different chats and groups. The platform is available in English and Turkish, which suits the mix of languages spoken in Cyprus.",
      ] },
      { h2: "Examples of animals that have been helped", p: [
        "Instead of describing cases here, we show them as they happen. Every rescue call that has been resolved on the platform appears on the <a href=\"/en/help/helped\">Rescued Animals</a> page, and animals currently waiting for a home are listed on <a href=\"/en/animals\">Adopt &amp; Foster</a>.",
      ] },
    ],
    faqTitle: "Frequently asked questions",
    faq: [
      ["Is Paweero free to use in Cyprus?", "Yes. Reporting an animal, posting a listing, fostering and adopting through Paweero are free."],
      ["I found an injured or abandoned animal in Cyprus. What should I do?", "Post it on the Report page with its location and a short description so people nearby can see the call and offer help. If the animal needs urgent treatment, also contact the nearest veterinarian."],
      ["Can I foster an animal without adopting it?", "Yes. The Foster page lists animals that are looking for temporary care. Fostering gives an animal a safe place to stay until it finds a permanent home."],
      ["Which parts of Cyprus does Paweero cover?", "The whole island. You can filter listings by location, for example Nicosia, Kyrenia, Limassol, Larnaca, Paphos or Famagusta."],
      ["My pet is missing in Cyprus. Can Paweero help?", "You can post your pet on the Lost & Found page and browse animals that others have found."],
    ],
    contactTitle: "Get in touch",
    contactBody: "Are you a volunteer, veterinarian, shelter or rescue organisation in Cyprus and want to work with Paweero? We would love to hear from you.",
    call: "Call",
    reportCta: "Report an animal",
    aboutCta: "About Paweero",
  },

  tr: {
    kicker: "Kıbrıs'ta Paweero",
    h1: "Kıbrıs Hayvan Refahı (Cyprus Animal Welfare)",
    lead: "Paweero, Kıbrıs'ta hayvan refahı için ücretsiz bir platform. Adadaki hayvanlara yardım etmek isteyen insanları tek bir yerde buluşturur: tehlikedeki bir hayvanı bildirebilir, kurtarılmış bir hayvana geçici bakım verebilir ya da onu sahiplenebilir, kayıp veya bulunan bir hayvan için ilan verebilirsin.",
    sections: [
      { h2: "Bu sayfa ne için, kimin için?", p: [
        "Kıbrıs'ta hayvan kurtarma çoğu zaman dağınık sosyal medya paylaşımları ve özel mesajlarla yürür; kimin yardıma ihtiyacı olduğunu, kimin harekete geçtiğini görmek zorlaşır. Paweero bu çabaları tek bir platformda toplar, böylece bir bildirim gerçek bir yardıma dönüşebilir.",
        "Adada hayvanları önemseyen herkes için: yardıma ihtiyacı olan bir hayvan gören adalılar ve ziyaretçiler, gönüllüler, geçici bakım aileleri, sahiplenenler, veteriner hekimler, barınaklar ve kurtarma kuruluşları. Paweero'yu kullanmak ücretsiz.",
      ] },
      { h2: "Adım adım nasıl işler?", list: [
        "<strong>Bildir.</strong> Biri yaralı, hasta ya da terk edilmiş bir hayvan görür ve <a href=\"/tr/help\">Bildir</a> sayfasında paylaşır.",
        "<strong>Bağlan.</strong> Yakındaki insanlar yardım çağrısını görür ve yardım teklif eder.",
        "<strong>Kurtarma ve bakım.</strong> Gönüllüler ulaşımı, mamayı, veteriner desteğini ya da geçici bakımı örgütler.",
        "<strong>Geçici bakım ya da sahiplenme.</strong> Hayvan, geçici ya da kalıcı bir yuva bulmak için <a href=\"/tr/animals\">Sahiplen &amp; Bakım</a> sayfasında ilan edilebilir.",
        "<strong>Yardım edildi.</strong> Çözülen vakalar <a href=\"/tr/help/helped\">Yardım Edilen Hayvanlar</a> sayfasına geçer; sonucu herkes görebilir.",
      ] },
      { h2: "Kıbrıs'ın neresinde?", p: [
        "Paweero adanın tamamında kullanılabilir. İlanlar konuma göre süzülebilir; Lefkoşa, Girne, Limassol, Larnaka, Baf (Paphos), Gazimağusa, Güzelyurt, İskele ve Lefke bunlardan bazıları. Böylece sana yakın hayvanlara odaklanabilirsin.",
      ] },
      { h2: "Kıbrıs'taki hayvanlara nasıl yardım edebilirsin?", list: [
        "<a href=\"/tr/animals\">Kurtarılmış bir hayvanı sahiplen</a> ve ona kalıcı bir yuva ver.",
        "Sahiplenilmeyi beklerken geçici bir yuva sunabiliyorsan <a href=\"/tr/animals/foster\">geçici bakım ver</a>.",
        "<a href=\"/tr/lost-found\">Kayıp &amp; Bulunan</a>: kaybolan hayvanını ya da bulduğun bir hayvanı paylaş, sahipler ve bulanlar birbirine ulaşsın.",
        "<a href=\"/tr/help\">Tehlikedeki bir hayvanı bildir</a> ve yakınındaki aktif kurtarma çağrılarını takip et.",
      ] },
      { h2: "Neden Paweero?", p: [
        "Paweero genel bir ilan sitesi değil, hayvan kurtarma için kuruldu. Bildirimler, geçici bakım teklifleri, sahiplenme başvuruları ve kayıp ilanları yan yana durur; bir vaka ilk bildirimden güvenli bir yuvaya kadar farklı sohbetler ve gruplar arasında kaybolmadan ilerleyebilir. Platform Türkçe ve İngilizce kullanılabiliyor; bu da Kıbrıs'ta konuşulan dillere uyuyor.",
      ] },
      { h2: "Yardım edilen hayvanlardan örnekler", p: [
        "Vakaları burada anlatmak yerine gerçekleştikçe gösteriyoruz. Platformda çözüme kavuşan her yardım çağrısı <a href=\"/tr/help/helped\">Yardım Edilen Hayvanlar</a> sayfasında, şu an yuva bekleyen hayvanlar ise <a href=\"/tr/animals\">Sahiplen &amp; Bakım</a> sayfasında yer alıyor.",
      ] },
    ],
    faqTitle: "Sıkça sorulan sorular",
    faq: [
      ["Paweero'yu Kıbrıs'ta kullanmak ücretsiz mi?", "Evet. Paweero üzerinden hayvan bildirmek, ilan vermek, geçici bakım vermek ve sahiplenmek ücretsiz."],
      ["Kıbrıs'ta yaralı ya da terk edilmiş bir hayvan buldum. Ne yapmalıyım?", "Hayvanı konumu ve kısa bir açıklamayla Bildir sayfasında paylaş; yakındaki insanlar çağrıyı görüp yardım teklif edebilir. Hayvanın acil tedaviye ihtiyacı varsa en yakın veteriner hekime de başvur."],
      ["Sahiplenmeden geçici bakım verebilir miyim?", "Evet. Geçici Bakım sayfasında geçici bakım arayan hayvanlar listelenir. Geçici bakım, hayvana kalıcı yuvasını bulana kadar güvenli bir yer sağlar."],
      ["Paweero Kıbrıs'ın hangi bölgelerinde kullanılabiliyor?", "Adanın tamamında. İlanları konuma göre süzebilirsin; örneğin Lefkoşa, Girne, Limassol, Larnaka, Baf ya da Gazimağusa."],
      ["Kıbrıs'ta evcil hayvanım kayboldu. Paweero yardımcı olabilir mi?", "Kayıp & Bulunan sayfasında hayvanın için ilan verebilir, başkalarının bulduğu hayvanlara göz atabilirsin."],
    ],
    contactTitle: "İletişime geç",
    contactBody: "Kıbrıs'ta bir gönüllü, veteriner hekim, barınak ya da kurtarma kuruluşu musun ve Paweero ile birlikte çalışmak mı istiyorsun? Seni dinlemek isteriz.",
    call: "Ara",
    reportCta: "Hayvan bildir",
    aboutCta: "Paweero Hakkında",
  },
};

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Sayfanın gövdesi. Uygulamadaki .about / .ab-* stilleri kullanılır (ABOUT_STYLES
// her zaman yüklü); JS'siz görünümde stil yoktur, metin yine okunur.
export function cyprusWelfareHtml(lang) {
  const c = C[lang] || C.en;
  const L = C[lang] ? lang : "en";
  const sections = c.sections.map(s => `<section class="ab-sec"><div class="ab-wrap"><h2 class="ab-h2">${s.h2}</h2>${
    (s.p || []).map(p => `<p class="ab-p">${p}</p>`).join("")}${
    s.list ? `<ul class="ab-p">${s.list.map(li => `<li>${li}</li>`).join("")}</ul>` : ""}</div></section>`).join("");
  const faq = c.faq.map(([q, a]) => `<h3 class="ab-h3">${esc(q)}</h3><p class="ab-p">${esc(a)}</p>`).join("");
  return `<div class="about" data-seo="cyprus">`
    + `<header class="ab-hero"><div class="ab-wrap ab-hero-in"><p class="ab-kicker">${c.kicker}</p><h1 class="ab-h1">${c.h1}</h1><p class="ab-lead">${c.lead}</p>`
    + `<div class="ab-cta"><a class="btn btn-dark" href="/${L}/help">${c.reportCta}</a> <a class="btn btn-outline" href="#contact">${c.contactTitle}</a></div></div></header>`
    + sections
    + `<section class="ab-sec ab-tint"><div class="ab-wrap"><h2 class="ab-h2">${c.faqTitle}</h2>${faq}</div></section>`
    + `<section class="ab-sec" id="contact"><div class="ab-wrap"><h2 class="ab-h2">${c.contactTitle}</h2><p class="ab-p">${c.contactBody}</p>`
    + `<div class="ab-cta"><a class="btn btn-dark" href="${CONTACT.phoneHref}">${c.call} · ${CONTACT.phone}</a> <a class="btn btn-outline" href="/${L}/about">${c.aboutCta}</a></div></div></section>`
    + `</div>`;
}

// SSS yapısal verisi (FAQPage) — sayfada görünen soru ve cevaplarla birebir aynı.
export function cyprusFaqJsonLd(lang) {
  const c = C[lang] || C.en;
  return JSON.stringify({
    "@context": "https://schema.org", "@type": "FAQPage",
    mainEntity: c.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  }).replace(/</g, "\\u003c");
}
