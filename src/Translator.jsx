// ─────────────────────────────────────────────────────────────────────────────
// PAWEERO — HAYVAN ÇEVİRMENİ (/translator)
//
// Bu sayfa gerçek bir "çeviri" yapmıyor ve yaptığını da söylemiyor. İki şey
// yapıyor:
//   1. Sesi dinle — kedinin ya da köpeğin çıkardığı sesin TÜRÜNÜ telefonda
//      tanır (miyav, mırlama, tıslama, havlama, hırlama, inleme, uluma) ve o
//      sesin genellikle ne anlama geldiğini söyler. Motor: translator-engine.js
//   2. Vücut dili — kullanıcı gördüğü işaretleri seçer, kurallar bir ruh hâli
//      önerir. Burada yapay zekâ yok; aşağıdaki BODY tablosu her şeydir.
//
// Metinler bilerek temkinli: "muhtemelen", "olabilir". Bir refah platformunun
// uydurma bir kesinlikle konuşması hem yanlış hem tehlikeli olur — biri bu
// sayfaya güvenip korkmuş bir sokak hayvanına elini uzatabilir. O yüzden hiçbir
// sonuç "sevebilirsin" demez ve her sonuç ne yapılacağını söyler.
//
// About.jsx ile aynı düzen: içerik en üstte, bileşenler altta, stiller en sonda.
// ─────────────────────────────────────────────────────────────────────────────
import React, { useEffect, useMemo, useRef, useState } from "react";

const MAX_RECORD_MS = 8000;
const MIN_RECORD_MS = 1200;
const MAX_FILE_BYTES = 60 * 1024 * 1024;

// ── SESLER ───────────────────────────────────────────────────────────────────
// cta: "strong" → kırmızı Bildir düğmesi, "soft" → koşullu bir satır, yok → hiç.
const SOUNDS = {
  meow: {
    emoji: "🐱", cta: null,
    en: { name: "Meow", means: "Talking to a person: asking for attention, food, a door to be opened, or just saying hello.",
          more: "Adult cats meow mostly at humans, not at each other. The same meow can mean different things, so look at what the cat is doing.",
          todo: ["Check the basics first: food, water, a closed door, a dirty litter tray.",
                 "Loud, non-stop meowing can mean stress, hunger or pain.",
                 "A kitten crying alone outdoors may have lost its mother. Watch from a distance before you step in."] },
    tr: { name: "Miyav", means: "Bir insana sesleniyor: ilgi, mama, kapının açılması ya da sadece selam.",
          more: "Yetişkin kediler miyavı çoğunlukla insanlara karşı kullanır, birbirlerine değil. Aynı miyav farklı anlamlara gelebilir; kedinin o an ne yaptığına bak.",
          todo: ["Önce temel ihtiyaçlara bak: mama, su, kapalı bir kapı, kirli kum kabı.",
                 "Yüksek sesli ve hiç durmayan miyav stres, açlık ya da ağrı olabilir.",
                 "Sokakta tek başına ağlayan bir yavru annesini kaybetmiş olabilir. Müdahale etmeden önce uzaktan izle."] },
  },
  purr: {
    emoji: "😌", cta: null,
    en: { name: "Purr", means: "Usually relaxed and content.",
          more: "Not always, though. Cats also purr when they are anxious, unwell or in pain, as a way of soothing themselves.",
          todo: ["If the body is loose and the eyes are half closed, it is comfort.",
                 "If the cat is hunched, hiding or not eating while purring, treat it as a warning sign and see a vet."] },
    tr: { name: "Mırlama", means: "Çoğunlukla rahat ve memnun.",
          more: "Ama her zaman değil. Kediler kaygılıyken, hastayken ya da ağrı çekerken de kendini yatıştırmak için mırlayabilir.",
          todo: ["Vücudu gevşek, gözleri yarı kapalıysa keyfi yerinde demektir.",
                 "Mırlarken büzülmüş duruyor, saklanıyor ya da yemiyorsa bunu uyarı say ve veterinere danış."] },
  },
  hiss: {
    emoji: "🙀", cta: "soft",
    en: { name: "Hiss", means: "A warning: frightened or feeling threatened, and asking for distance.",
          more: "A hiss is defensive. The cat is telling you it does not want to fight, but will if it is pushed.",
          todo: ["Stop and step back. Do not reach out or try to pick it up.",
                 "Leave it a clear way out; a cornered cat is the one that scratches.",
                 "Look away and stay quiet until it calms down."] },
    tr: { name: "Tıslama", means: "Uyarı: korkmuş ya da tehdit altında hissediyor, mesafe istiyor.",
          more: "Tıslama savunma amaçlıdır. Kedi kavga etmek istemediğini ama sıkıştırılırsa edeceğini söylüyor.",
          todo: ["Dur ve bir adım geri çekil. Elini uzatma, kucağına almaya çalışma.",
                 "Kaçabileceği bir yol bırak; tırmalayan kedi, köşeye sıkışmış kedidir.",
                 "Gözünü ondan çek ve sakinleşene kadar sessiz kal."] },
  },
  caterwaul: {
    emoji: "😿", cta: "soft",
    en: { name: "Yowl", means: "A long, wailing call: looking for a mate, a stand-off with another cat, or distress.",
          more: "Unneutered cats yowl in mating season. In an older or injured cat, the same sound can mean pain or confusion.",
          todo: ["Two cats facing each other: do not put your hands between them.",
                 "A single cat yowling again and again, especially if it looks hurt, needs to be checked.",
                 "Neutering stops most mating calls."] },
    tr: { name: "Feryat", means: "Uzun, ağlar gibi bir çağrı: eş arıyor, başka bir kediyle gergin ya da sıkıntıda.",
          more: "Kısırlaştırılmamış kediler çiftleşme döneminde böyle bağırır. Yaşlı ya da yaralı bir kedide aynı ses ağrı ya da şaşkınlık anlamına gelebilir.",
          todo: ["Karşı karşıya duran iki kediyse aralarına elini sokma.",
                 "Tek başına ve tekrar tekrar bağıran, özellikle yaralı görünen bir kedinin kontrol edilmesi gerekir.",
                 "Kısırlaştırma, çiftleşme çağrılarının çoğunu bitirir."] },
  },
  bark: {
    emoji: "🐶", cta: null,
    en: { name: "Bark", means: "Trying to get something across, but a bark alone does not say what: alert, excitement, play, wanting attention or being left alone.",
          more: "Rhythm and body tell the rest. Fast and repeated with a stiff body is an alarm; spaced out with a loose, bouncy body is play.",
          todo: ["Look at the body before you move closer.",
                 "Stiff posture, hard stare or raised hackles: keep your distance.",
                 "A dog barking for hours alone may be distressed or stuck."] },
    tr: { name: "Havlama", means: "Bir şey anlatmaya çalışıyor ama havlama tek başına neyi anlattığını söylemez: uyarı, heyecan, oyun, ilgi isteği ya da yalnızlık.",
          more: "Gerisini ritim ve vücut söyler. Hızlı, üst üste ve vücut kaskatıysa alarmdır; aralıklı ve vücut gevşek, zıplıyorsa oyundur.",
          todo: ["Yaklaşmadan önce vücuduna bak.",
                 "Kaskatı duruş, sabit bakış ya da kabarmış sırt tüyleri varsa mesafeni koru.",
                 "Saatlerce tek başına havlayan bir köpek sıkıntıda ya da bir yerde mahsur kalmış olabilir."] },
  },
  yip: {
    emoji: "🐕", cta: "soft",
    en: { name: "Yip", means: "A short, high-pitched bark: usually excitement or asking for attention.",
          more: "A single sharp yelp out of nowhere is different: it often means sudden pain or fright.",
          todo: ["Playful and bouncy: it wants to engage.",
                 "One sudden yelp, then limping or licking one spot: something hurts."] },
    tr: { name: "Tiz havlama", means: "Kısa ve tiz bir havlama: genellikle heyecan ya da ilgi isteği.",
          more: "Birdenbire gelen tek ve keskin bir ciyaklama farklıdır: çoğu zaman ani ağrı ya da korku demektir.",
          todo: ["Oyuncu ve zıplıyorsa seninle ilgilenmek istiyordur.",
                 "Tek bir ani ciyaklamadan sonra topallıyor ya da bir yerini yalıyorsa canı yanıyordur."] },
  },
  howl: {
    emoji: "🐺", cta: "soft",
    en: { name: "Howl", means: "A long-distance call: answering other dogs or a siren, or calling out because it is alone.",
          more: "Dogs left alone often howl out of separation anxiety. Some breeds simply howl more.",
          todo: ["If it stops when the siren does, it was just answering.",
                 "Howling for hours when left alone points to loneliness or anxiety.",
                 "A dog howling from one fixed spot may be tied up or trapped."] },
    tr: { name: "Uluma", means: "Uzak mesafe çağrısı: başka köpeklere ya da bir sirene karşılık veriyor, ya da yalnız olduğu için sesleniyor.",
          more: "Yalnız bırakılan köpekler çoğu zaman ayrılık kaygısıyla ular. Bazı ırklar zaten daha çok ular.",
          todo: ["Siren kesilince susuyorsa sadece karşılık veriyordu.",
                 "Yalnız kaldığında saatlerce uluyorsa yalnızlık ya da kaygı vardır.",
                 "Hep aynı noktadan uluyan bir köpek bağlı ya da mahsur olabilir."] },
  },
  growl: {
    emoji: "😠", cta: "soft",
    en: { name: "Growl", means: "A warning: \"do not come closer\". It can come from fear, from guarding something, or from pain.",
          more: "Dogs also growl in play, but then the body is loose and wiggly. A growl with a stiff body is a real warning.",
          todo: ["Stop. Do not stare and do not reach out.",
                 "Back away slowly and sideways. Do not run.",
                 "Never punish a growl: an animal that learns not to warn bites without warning."] },
    tr: { name: "Hırlama", means: "Uyarı: \"daha fazla yaklaşma\". Korkudan, bir şeyi korumaktan ya da ağrıdan kaynaklanabilir.",
          more: "Köpekler oyunda da hırlar ama o zaman vücut gevşek ve kıpır kıpırdır. Kaskatı bir vücutla gelen hırlama gerçek bir uyarıdır.",
          todo: ["Dur. Gözlerinin içine bakma, elini uzatma.",
                 "Yavaşça ve yan dönerek uzaklaş. Koşma.",
                 "Hırlamayı asla cezalandırma: uyarmamayı öğrenen hayvan uyarmadan ısırır."] },
  },
  whimper: {
    emoji: "🥺", cta: "strong",
    en: { name: "Whimper", means: "Distress: fear, pain, or begging for attention.",
          more: "A dog whimpering on its own, away from people, is often frightened, hurt or stuck.",
          todo: ["Approach slowly and from the side, speaking softly. A dog in pain can snap.",
                 "Look for limping, wounds or a tight collar or rope without touching.",
                 "If it is a stray and something looks wrong, report it so someone nearby can help."] },
    tr: { name: "İnleme", means: "Sıkıntıda: korku, ağrı ya da ilgi için yalvarma.",
          more: "İnsanlardan uzakta, tek başına inleyen bir köpek çoğu zaman korkmuş, yaralı ya da bir yerde mahsur kalmıştır.",
          todo: ["Yavaşça ve yandan, alçak sesle konuşarak yaklaş. Ağrısı olan köpek ısırabilir.",
                 "Dokunmadan bak: topallama, yara, sıkan bir tasma ya da ip var mı?",
                 "Sokak hayvanıysa ve bir terslik görünüyorsa bildir; yakındaki biri yardım edebilsin."] },
  },
};

