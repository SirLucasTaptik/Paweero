// Sayfa başlıkları ve açıklamaları. Hem uygulama (src/App.jsx) hem de build
// adımı (vite.config.js) buradan okur: build, sabit sayfaların ilk HTML'ine bu
// başlığı ve canonical'ı yazar; böylece JavaScript çalıştırmayan tarayıcılar
// her sayfayı ana sayfa sanmaz. Metin tek yerde durur, iki kopya birbirinden kopmaz.
// Ülke sayısı dışarıdan verilir; ülke listesi src/App.jsx'teki COUNTRIES.
export function pageMeta(COUNTRY_COUNT) {
  const PAGE_META = {
    notfound: {
      en: { title:"Page not found | Paweero",
            desc:"This page or listing is no longer available." },
      tr: { title:"Sayfa bulunamadı | Paweero",
            desc:"Bu sayfa ya da ilan artık mevcut değil." },
    },
    home: {
      en: { title:"Paweero — Free Animal Welfare Platform: Turkey, Cyprus, Gulf",
            desc:`Adopt, foster, find a pet sitter, post a lost & found, or report animals in distress. Free across ${COUNTRY_COUNT} countries including Turkey, Cyprus, the UAE and the US.` },
      tr: { title:"Paweero — Türkiye, Kıbrıs ve Körfez için Ücretsiz Hayvan Refahı Platformu",
            desc:`Sahiplen, geçici bakım ver, bakıcı bul, kayıp ilanı ver ya da tehlikedeki hayvanları bildir. Türkiye, Kıbrıs, BAE ve ABD dahil ${COUNTRY_COUNT} ülkede ücretsiz.` },
    },
    animals: {
      en: { title:"Adopt or Foster an Animal | Paweero",
            desc:`Browse animals waiting for adoption or foster care. Free listings from rescuers and shelters in ${COUNTRY_COUNT} countries.` },
      tr: { title:"Sahiplen ya da Geçici Bakım Ver | Paweero",
            desc:`Sahiplenilmeyi veya geçici bakımı bekleyen hayvanlara göz at. ${COUNTRY_COUNT} ülkeden ücretsiz ilanlar.` },
    },
    lostfound: {
      en: { title:"Lost & Found Pets | Paweero",
            desc:`Report a lost pet or an animal you have found. Free lost and found listings across ${COUNTRY_COUNT} countries.` },
      tr: { title:"Kayıp ve Bulunan Hayvanlar | Paweero",
            desc:`Kaybolan hayvanını bildir ya da bulduğun bir hayvanı paylaş. ${COUNTRY_COUNT} ülkede ücretsiz kayıp ilanları.` },
    },
    about: {
      en: { title:"About Paweero | Animal Rescue & Welfare Platform",
            desc:"Paweero connects people, volunteers, foster families, adopters, veterinarians and organizations to make animal rescue and welfare more connected, transparent and effective." },
      tr: { title:"Paweero Hakkında | Hayvan Kurtarma ve Refah Platformu",
            desc:"Paweero; insanları, gönüllüleri, geçici bakım ailelerini, sahiplenenleri, veteriner hekimleri ve kurumları buluşturarak hayvan kurtarmayı daha bağlantılı, şeffaf ve etkili kılıyor." },
    },
    translator: {
      // h1: ilk HTML'deki H1 başlıktan ayrı tutulur (Google sayfayı bu H1 ile eşleştiriyor).
      en: { title:"Free Animal Translator for Cats & Dogs | Paweero",
            h1:"Free Cat & Dog Translator — What Is My Pet Saying?",
            desc:"Free animal translator for cats and dogs. Paweero recognises the sound — meow, purr, hiss, bark, growl, whimper, howl — and tells you what it usually means." },
      tr: { title:"Ücretsiz Kedi ve Köpek Çevirmeni — Ne Demek İstiyor? | Paweero",
            desc:"Telefonun bir kediyi ya da köpeği dinlesin. Paweero sesi tanır — miyav, mırlama, tıslama, havlama, hırlama, inleme, uluma — ve genellikle ne anlama geldiğini söyler. Ücretsiz, üyeliksiz, ses telefonundan çıkmaz." },
    },
    help: {
      en: { title:"Report an Animal in Distress | Paweero",
            desc:"Report injured, sick or abandoned animals and see active rescue calls near you. Free and open to everyone." },
      tr: { title:"Tehlikedeki Hayvanı Bildir | Paweero",
            desc:"Yaralı, hasta ya da terk edilmiş hayvanları bildir, yakınındaki aktif kurtarma çağrılarını gör. Ücretsiz ve herkese açık." },
    },
  };

  // Varsayılan olmayan alt görünümlerin kendi başlığı olur; aksi hâlde /animals ile
  // /animals/foster aynı başlığı taşır ve Google ikisini kopya sayar.
  const SUB_META = {
    "animals/foster": {
      en: { title:"Foster an Animal | Paweero",
            desc:`Offer a temporary home to an animal in need. Browse animals looking for foster care across ${COUNTRY_COUNT} countries.` },
      tr: { title:"Geçici Bakım Ver | Paweero",
            desc:`İhtiyacı olan bir hayvana geçici yuva ol. ${COUNTRY_COUNT} ülkede geçici bakım bekleyen hayvanlara göz at.` },
    },
    "help/helped": {
      en: { title:"Rescued Animals | Paweero",
            desc:"Animals that were reported in distress and have since been helped. See what the community has resolved." },
      tr: { title:"Yardım Edilen Hayvanlar | Paweero",
            desc:"Tehlikede olduğu bildirilen ve yardım ulaştırılan hayvanlar. Topluluğun çözüme kavuşturduğu ilanlar." },
    },
  };

  return { PAGE_META, SUB_META };
}
