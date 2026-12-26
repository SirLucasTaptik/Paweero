// ─────────────────────────────────────────────────────────────────────────────
// PAWEERO — HAYVAN ÇEVİRMENİ: SES TANIMA MOTORU
//
// Bu dosya yalnızca kullanıcı "dinle"ye bastığında yüklenir (dinamik import).
// İçinde ağır iki parça var: MediaPipe'ın WASM çalıştırıcısı ve YAMNet modeli.
// İkisi de paweero.com'dan gelir ve tarayıcıda çalışır — kayıt hiçbir sunucuya
// gönderilmez. Sayfanın "ses telefonundan çıkmaz" sözü buna dayanıyor; buraya
// bir ağ çağrısı eklenirse o söz de yalan olur.
//
// YAMNet bir "çevirmen" değil, ses olayı sınıflandırıcısıdır: 521 sınıf arasında
// miyav, mırlama, tıslama, havlama, hırlama, inleme, uluma gibi sesleri tanır.
// Ne anlama geldiği yorumu Translator.jsx'teki metinlerde, burada değil.
// ─────────────────────────────────────────────────────────────────────────────
import loaderUrl from "@mediapipe/tasks-audio/wasm/audio_wasm_internal.js?url";
import binaryUrl from "@mediapipe/tasks-audio/wasm/audio_wasm_internal.wasm?url";
import modelUrl from "./assets/yamnet.tflite?url";

// Modelin sınıf sırası. Adla değil sırayla okuyoruz çünkü aynı ad başka
// sınıflarda da geçebiliyor ("Whimper" insan için de var). Model dosyası
// değişirse sıra da değişebilir; aşağıdaki denetim bunu sessizce geçirmez.
const IDX = {
  speech: 0, animal: 67, pets: 68,
  dog: 69, bark: 70, yip: 71, howl: 72, bowwow: 73, growl: 74, whimper: 75,
  cat: 76, purr: 77, meow: 78, hiss: 79, caterwaul: 80,
};
const EXPECTED = {
  0: "Speech", 69: "Dog", 70: "Bark", 71: "Yip", 72: "Howl", 73: "Bow-wow", 74: "Growling",
  75: "Whimper (dog)", 76: "Cat", 77: "Purr", 78: "Meow", 79: "Hiss", 80: "Caterwaul",
};

// Eşikler. YAMNet'in puanları sınıflar arasında kalibre edilmiş olasılıklar
// değil; bu sayılar ölçülmüş örneklerle seçildi ve gerçek kayıtlarla gözden
// geçirilmeli. İkisinin arası "emin değilim" olarak gösterilir.
const SURE = 0.5;      // bu ve üstü: net duyuldu
const MAYBE = 0.2;     // bunun altı: o ses sayılmaz
const SPECIES = 0.3;   // tür belli ama ses tipi belli değil
const MAX_SECONDS = 30;

// Model bu çiftleri çoğu zaman birlikte işaretliyor (güçlü bir miyav "feryat"
// sınıfını da yükseltir). İkincisini "ayrıca duydum" diye saymak yanıltıcı olur.
const TWIN = { meow: "caterwaul", caterwaul: "meow", bark: "yip", yip: "bark" };

let classifierPromise = null;

export function loadClassifier() {
  if (!classifierPromise) {
    classifierPromise = (async () => {
      const { AudioClassifier } = await import("@mediapipe/tasks-audio");
      return AudioClassifier.createFromOptions(
        { wasmLoaderPath: loaderUrl, wasmBinaryPath: binaryUrl },
        { baseOptions: { modelAssetPath: modelUrl }, maxResults: -1 },
      );
    })();
    // Yükleme başarısız olduysa (bağlantı koptu vb.) bir sonraki deneme
    // baştan başlayabilsin; reddedilmiş söz önbellekte kalmasın.
    classifierPromise.catch(() => { classifierPromise = null; });
  }
  return classifierPromise;
}

// Kaydı ya da yüklenen dosyayı (ses veya video) tek kanallı ham örneklere çevirir.
async function decodeToMono(arrayBuffer) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) throw new Error("no_audio_context");
  const ctx = new AC();
  try {
    // Eski Safari yalnızca geri çağrımlı biçimi destekliyor; ikisini de kapsa.
    const audio = await new Promise((resolve, reject) => {
      const p = ctx.decodeAudioData(arrayBuffer, resolve, reject);
      if (p && typeof p.then === "function") p.then(resolve, reject);
    });
    const length = Math.min(audio.length, Math.round(audio.sampleRate * MAX_SECONDS));
    const out = new Float32Array(length);
    const channels = audio.numberOfChannels;
    for (let c = 0; c < channels; c++) {
      const data = audio.getChannelData(c);
      for (let i = 0; i < length; i++) out[i] += data[i] / channels;
    }
    return { samples: out, sampleRate: audio.sampleRate, duration: length / audio.sampleRate };
  } finally {
    ctx.close?.().catch?.(() => {});
  }
}