// ── VÜCUT DİLİ ───────────────────────────────────────────────────────────────
// Her seçenek bir ya da birkaç ruh hâline puan verir. Puanlar kaba ama bilinçli:
// 3 = tek başına güçlü işaret (oyun selamı, diş gösterme), 1 = zayıf ipucu.
const MOODS = {
  relaxed:  { emoji: "😌", cta: null,
    en: { name: "Relaxed", means: "Calm and feeling safe.",
          todo: ["Stay calm and let it be.", "With an animal you do not know, let it come to you first."] },
    tr: { name: "Rahat", means: "Sakin ve kendini güvende hissediyor.",
          todo: ["Sen de sakin kal, rahatını bozma.", "Tanımadığın bir hayvansa önce onun sana gelmesine izin ver."] } },
  friendly: { emoji: "🥰", cta: null,
    en: { name: "Friendly", means: "Seeking contact and saying hello.",
          todo: ["Offer the back of your hand low and let it sniff first.", "Stroke the cheek, chin or side of the neck, not the top of the head.", "Stop the moment it turns away."] },
    tr: { name: "Dostça", means: "Yakınlık kuruyor, selam veriyor.",
          todo: ["Elinin tersini alçaktan uzat, önce koklasın.", "Başının üstünü değil yanağını, çenesini ya da boynunun yanını okşa.", "Başını çevirdiği an bırak."] } },
  playful:  { emoji: "🤸", cta: null,
    en: { name: "Playful", means: "Inviting you to play.",
          todo: ["Use a toy, not your hands.", "If the body turns stiff or the ears go flat, the game is over: pause."] },
    tr: { name: "Oyuncu", means: "Oyuna davet ediyor.",
          todo: ["Elinle değil bir oyuncakla oyna.", "Vücudu kasılır ya da kulakları yatarsa oyun bitmiştir: ara ver."] } },
  fear:     { emoji: "😨", cta: "soft",
    en: { name: "Frightened or stressed", means: "Scared and wanting to get away.",
          todo: ["Do not approach or corner it. Leave a way out.", "Turn sideways, crouch if you can, and avoid eye contact.", "Frightened animals bite and scratch to escape. Give it time."] },
    tr: { name: "Korkmuş ya da stresli", means: "Korkuyor ve uzaklaşmak istiyor.",
          todo: ["Yaklaşma, köşeye sıkıştırma. Kaçabileceği bir yol bırak.", "Yan dön, mümkünse çömel ve göz teması kurma.", "Korkan hayvan kaçmak için ısırır ya da tırmalar. Ona zaman ver."] } },
  warning:  { emoji: "⚠️", cta: "soft",
    en: { name: "Warning you off", means: "Telling you to keep your distance.",
          todo: ["Stop where you are. Do not stare and do not reach out.", "Back away slowly and sideways. Do not run or shout.", "Keep children and other animals away."] },
    tr: { name: "Uyarıyor", means: "Mesafeni korumanı istiyor.",
          todo: ["Olduğun yerde dur. Gözlerinin içine bakma, elini uzatma.", "Yavaşça ve yan dönerek uzaklaş. Koşma, bağırma.", "Çocukları ve diğer hayvanları uzak tut."] } },
  pain:     { emoji: "🤕", cta: "strong",
    en: { name: "Unwell or in pain", means: "Hurting or sick.",
          todo: ["Do not lift or handle it more than you must: pain makes gentle animals bite.", "If it is yours, call a vet today.", "If it is a stray, report it with a photo and the exact location."] },
    tr: { name: "Rahatsız ya da ağrılı", means: "Canı yanıyor ya da hasta.",
          todo: ["Gerekmedikçe kaldırma, elleme: ağrı, uysal hayvanı bile ısırtır.", "Senin hayvanınsa bugün veterineri ara.", "Sokak hayvanıysa fotoğrafı ve tam konumuyla bildir."] } },
  mixed:    { emoji: "🤔", cta: "soft",
    en: { name: "Mixed signals", means: "Unsure or tense. The signs point in different directions.",
          todo: ["Treat it as a \"not now\". Keep your distance and watch for a minute.", "Whichever way the tail and ears settle tells you the rest."] },
    tr: { name: "Karışık sinyaller", means: "Kararsız ya da gergin. İşaretler farklı yönleri gösteriyor.",
          todo: ["Bunu \"şimdi değil\" olarak al. Mesafeni koru ve bir dakika izle.", "Kuyruk ve kulaklar hangi yöne yerleşirse gerisini o söyler."] } },
};

