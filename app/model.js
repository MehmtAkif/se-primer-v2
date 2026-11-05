// Model katmanı: site.json → (HF commit'e sabit URL | yerel kopya) → onnxruntime-web.
// Sözleşme (config.json): features sırası = girdi sırası, classes sırası = çıktı sırası.
// Girdi tensörü 'input' float32 [n, f]; çıktı 'probabilities' float32 [n, 2].
/* global ort */

const durum = {
  oturum: null,
  config: null,
  kaynak: null,   // "hf" | "yerel" | null
  taban: null,
  surum: null,
  commit: null,
  mod: "kapali",  // kapali | golge | kanarya | acik (istenen)
  oran: 1,
  hata: null,
};

function parametre(ad) {
  return new URLSearchParams(location.search).get(ad);
}

async function jsonAl(url) {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error(`${url} → HTTP ${r.status}`);
  return r.json();
}

const KAYNAK_ZAMAN_ASIMI_MS = 15000; // bir kaynak bundan uzun sürerse sıradakine geç

function zamanAsimi(ms, ne) {
  return new Promise((_, reddet) => setTimeout(() => reddet(new Error(`${ne}: ${ms / 1000} sn zaman aşımı`)), ms));
}

async function kaynaktanYukle(taban) {
  const yukle = (async () => {
    const config = await jsonAl(taban + "config.json");
    const oturum = await ort.InferenceSession.create(taban + "model.onnx");
    return { config, oturum };
  })();
  return Promise.race([yukle, zamanAsimi(KAYNAK_ZAMAN_ASIMI_MS, taban)]);
}

export async function modeliYukle() {
  let site = {};
  try {
    site = await jsonAl("site.json");
  } catch {
    site = {};
  }
  const dagitim = site.dagitim || { mod: "acik", oran: 1 };
  durum.mod = parametre("mod") || dagitim.mod || "acik";
  durum.oran = Number(dagitim.oran ?? 1);
  durum.surum = site.model?.surum || null;
  durum.commit = site.model?.commit || null;

  if (durum.mod === "kapali" || typeof ort === "undefined") {
    durum.hata = typeof ort === "undefined" ? "onnxruntime-web yüklenemedi" : null;
    return durum;
  }
  ort.env.wasm.numThreads = 1;
  // Çalışma zamanı repoda (vendor/): internetsiz yerel ağda da çalışsın, CDN'e bağımlı kalmasın.
  ort.env.wasm.wasmPaths = new URL("../vendor/onnxruntime-web/", import.meta.url).href;

  // Öncelik: ?model=yerel → yerel kopya. Aksi halde HF (commit'e sabit), olmazsa yerel yedek.
  const denemeler = [];
  if (parametre("model") !== "yerel" && site.model?.taban) denemeler.push(["hf", site.model.taban]);
  denemeler.push(["yerel", site.yedek_taban || "model/"]);

  for (const [ad, taban] of denemeler) {
    try {
      const { config, oturum } = await kaynaktanYukle(taban);
      Object.assign(durum, { config, oturum, kaynak: ad, taban, hata: null });
      durum.surum = durum.surum || config.version;
      return durum;
    } catch (e) {
      durum.hata = e.message || String(e);
    }
  }
  durum.mod = "kapali";
  return durum;
}

export function modelDurumu() {
  return durum;
}

// Oturum kimliğinden [0,1) arası kararlı bir sayı (FNV-1a). Kanarya kovası için.
export function kova(oturumId) {
  let h = 0x811c9dc5;
  for (const ch of oturumId) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h / 0x100000000;
}

// Bu oturumda model oyunu etkileyebilir mi? ("acik" | "golge" | "kapali")
export function etkinMod(oturumId, veriModu) {
  if (!durum.oturum) return "kapali";
  if (veriModu) return "golge";
  if (durum.mod === "acik") return "acik";
  if (durum.mod === "kanarya") return kova(oturumId) < durum.oran ? "acik" : "golge";
  if (durum.mod === "golge") return "golge";
  return "kapali";
}

// ozellikler: { sahne_no: 1, seviye: 2, ... } → p(kötü son)
export async function tahminEt(ozellikler) {
  if (!durum.oturum) return null;
  const adlar = durum.config.features.map((f) => f.name);
  const x = Float32Array.from(adlar.map((a) => Number(ozellikler[a])));
  const cikti = await durum.oturum.run({ input: new ort.Tensor("float32", x, [1, adlar.length]) });
  const p = cikti.probabilities.data;
  const i = durum.config.classes.indexOf("1");
  return Number(p[i]);
}

export function kararEsigi() {
  return durum.config?.decision_threshold ?? 0.5;
}