/**
 * Bir kaydı çözümler.
 * Dönen değer:
 *   { kind:"sound",   sound, species, confidence:"high"|"low", others:[sound…] }
 *   { kind:"species", species }            // kedi/köpek sesi var ama tipi belirsiz
 *   { kind:"none",    hint:"quiet"|"speech"|"other" }
 */
export async function analyze(arrayBuffer) {
  const { samples, sampleRate, duration } = await decodeToMono(arrayBuffer);

  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i] < 0 ? -samples[i] : samples[i];
    if (v > peak) peak = v;
  }
  if (duration < 0.5 || peak < 0.004) return { kind: "none", hint: "quiet", duration };

  // Telefon mikrofonu uzaktaki bir hayvanı kısık kaydeder. Model yüksek sesli
  // YouTube kayıtlarıyla eğitildi; kısık kaydı makul bir düzeye çekiyoruz.
  if (peak < 0.5) {
    const gain = Math.min(20, 0.8 / peak);
    for (let i = 0; i < samples.length; i++) samples[i] *= gain;
  }

  const classifier = await loadClassifier();
  const windows = [];
  let checked = false;
  const run = (clip) => {
    for (const r of classifier.classify(clip, sampleRate)) {
      const cats = r.classifications?.[0]?.categories || [];
      if (!checked && cats.length) {
        checked = true;
        const byIndex = new Map(cats.map(c => [c.index, c.categoryName]));
        for (const [i, name] of Object.entries(EXPECTED)) {
          if (byIndex.get(Number(i)) !== name) throw new Error("model_labels_changed");
        }
      }
      const scores = new Float32Array(521);
      for (const c of cats) if (c.index < 521) scores[c.index] = c.score;
      windows.push(scores);
    }
  };
  run(samples);
  // Model sesi ~1 saniyelik, üst üste binmeyen pencerelere böler. Kısa bir miyav
  // iki pencerenin arasına düşerse ikisinde de zayıf kalır; yarım pencere
  // kaydırılmış ikinci bir geçiş bunu yakalar.
  const offset = Math.round(sampleRate * 0.4875);
  if (samples.length > offset + sampleRate) run(samples.subarray(offset));
  if (!windows.length) return { kind: "none", hint: "quiet", duration };

  const peakOf = (i) => windows.reduce((m, w) => (w[i] > m ? w[i] : m), 0);
  const cat = peakOf(IDX.cat), dog = peakOf(IDX.dog);

  const ranked = [
    { sound: "meow",      species: "cat", score: peakOf(IDX.meow) },
    { sound: "purr",      species: "cat", score: peakOf(IDX.purr) },
    { sound: "hiss",      species: "cat", score: peakOf(IDX.hiss) },
    { sound: "caterwaul", species: "cat", score: peakOf(IDX.caterwaul) },
    { sound: "bark",      species: "dog", score: Math.max(peakOf(IDX.bark), peakOf(IDX.bowwow)) },
    { sound: "yip",       species: "dog", score: peakOf(IDX.yip) },
    { sound: "howl",      species: "dog", score: peakOf(IDX.howl) },
    { sound: "whimper",   species: "dog", score: peakOf(IDX.whimper) },
    // Hırlamayı kediler de yapar; türü o kayıttaki genel kedi/köpek puanı belirler.
    { sound: "growl",     species: cat > dog ? "cat" : "dog", score: peakOf(IDX.growl) },
  ].sort((a, b) => b.score - a.score);

  const best = ranked[0];
  if (best.score >= MAYBE) {
    return {
      kind: "sound", sound: best.sound, species: best.species,
      confidence: best.score >= SURE ? "high" : "low",
      others: ranked.slice(1)
        .filter(r => r.score >= 0.3 && r.score >= best.score * 0.5 && TWIN[best.sound] !== r.sound)
        .map(r => r.sound),
      duration,
    };
  }
  if (Math.max(cat, dog) >= SPECIES) return { kind: "species", species: cat > dog ? "cat" : "dog", duration };
  return { kind: "none", hint: peakOf(IDX.speech) >= 0.5 ? "speech" : "other", duration };
}