const BODY = {
  cat: [
    { id: "tail", en: "Tail", tr: "Kuyruk", options: [
      { id: "up",     en: "Straight up",                 tr: "Dimdik yukarıda",            w: { friendly: 2 } },
      { id: "loose",  en: "Loose, natural",              tr: "Gevşek, doğal",              w: { relaxed: 1 } },
      { id: "puffed", en: "Puffed up",                   tr: "Kabarmış",                   w: { fear: 2, warning: 1 } },
      { id: "tucked", en: "Tucked under the body",       tr: "Altına kıvırmış",            w: { fear: 2 } },
      { id: "lash",   en: "Lashing or thumping",         tr: "Sert sallıyor, yere vuruyor", w: { warning: 2 } },
    ] },
    { id: "ears", en: "Ears", tr: "Kulaklar", options: [
      { id: "fwd",  en: "Forward",            tr: "Öne dönük",        w: { relaxed: 1, friendly: 1 } },
      { id: "side", en: "Turned sideways",    tr: "Yana açılmış",     w: { fear: 1, warning: 1 } },
      { id: "flat", en: "Flat against head",  tr: "Geriye yapışmış",  w: { fear: 2, warning: 1 } },
    ] },
    { id: "eyes", en: "Eyes", tr: "Gözler", options: [
      { id: "blink",  en: "Slow blinks, half closed", tr: "Yavaş kırpıyor, yarı kapalı", w: { relaxed: 2 } },
      { id: "wide",   en: "Wide, big pupils",         tr: "Kocaman, göz bebekleri iri",  w: { fear: 1, playful: 1 } },
      { id: "stare",  en: "Fixed, hard stare",        tr: "Sabit, sert bakış",           w: { warning: 2 } },
      { id: "squint", en: "Squinting, tense face",    tr: "Kısık, yüzü gergin",          w: { pain: 2 } },
    ] },
    { id: "body", en: "Body", tr: "Vücut", options: [
      { id: "sprawl", en: "Stretched out, loose",        tr: "Yayılmış, gevşek",               w: { relaxed: 2 } },
      { id: "rub",    en: "Rubbing against you",         tr: "Sürtünüyor, kafa atıyor",        w: { friendly: 2 } },
      { id: "pounce", en: "Rear up, wiggling to pounce", tr: "Poposu havada, pusuya yatmış",   w: { playful: 2 } },
      { id: "arch",   en: "Arched back, fur on end",     tr: "Sırtı kambur, tüyleri dik",      w: { fear: 2, warning: 2 } },
      { id: "crouch", en: "Crouched low, tense",         tr: "Yere sinmiş, gergin",            w: { fear: 2 } },
      { id: "hunch",  en: "Hunched, still, not eating",  tr: "Büzülmüş, hareketsiz, yemiyor",  w: { pain: 3 } },
    ] },
  ],
  dog: [
    { id: "tail", en: "Tail", tr: "Kuyruk", options: [
      { id: "wiggle", en: "Loose wag, whole rear moves", tr: "Gevşek sallıyor, poposu da oynuyor", w: { friendly: 2 } },
      { id: "loose",  en: "Relaxed, natural",            tr: "Rahat, doğal",                       w: { relaxed: 1 } },
      { id: "stiff",  en: "High and stiff, short fast wag", tr: "Yukarıda ve gergin, kısa hızlı sallıyor", w: { warning: 2 } },
      { id: "low",    en: "Low, slow wag",               tr: "Aşağıda, yavaş sallıyor",            w: { fear: 1 } },
      { id: "tucked", en: "Tucked between the legs",     tr: "Bacaklarının arasında",              w: { fear: 2 } },
    ] },
    { id: "ears", en: "Ears", tr: "Kulaklar", options: [
      { id: "soft",   en: "Relaxed",            tr: "Rahat",              w: { relaxed: 1 } },
      { id: "fwd",    en: "Pricked forward",    tr: "Dik ve öne dönük",   w: { warning: 1 } },
      { id: "pinned", en: "Pinned back",        tr: "Geriye yatmış",      w: { fear: 2 } },
    ] },
    { id: "face", en: "Eyes & mouth", tr: "Gözler ve ağız", options: [
      { id: "soft",  en: "Soft eyes, loose open mouth",   tr: "Yumuşak bakış, ağzı gevşek açık",   w: { relaxed: 2 } },
      { id: "whale", en: "Whites of the eyes showing",    tr: "Gözünün akı görünüyor",             w: { fear: 2 } },
      { id: "lick",  en: "Licking lips, yawning a lot",   tr: "Dudağını yalıyor, sık esniyor",     w: { fear: 2 } },
      { id: "stare", en: "Fixed, hard stare",             tr: "Sabit, sert bakış",                 w: { warning: 2 } },
      { id: "teeth", en: "Lips curled, teeth showing",    tr: "Dudağı kalkmış, dişleri görünüyor", w: { warning: 3 } },
    ] },
    { id: "body", en: "Body", tr: "Vücut", options: [
      { id: "bow",     en: "Front down, rear up (play bow)", tr: "Önü yerde, poposu havada",          w: { playful: 3 } },
      { id: "wiggly",  en: "Loose and wiggly",               tr: "Gevşek, kıpır kıpır",               w: { friendly: 2 } },
      { id: "frozen",  en: "Stiff, frozen",                  tr: "Kaskatı, donmuş",                   w: { warning: 3 } },
      { id: "hackles", en: "Fur raised along the back",      tr: "Sırt tüyleri kabarmış",             w: { warning: 1, fear: 1 } },
      { id: "cower",   en: "Cowering, making itself small",  tr: "Sinmiş, küçülmeye çalışıyor",       w: { fear: 3 } },
      { id: "limp",    en: "Limping, licking one spot",      tr: "Topallıyor, bir yerini yalıyor",    w: { pain: 3 } },
    ] },
  ],
};

// Seçilen işaretlerden bir ruh hâli çıkarır. Kural basit ve temkinden yana:
// olumsuz bir işaret, aynı güçteki olumlu bir işareti yener; ikisi birden
// güçlüyse "karışık" deriz ve mesafeyi öneririz.
const CAUTION = ["pain", "warning", "fear"];
const POSITIVE = ["playful", "friendly", "relaxed"];
export function readBody(species, picks) {
  const totals = {};
  for (const group of BODY[species] || []) {
    const opt = group.options.find(o => o.id === picks[group.id]);
    if (opt) for (const [mood, w] of Object.entries(opt.w)) totals[mood] = (totals[mood] || 0) + w;
  }
  const top = (keys) => keys.reduce((best, k) => ((totals[k] || 0) > (totals[best] || 0) ? k : best), keys[0]);
  const neg = top(CAUTION), pos = top(POSITIVE);
  const negScore = totals[neg] || 0, posScore = totals[pos] || 0;
  if (!negScore && !posScore) return null;
  if (negScore >= 2 && posScore >= 2) return "mixed";
  return negScore >= posScore ? neg : pos;
}

// ── ARAYÜZ METİNLERİ ─────────────────────────────────────────────────────────
const C = {
  en: {
    navLabel: "Animal Translator",
    kicker: "Free · no sign-up",
    title: "What is it trying to tell you?",
    lead: "Let your phone listen to a cat or a dog. Paweero recognises the kind of sound and tells you what it usually means and what to do next.",
    tabListen: "Listen", tabBody: "Body language",
    listenCta: "Tap and let it listen", listenHint: "Hold the phone close to the animal. Up to 8 seconds.",
    recording: "Listening…", stop: "Tap to finish", analyzing: "Working it out…",
    firstLoad: "The first time, this downloads about 11 MB. After that it works instantly.",
    upload: "Or pick a recording or video", again: "Listen again",
    private: "The sound never leaves your phone. Nothing is uploaded or stored.",
    heard: "I heard", probably: "Probably", unsure: "I am not sure about this one — the sound was short or far away. Try again from closer.",
    also: "I also heard", todo: "What to do", cat: "Cat", dog: "Dog",
    speciesOnly: (s) => `I heard a ${s}, but could not tell which kind of sound it was.`,
    speciesTry: "Try again from closer, or use the body-language tab.",
    none: { quiet: "That was too quiet to hear anything.", speech: "I mostly heard a person talking.", other: "I could not pick out a cat or dog sound." },
    noneTry: "Get closer, keep the room quiet and try again.",
    err: { mic: "Paweero could not use the microphone. Allow microphone access in your browser settings, or pick a recording instead.",
           unsupported: "This browser cannot record audio. You can still pick a recording or video.",
           decode: "That file could not be read. Try another recording.",
           big: "That file is too large. Pick one under 60 MB.",
           engine: "The sound recogniser could not be loaded. Check your connection and try again." },
    disclaimer: "This is an estimate, not a translation. Never reach for an animal you do not know because of a result here; read its body first.",
    reportStrong: "Report this animal", reportSoft: "Hurt, trapped or a baby on its own? Report it",
    share: "Share", whatsapp: "WhatsApp", copied: "Link copied",
    shareText: (name, means) => `Paweero Animal Translator heard: ${name}. ${means} Try it free:`,
    shareBody: (name, means) => `Paweero Animal Translator read the body language: ${name}. ${means} Try it free:`,
    bodyLead: "Pick what you see. One sign is a hint; two or more make a clearer picture.",
    bodyEmpty: "Choose a sign above to see what it may mean.", bodyOne: "Add one more sign for a clearer read.",
    reset: "Clear",
    howTitle: "How it works, honestly",
    how: [
      "Animals do not speak in words, so a real translation is not possible today. Apps that show a sentence like \"I love you\" are making it up.",
      "What can be done reliably is recognising the kind of sound: meow, purr, hiss, yowl, bark, growl, whimper, howl. Paweero does that on your phone with an open sound-recognition model.",
      "The meaning shown is what that sound usually signals, taken from what is known about cat and dog behaviour. The same sound can mean different things, which is why every result says \"probably\" and tells you what to look at next.",
      "It is not a medical tool. If an animal seems unwell, a vet is the answer.",
    ],
    rescueTitle: "An animal translator that leads to real help",
    rescue: "Paweero is a free animal welfare platform, and this animal translator is part of it. If a sound or the body-language signs suggest that a cat or dog is hurt, trapped or a baby on its own, report the animal in distress: people nearby can see the report and volunteers can coordinate transport, food, medical support or temporary care. If the animal looks like someone's missing pet, post a found animal listing to help reunite it with its family.",
    faqTitle: "Questions",
    faq: [
      { q: "Is it really free?", a: "Yes. No sign-up, no limits, no ads." },
      { q: "Do you record or keep my audio?", a: "No. The sound is analysed inside your browser and is gone when you close the page." },
      { q: "Which animals does it understand?", a: "Cats and dogs. Other animals are not supported yet." },
      { q: "How accurate is it?", a: "It is good at telling a meow from a hiss or a bark from a whimper when the sound is clear and close. It cannot know what your pet is thinking; nothing can." },
      { q: "It heard nothing. What now?", a: "Move closer, reduce background noise, and try again. You can also pick a video you already recorded." },
    ],
    promoTitle: "What is it saying?", promoDesc: "Let your phone listen to a cat or dog and learn what the sound means.", promoCta: "Try it",
  },
  tr: {
    navLabel: "Hayvan Çevirmeni",
    kicker: "Ücretsiz · üyelik yok",
    title: "Sana ne anlatmaya çalışıyor?",
    lead: "Telefonun bir kediyi ya da köpeği dinlesin. Paweero sesin türünü tanır, genellikle ne anlama geldiğini ve ne yapman gerektiğini söyler.",
    tabListen: "Dinle", tabBody: "Vücut dili",
    listenCta: "Dokun, dinlesin", listenHint: "Telefonu hayvana yakın tut. En fazla 8 saniye.",
    recording: "Dinliyor…", stop: "Bitirmek için dokun", analyzing: "Çözümlüyor…",
    firstLoad: "İlk kullanımda yaklaşık 11 MB indirilir. Sonrasında anında çalışır.",
    upload: "Ya da bir kayıt veya video seç", again: "Tekrar dinle",
    private: "Ses telefonundan çıkmaz. Hiçbir yere gönderilmez, saklanmaz.",
    heard: "Duyduğum", probably: "Muhtemelen", unsure: "Bundan emin değilim — ses kısaydı ya da uzaktan geldi. Daha yakından tekrar dene.",
    also: "Ayrıca duydum", todo: "Ne yapmalı", cat: "Kedi", dog: "Köpek",
    speciesOnly: (s) => `Bir ${s} sesi duydum ama türünü ayırt edemedim.`,
    speciesTry: "Daha yakından tekrar dene ya da vücut dili sekmesini kullan.",
    none: { quiet: "Bir şey duyamayacağım kadar sessizdi.", speech: "Daha çok konuşan bir insan duydum.", other: "Bir kedi ya da köpek sesi ayırt edemedim." },
    noneTry: "Yaklaş, ortam sessiz olsun ve tekrar dene.",
    err: { mic: "Paweero mikrofonu kullanamadı. Tarayıcı ayarlarından mikrofon izni ver ya da bir kayıt seç.",
           unsupported: "Bu tarayıcı ses kaydedemiyor. Yine de bir kayıt ya da video seçebilirsin.",
           decode: "Bu dosya okunamadı. Başka bir kayıt dene.",
           big: "Bu dosya çok büyük. 60 MB'tan küçük bir dosya seç.",
           engine: "Ses tanıma yüklenemedi. Bağlantını kontrol edip tekrar dene." },
    disclaimer: "Bu bir tahmindir, çeviri değil. Buradaki bir sonuca güvenerek tanımadığın bir hayvana elini uzatma; önce vücuduna bak.",
    reportStrong: "Bu hayvanı bildir", reportSoft: "Yaralı, mahsur ya da tek başına bir yavru mu? Bildir",
    share: "Paylaş", whatsapp: "WhatsApp", copied: "Bağlantı kopyalandı",
    shareText: (name, means) => `Paweero Hayvan Çevirmeni şunu duydu: ${name}. ${means} Sen de ücretsiz dene:`,
    shareBody: (name, means) => `Paweero Hayvan Çevirmeni vücut dilini okudu: ${name}. ${means} Sen de ücretsiz dene:`,
    bodyLead: "Gördüğünü seç. Tek işaret bir ipucudur; iki ve fazlası daha net bir resim verir.",
    bodyEmpty: "Ne anlama gelebileceğini görmek için yukarıdan bir işaret seç.", bodyOne: "Daha net bir sonuç için bir işaret daha ekle.",
    reset: "Temizle",
    howTitle: "Nasıl çalışıyor, dürüstçe",
    how: [
      "Hayvanlar kelimelerle konuşmaz; bu yüzden gerçek bir çeviri bugün mümkün değil. \"Seni seviyorum\" gibi cümleler gösteren uygulamalar bunu uyduruyor.",
      "Güvenilir biçimde yapılabilen şey sesin türünü tanımak: miyav, mırlama, tıslama, feryat, havlama, hırlama, inleme, uluma. Paweero bunu açık bir ses tanıma modeliyle telefonunda yapıyor.",
      "Gösterilen anlam, o sesin genellikle neye işaret ettiğidir ve kedi ile köpek davranışı hakkında bilinenlere dayanır. Aynı ses farklı anlamlara gelebilir; her sonucun \"muhtemelen\" demesi ve sırada neye bakacağını söylemesi bundan.",
      "Tıbbi bir araç değildir. Bir hayvan hasta görünüyorsa cevap veterinerdir.",
    ],
    faqTitle: "Sorular",
    faq: [
      { q: "Gerçekten ücretsiz mi?", a: "Evet. Üyelik yok, sınır yok, reklam yok." },
      { q: "Sesimi kaydediyor ya da saklıyor musunuz?", a: "Hayır. Ses tarayıcının içinde çözümlenir ve sayfayı kapattığında kaybolur." },
      { q: "Hangi hayvanları anlıyor?", a: "Kediler ve köpekler. Diğer hayvanlar henüz desteklenmiyor." },
      { q: "Ne kadar doğru?", a: "Ses net ve yakınsa miyavı tıslamadan, havlamayı inlemeden ayırmakta iyidir. Hayvanının ne düşündüğünü bilemez; bunu hiçbir şey bilemez." },
      { q: "Hiçbir şey duymadı. Ne yapmalıyım?", a: "Yaklaş, arka plan gürültüsünü azalt ve tekrar dene. Daha önce çektiğin bir videoyu da seçebilirsin." },
    ],
    promoTitle: "Ne diyor?", promoDesc: "Bir kediyi ya da köpeği dinlet, sesinin ne anlama geldiğini öğren.", promoCta: "Dene",
  },
};

export const translatorNavLabel = (lang) => (C[lang] || C.en).navLabel;
export const translatorPromo = (lang) => {
  const c = C[lang] || C.en;
  return { title: c.promoTitle, desc: c.promoDesc, cta: c.promoCta };
};

// ── PAYLAŞIM GÖRSELİ ─────────────────────────────────────────────────────────
// Instagram ve WhatsApp durumlarında bağlantı tıklanmıyor; taşınan şey görsel.
// Sonucu, üzerinde adres yazan kare bir karta çiziyoruz.
function wrapText(ctx, text, maxWidth) {
  const lines = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? line + " " + word : word;
    if (ctx.measureText(next).width > maxWidth && line) { lines.push(line); line = word; }
    else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function resultCardImage({ emoji, title, means, footer }) {
  if (typeof document === "undefined") return Promise.resolve(null);
  const S = 1080, pad = 84;
  const canvas = document.createElement("canvas");
  canvas.width = S; canvas.height = S;
  const ctx = canvas.getContext("2d");
  const font = (w, px) => `${w} ${px}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;

  ctx.fillStyle = "#fbf6ee";
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = "#1c1c1e";
  ctx.fillRect(0, S - 150, S, 150);

  ctx.textBaseline = "alphabetic";
  ctx.font = font(400, 210);
  ctx.fillText(emoji, pad - 8, 300);

  ctx.fillStyle = "#1c1c1e";
  ctx.font = font(800, 104);
  let y = 470;
  for (const l of wrapText(ctx, title, S - pad * 2).slice(0, 2)) { ctx.fillText(l, pad, y); y += 112; }

  ctx.fillStyle = "#55555a";
  ctx.font = font(500, 46);
  y += 6;
  const lines = wrapText(ctx, means, S - pad * 2);
  lines.slice(0, 5).forEach((l, i) => {
    ctx.fillText(i === 4 && lines.length > 5 ? l.replace(/\s+\S*$/, "") + "…" : l, pad, y);
    y += 62;
  });

  ctx.fillStyle = "#d4862b";
  ctx.beginPath(); ctx.arc(pad + 16, S - 75, 16, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = font(700, 46);
  ctx.fillText("paweero.com", pad + 52, S - 59);
  ctx.fillStyle = "rgba(255,255,255,0.62)";
  ctx.font = font(500, 32);
  ctx.textAlign = "right";
  ctx.fillText(footer, S - pad, S - 62);
  ctx.textAlign = "left";

  return new Promise((resolve) => {
    try { canvas.toBlob((b) => resolve(b), "image/jpeg", 0.9); } catch (e) { resolve(null); }
  });
}

// ── SONUÇ KARTI ──────────────────────────────────────────────────────────────
// Ses ve vücut dili aynı kartı kullanır: başlık, anlam, yapılacaklar, bildir.
function ResultCard({ c, lang, entry, tag, unsure, extra, fromBody, onReport, onWhatsApp, notify, url, children }) {
  const text = entry[lang] || entry.en;
  const shareText = `${(fromBody ? c.shareBody : c.shareText)(text.name, text.means)} ${url}`;

  // Görsel dokunmadan önce hazırlanır: iOS paylaşım penceresini yalnızca
  // dokunmanın hemen ardından açıyor, araya bir await girince reddediyor.
  const fileRef = useRef(null);
  useEffect(() => {
    let dead = false;
    fileRef.current = null;
    resultCardImage({ emoji: entry.emoji, title: text.name, means: text.means, footer: c.navLabel })
      .then(blob => { if (!dead && blob) fileRef.current = new File([blob], "paweero.jpg", { type: "image/jpeg" }); })
      .catch(() => {});
    return () => { dead = true; };
  }, [entry, text.name, text.means, c.navLabel]);

  const share = () => {
    const file = fileRef.current;
    if (file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], text: shareText }).catch(() => {});
      return;
    }
    if (navigator.share) { navigator.share({ text: shareText }).catch(() => {}); return; }
    navigator.clipboard?.writeText(shareText).then(() => notify?.(c.copied)).catch(() => {});
  };

  return (
    <div className={`tl-card ${entry.cta ? "tl-card-" + entry.cta : ""}`} role="status" aria-live="polite">
      <div className="tl-card-head">
        <div className="tl-emoji" aria-hidden="true">{entry.emoji}</div>
        <div>
          {tag && <div className="tl-tag">{tag}</div>}
          <h2 className="tl-name">{text.name}</h2>
        </div>
      </div>
      <p className="tl-means"><strong>{c.probably}:</strong> {text.means}</p>
      {unsure && <p className="tl-unsure">{c.unsure}</p>}
      {text.more && <p className="tl-more">{text.more}</p>}
      {extra}
      <div className="tl-sub">{c.todo}</div>
      <ul className="tl-todo">{text.todo.map((line, i) => <li key={i}>{line}</li>)}</ul>

      {entry.cta === "strong" && (
        <button className="btn btn-red tl-report" onClick={onReport}>🚨 {c.reportStrong}</button>
      )}
      {entry.cta === "soft" && (
        <button className="tl-report-soft" onClick={onReport}>{c.reportSoft} →</button>
      )}

      <div className="tl-acts">
        <button className="btn btn-dark btn-sm" onClick={share}>{c.share}</button>
        <button className="btn btn-sm tl-wa" onClick={() => onWhatsApp?.(shareText)}>{c.whatsapp}</button>
        {children}
      </div>
      <p className="tl-disc">{c.disclaimer}</p>
    </div>
  );
}

// ── SESİ DİNLE ───────────────────────────────────────────────────────────────
function Listen({ c, lang, url, onReport, onWhatsApp, notify, onBody }) {
  const [phase, setPhase] = useState("idle");   // idle | recording | analyzing | result | error
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [left, setLeft] = useState(MAX_RECORD_MS / 1000);
  const live = useRef({});          // kayıt sırasında açık duran her şey
  const ringRef = useRef(null);
  const engineRef = useRef(null);
  const aliveRef = useRef(true);

  // Motor ilk dokunuşta yüklenmeye başlar; kayıt sürerken indirme de ilerler.
  const engine = () => {
    if (!engineRef.current) {
      engineRef.current = import("./translator-engine.js");
      engineRef.current.then(m => m.loadClassifier()).catch(() => { engineRef.current = null; });
    }
    return engineRef.current;
  };

  const release = () => {
    const l = live.current;
    cancelAnimationFrame(l.raf);
    clearInterval(l.tick);
    clearTimeout(l.limit);
    l.stream?.getTracks().forEach(t => t.stop());
    l.ctx?.close?.().catch?.(() => {});
    live.current = {};
  };
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      const rec = live.current.rec;
      if (rec && rec.state !== "inactive") { rec.onstop = null; try { rec.stop(); } catch (e) {} }
      release();
    };
  }, []);

  const fail = (code) => { if (aliveRef.current) { setError(code); setPhase("error"); } };

  const run = async (buffer) => {
    setPhase("analyzing");
    let mod;
    try { mod = await engine(); await mod.loadClassifier(); }
    catch (e) { return fail("engine"); }
    try {
      const r = await mod.analyze(buffer);
      if (!aliveRef.current) return;
      setResult(r); setPhase("result");
    } catch (e) {
      fail(String(e?.message || "").startsWith("model_") ? "engine" : "decode");
    }
  };

  const start = async () => {
    setError(null); setResult(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return fail("unsupported");
    engine();
    let stream;
    try {
      // Gürültü bastırma ve otomatik kazanç konuşma için ayarlıdır; miyavı ya da
      // mırlamayı "gürültü" sayıp silebilir. Ham sesi istiyoruz.
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    } catch (e) { return fail("mic"); }
    if (!aliveRef.current) { stream.getTracks().forEach(t => t.stop()); return; }

    const chunks = [];
    let rec;
    try { rec = new MediaRecorder(stream); }
    catch (e) { stream.getTracks().forEach(t => t.stop()); return fail("unsupported"); }
    const startedAt = Date.now();
    rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
    rec.onstop = async () => {
      release();
      if (!aliveRef.current) return;
      const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
      if (!blob.size) return fail("decode");
      run(await blob.arrayBuffer());
    };
    live.current = { stream, rec, startedAt };

    // Dinlediğini gösteren halka: ses yükseldikçe büyür.
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      const ctx = new AC();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      const draw = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; sum += v * v; }
        const level = Math.min(1, Math.sqrt(sum / data.length) * 6);
        ringRef.current?.style.setProperty("--lvl", level.toFixed(3));
        live.current.raf = requestAnimationFrame(draw);
      };
      live.current.ctx = ctx;
      draw();
    } catch (e) { /* halka süs; kayıt onsuz da çalışır */ }

    setLeft(MAX_RECORD_MS / 1000);
    live.current.tick = setInterval(() => {
      setLeft(Math.max(0, Math.ceil((MAX_RECORD_MS - (Date.now() - startedAt)) / 1000)));
    }, 250);
    live.current.limit = setTimeout(stop, MAX_RECORD_MS);
    rec.start();
    setPhase("recording");
  };

  const stop = () => {
    const { rec, startedAt } = live.current;
    if (!rec || rec.state === "inactive") return;
    // Çok erken dokunulursa model için yeterli ses olmaz; kısa bir süre daha al.
    const wait = MIN_RECORD_MS - (Date.now() - startedAt);
    if (wait > 0) { clearTimeout(live.current.limit); live.current.limit = setTimeout(stop, wait); return; }
    try { rec.stop(); } catch (e) { release(); fail("decode"); }
  };

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null); setResult(null);
    if (file.size > MAX_FILE_BYTES) return fail("big");
    engine();
    run(await file.arrayBuffer());
  };

  const reset = () => { setResult(null); setError(null); setPhase("idle"); };
  const again = <button className="btn btn-outline btn-sm" onClick={reset}>{c.again}</button>;

  if (phase === "result" && result) {
    if (result.kind === "sound") {
      const entry = SOUNDS[result.sound];
      const others = (result.others || []).map(s => (SOUNDS[s][lang] || SOUNDS[s].en).name);
      return (
        <ResultCard c={c} lang={lang} entry={entry} url={url}
          tag={`${c.heard} · ${c[result.species]}`}
          unsure={result.confidence === "low"}
          extra={others.length > 0 && <p className="tl-also">{c.also}: {others.join(", ")}</p>}
          onReport={onReport} onWhatsApp={onWhatsApp} notify={notify}>
          {again}
        </ResultCard>
      );
    }
    const species = result.kind === "species";
    return (
      <div className="tl-card tl-empty" role="status" aria-live="polite">
        <div className="tl-emoji" aria-hidden="true">{species ? (result.species === "cat" ? "🐱" : "🐶") : "🤷"}</div>
        <p className="tl-means">
          {species ? c.speciesOnly(c[result.species].toLowerCase()) : c.none[result.hint] || c.none.other}
        </p>
        <p className="tl-more">{species ? c.speciesTry : c.noneTry}</p>
        <div className="tl-acts">
          <button className="btn btn-dark btn-sm" onClick={reset}>{c.again}</button>
          <button className="btn btn-outline btn-sm" onClick={onBody}>{c.tabBody}</button>
        </div>
      </div>
    );
  }

  const recording = phase === "recording", busy = phase === "analyzing";
  return (
    <div className="tl-listen">
      <button ref={ringRef}
        className={`tl-mic ${recording ? "on" : ""} ${busy ? "busy" : ""}`}
        onClick={recording ? stop : start} disabled={busy}
        aria-label={recording ? c.stop : c.listenCta}>
        <span className="tl-mic-ring" aria-hidden="true" />
        <span className="tl-mic-core" aria-hidden="true">
          {busy ? <span className="tl-spin" /> : recording ? <span className="tl-left">{left}</span> : "🎙️"}
        </span>
      </button>
      <div className="tl-state" role="status" aria-live="polite">
        {busy ? c.analyzing : recording ? c.recording : c.listenCta}
      </div>
      <div className="tl-hint">{busy ? c.firstLoad : recording ? c.stop : c.listenHint}</div>

      {phase === "error" && <div className="tl-err" role="alert">{c.err[error] || c.err.engine}</div>}

      {!recording && !busy && (
        <label className="tl-upload">
          <input type="file" accept="audio/*,video/*" onChange={onFile} />
          {c.upload}
        </label>
      )}
      <div className="tl-private">🔒 {c.private}</div>
    </div>
  );
}

// ── VÜCUT DİLİ ───────────────────────────────────────────────────────────────
function BodyLanguage({ c, lang, url, onReport, onWhatsApp, notify }) {
  const [species, setSpecies] = useState("cat");
  const [picks, setPicks] = useState({});
  const mood = useMemo(() => readBody(species, picks), [species, picks]);
  const count = Object.values(picks).filter(Boolean).length;
  const toggle = (group, id) => setPicks(p => ({ ...p, [group]: p[group] === id ? null : id }));

  return (
    <div className="tl-body">
      <p className="tl-body-lead">{c.bodyLead}</p>
      <div className="tl-species" role="group" aria-label={c.cat + " / " + c.dog}>
        {["cat", "dog"].map(s => (
          <button key={s} className={`tl-sp ${species === s ? "on" : ""}`} aria-pressed={species === s}
            onClick={() => { setSpecies(s); setPicks({}); }}>
            {s === "cat" ? "🐱" : "🐶"} {c[s]}
          </button>
        ))}
        {count > 0 && <button className="tl-reset" onClick={() => setPicks({})}>{c.reset}</button>}
      </div>

      {BODY[species].map(group => (
        <fieldset key={group.id} className="tl-group">
          <legend>{group[lang] || group.en}</legend>
          <div className="tl-opts">
            {group.options.map(o => (
              <button key={o.id} className={`tl-opt ${picks[group.id] === o.id ? "on" : ""}`}
                aria-pressed={picks[group.id] === o.id} onClick={() => toggle(group.id, o.id)}>
                {o[lang] || o.en}
              </button>
            ))}
          </div>
        </fieldset>
      ))}

      {mood ? (
        <ResultCard c={c} lang={lang} entry={MOODS[mood]} url={url} fromBody
          tag={c[species]}
          extra={count === 1 && <p className="tl-also">{c.bodyOne}</p>}
          onReport={onReport} onWhatsApp={onWhatsApp} notify={notify} />
      ) : (
        <div className="tl-card tl-empty"><p className="tl-more">{c.bodyEmpty}</p></div>
      )}
    </div>
  );
}

// ── SAYFA ────────────────────────────────────────────────────────────────────
export function TranslatorPage({ lang = "en", url, onReport, onWhatsApp, notify }) {
  const c = C[lang] || C.en;
  const [mode, setMode] = useState("listen");
  const shared = { c, lang, url, onReport, onWhatsApp, notify };

  return (
    <div className="tl">
      <div className="tl-wrap">
        <header className="tl-hero">
          <p className="tl-kicker">{c.kicker}</p>
          <h1 className="tl-h1">{c.title}</h1>
          <p className="tl-lead">{c.lead}</p>
        </header>

        <div className="tl-tabs" role="tablist">
          {[["listen", "🎙️", c.tabListen], ["body", "👀", c.tabBody]].map(([id, icon, label]) => (
            <button key={id} role="tab" aria-selected={mode === id}
              className={`tl-tab ${mode === id ? "on" : ""}`} onClick={() => setMode(id)}>
              <span aria-hidden="true">{icon}</span> {label}
            </button>
          ))}
        </div>

        {/* İkisi de bağlı kalır: sekme değişince kayıt ya da seçimler kaybolmasın. */}
        <div hidden={mode !== "listen"}><Listen {...shared} onBody={() => setMode("body")} /></div>
        <div hidden={mode !== "body"}><BodyLanguage {...shared} /></div>

        <section className="tl-sec">
          <h2 className="tl-h2">{c.howTitle}</h2>
          {c.how.map((p, i) => <p key={i} className="tl-p">{p}</p>)}
        </section>

        {c.rescueTitle && (
          <section className="tl-sec">
            <h2 className="tl-h2">{c.rescueTitle}</h2>
            <p className="tl-p">{c.rescue}</p>
          </section>
        )}

        <section className="tl-sec">
          <h2 className="tl-h2">{c.faqTitle}</h2>
          {c.faq.map((f, i) => (
            <details key={i} className="tl-faq">
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </section>
      </div>
    </div>
  );
}

// ── STİLLER ──────────────────────────────────────────────────────────────────
export const TRANSLATOR_STYLES = `
  .tl { background:var(--white); }
  .tl-wrap { max-width:640px; margin:0 auto; padding:0 var(--pad) 40px; }
  .tl-hero { padding:34px 0 22px; text-align:center; }
  .tl-kicker { font-size:12px; font-weight:700; letter-spacing:1.3px; text-transform:uppercase; color:var(--amber); margin:0 0 12px; }
  .tl-h1 { font-size:clamp(27px,6.6vw,40px); line-height:1.12; letter-spacing:-1px; font-weight:800; color:var(--dark); margin:0 0 14px; }
  .tl-lead { font-size:15px; line-height:1.65; color:var(--muted); margin:0 auto; max-width:46ch; }

  .tl-tabs { display:flex; gap:4px; background:var(--off); border-radius:999px; padding:4px; margin:0 auto 22px; max-width:360px; }
  .tl-tab { flex:1; border:none; background:none; font-family:var(--font); font-size:14px; font-weight:600; color:var(--muted);
            padding:10px 12px; border-radius:999px; cursor:pointer; min-height:42px; transition:background 0.15s, color 0.15s; }
  .tl-tab.on { background:var(--white); color:var(--dark); box-shadow:var(--shadow-sm); }
  .tl-tab:focus-visible, .tl-opt:focus-visible, .tl-sp:focus-visible, .tl-mic:focus-visible {
    outline:none; box-shadow:0 0 0 3px rgba(212,134,43,0.4); }

  .tl-listen { display:flex; flex-direction:column; align-items:center; text-align:center; padding:8px 0 4px; }
  .tl-mic { --lvl:0; position:relative; width:148px; height:148px; border:none; background:none; padding:0; cursor:pointer;
            border-radius:50%; -webkit-tap-highlight-color:transparent; }
  .tl-mic:disabled { cursor:default; }
  .tl-mic-ring { position:absolute; inset:0; border-radius:50%; background:rgba(212,134,43,0.16);
                 transform:scale(calc(0.82 + var(--lvl) * 0.42)); transition:transform 0.09s linear; }
  .tl-mic.on .tl-mic-ring { background:rgba(192,57,43,0.18); }
  .tl-mic-core { position:absolute; inset:22px; border-radius:50%; background:var(--amber); color:#fff; font-size:44px;
                 display:flex; align-items:center; justify-content:center; box-shadow:var(--shadow-md); transition:background 0.15s, transform 0.12s; }
  .tl-mic:active .tl-mic-core { transform:scale(0.96); }
  .tl-mic.on .tl-mic-core { background:var(--red); }
  .tl-mic.busy .tl-mic-core { background:var(--dark); }
  .tl-left { font-size:40px; font-weight:800; font-variant-numeric:tabular-nums; }
  .tl-spin { width:34px; height:34px; border-radius:50%; border:4px solid rgba(255,255,255,0.3); border-top-color:#fff; animation:tl-spin 0.8s linear infinite; }
  @keyframes tl-spin { to { transform:rotate(360deg); } }
  @media (prefers-reduced-motion:reduce) { .tl-spin { animation-duration:2.4s; } .tl-mic-ring { transition:none; } }
  .tl-state { font-size:17px; font-weight:700; color:var(--dark); margin-top:16px; letter-spacing:-0.2px; }
  .tl-hint { font-size:13px; color:var(--muted); margin-top:5px; line-height:1.5; max-width:34ch; }
  .tl-err { margin-top:16px; background:rgba(192,57,43,0.08); color:var(--red); border-radius:var(--r-sm);
            padding:11px 14px; font-size:13.5px; line-height:1.5; font-weight:500; max-width:44ch; }
  .tl-upload { margin-top:18px; font-size:13.5px; font-weight:600; color:var(--dark); text-decoration:underline;
               text-underline-offset:3px; cursor:pointer; padding:8px 6px; }
  .tl-upload input { position:absolute; width:1px; height:1px; opacity:0; pointer-events:none; }
  .tl-upload:focus-within { outline:2px solid var(--amber); outline-offset:2px; border-radius:6px; }
  .tl-private { margin-top:14px; font-size:12px; color:var(--muted); line-height:1.5; }

  .tl-card { background:var(--white); border:1px solid var(--border); border-radius:var(--r-lg); padding:20px;
             box-shadow:var(--shadow-sm); text-align:left; margin-top:6px; }
  .tl-card-soft   { border-color:rgba(212,134,43,0.45); }
  .tl-card-strong { border-color:rgba(192,57,43,0.45); }
  .tl-card.tl-empty { text-align:center; background:var(--off); border-color:transparent; box-shadow:none; }
  .tl-card.tl-empty .tl-emoji { margin:0 auto 10px; }
  .tl-card.tl-empty .tl-acts { justify-content:center; }
  .tl-card-head { display:flex; align-items:center; gap:14px; margin-bottom:14px; }
  .tl-emoji { width:60px; height:60px; border-radius:18px; background:var(--off); font-size:32px; flex-shrink:0;
              display:flex; align-items:center; justify-content:center; }
  .tl-tag { font-size:11px; font-weight:700; letter-spacing:0.9px; text-transform:uppercase; color:var(--muted); margin-bottom:3px; }
  .tl-name { font-size:24px; font-weight:800; letter-spacing:-0.6px; color:var(--dark); margin:0; line-height:1.15; }
  .tl-means { font-size:15.5px; line-height:1.6; color:var(--body); margin:0 0 10px; }
  .tl-more { font-size:14px; line-height:1.65; color:var(--muted); margin:0 0 10px; }
  .tl-unsure { font-size:13.5px; line-height:1.55; color:#8a5a12; background:rgba(212,134,43,0.12); border-radius:var(--r-sm);
               padding:9px 12px; margin:0 0 10px; }
  .tl-also { font-size:13px; color:var(--muted); margin:0 0 10px; font-weight:500; }
  .tl-sub { font-size:11px; font-weight:700; letter-spacing:1px; text-transform:uppercase; color:var(--muted); margin:14px 0 8px; }
  .tl-todo { list-style:none; padding:0; margin:0 0 14px; }
  .tl-todo li { position:relative; padding-left:22px; font-size:14px; line-height:1.6; color:var(--body); margin-bottom:6px; }
  .tl-todo li::before { content:""; position:absolute; left:4px; top:9px; width:7px; height:7px; border-radius:50%; background:var(--amber); }
  .tl-report { width:100%; justify-content:center; margin-bottom:10px; }
  .tl-report-soft { display:block; width:100%; text-align:left; background:rgba(192,57,43,0.07); color:var(--red); border:none;
                    border-radius:var(--r-sm); padding:11px 13px; font-family:var(--font); font-size:13.5px; font-weight:600;
                    cursor:pointer; margin-bottom:10px; line-height:1.4; }
  .tl-acts { display:flex; gap:8px; flex-wrap:wrap; }
  .tl-wa { background:#25D366; color:#fff; border:none; }
  .tl-disc { font-size:12px; line-height:1.55; color:var(--muted); margin:14px 0 0; padding-top:12px; border-top:1px solid var(--border); }

  .tl-body-lead { font-size:14px; color:var(--muted); line-height:1.6; text-align:center; margin:0 0 16px; }
  .tl-species { display:flex; gap:8px; align-items:center; margin-bottom:6px; }
  .tl-sp { border:1px solid var(--border); background:var(--white); border-radius:999px; padding:9px 16px; font-family:var(--font);
           font-size:14px; font-weight:600; color:var(--body); cursor:pointer; min-height:42px; }
  .tl-sp.on { background:var(--dark); border-color:var(--dark); color:#fff; }
  .tl-reset { margin-left:auto; background:none; border:none; font-family:var(--font); font-size:13px; font-weight:600;
              color:var(--muted); text-decoration:underline; text-underline-offset:3px; cursor:pointer; padding:8px 4px; }
  .tl-group { border:none; padding:0; margin:16px 0 0; min-width:0; }
  .tl-group legend { font-size:11px; font-weight:700; letter-spacing:1px; text-transform:uppercase; color:var(--muted); padding:0; margin-bottom:8px; }
  .tl-opts { display:flex; flex-wrap:wrap; gap:7px; }
  .tl-opt { border:1px solid var(--border); background:var(--off); border-radius:999px; padding:9px 14px; font-family:var(--font);
            font-size:13.5px; font-weight:500; color:var(--body); cursor:pointer; min-height:40px; text-align:left; line-height:1.25;
            transition:background 0.12s, border-color 0.12s, color 0.12s; }
  .tl-opt.on { background:rgba(212,134,43,0.14); border-color:var(--amber); color:#7a4a0c; font-weight:600; }
  .tl-body .tl-card { margin-top:20px; }

  .tl-sec { margin-top:38px; padding-top:28px; border-top:1px solid var(--border); }
  .tl-h2 { font-size:20px; font-weight:800; letter-spacing:-0.4px; color:var(--dark); margin:0 0 14px; }
  .tl-p { font-size:14.5px; line-height:1.75; color:var(--muted); margin:0 0 12px; }
  .tl-faq { border-bottom:1px solid var(--border); }
  .tl-faq summary { cursor:pointer; list-style:none; padding:14px 26px 14px 0; font-size:14.5px; font-weight:600; color:var(--dark); position:relative; }
  .tl-faq summary::-webkit-details-marker { display:none; }
  .tl-faq summary::after { content:"+"; position:absolute; right:4px; top:12px; font-size:18px; font-weight:500; color:var(--muted); }
  .tl-faq[open] summary::after { content:"–"; }
  .tl-faq p { font-size:14px; line-height:1.7; color:var(--muted); margin:0 0 14px; }

  .tl-promo { display:flex; align-items:center; gap:14px; width:100%; text-align:left; border:none; cursor:pointer;
              font-family:var(--font); border-radius:var(--r); padding:16px; margin-top:18px;
              background:linear-gradient(135deg, rgba(212,134,43,0.16), rgba(45,122,79,0.10)); }
  .tl-promo-i { width:46px; height:46px; border-radius:14px; background:var(--white); font-size:23px; flex-shrink:0;
                display:flex; align-items:center; justify-content:center; box-shadow:var(--shadow-sm); }
  .tl-promo-b { flex:1; min-width:0; }
  .tl-promo-t { font-size:15px; font-weight:700; color:var(--dark); letter-spacing:-0.2px; }
  .tl-promo-d { font-size:12.5px; line-height:1.45; color:var(--muted); margin-top:2px; }
  .tl-promo-c { font-size:13px; font-weight:700; color:var(--dark); background:var(--white); border-radius:999px;
                padding:8px 14px; flex-shrink:0; box-shadow:var(--shadow-sm); }
`;
