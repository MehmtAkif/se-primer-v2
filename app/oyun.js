// SE Primer v2 — oyun akışı (durum makinesi), davranış ölçümü ve model müdahalesi.
import { GIRIS_SORULARI, ACILIS, SAHNELER, SONLAR, HEDEF_NOTU, sonuBelirle } from "./hikaye.js";
import { modeliYukle, modelDurumu, etkinMod, tahminEt, kararEsigi } from "./model.js";

const SURE_SINIRI_SN = 60;      // "deneyimliyim" diyen için v1 süre baskısı
const KAYIT_ANAHTARI = "primer_v2_kayitlar";
const CSV_SUTUNLARI = [
  "oturum_id", "kaynak", "tarih", "sahne_no", "seviye", "rol", "hedef",
  "karar_suresi_sn", "ilk_tiklama_sn", "secim_degistirme", "ipucu_goruldu",
  "onceki_riskli", "bu_secim_riskli", "secim", "sure_doldu", "geri_alindi",
  "model_p", "model_surum", "mod", "son", "kotu_son",
];

const parametreler = new URLSearchParams(location.search);
const VERI_MODU = parametreler.get("veri") === "1";
const $ = (sec) => document.querySelector(sec);
const ekran = () => $("#ekran");

let S; // oturum durumu
let modelYukleniyor = false;

// Rastgele UUID v4. crypto.randomUUID yalnız güvenli bağlamda (https / localhost) var;
// telefon bilgisayara yerel ağ IP'siyle (http://192.168…) bağlanınca getRandomValues ile üretiriz.
function rastgeleKimlik() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function yeniOturum() {
  S = {
    oturumId: rastgeleKimlik(),
    seviye: null, rol: null, hedef: null,
    sahneIdx: 0,
    secimler: [],          // {sahne_no, secim, riskli}
    satirlar: [],          // her karar bir satır (CSV)
    mudahale: false,       // model p ≥ eşik verdi mi (oturum boyunca kalıcı)
    geriAlHakki: true,
    sahne: null,
    sonP: null,
    mod: "kapali",
  };
}

// ------------------------------------------------------------------ yardımcılar
function el(etiket, ozellik = {}, ...cocuklar) {
  const e = document.createElement(etiket);
  for (const [k, v] of Object.entries(ozellik)) {
    if (k === "cy") e.dataset.cy = v;
    else if (k === "sinif") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of cocuklar.flat()) if (c != null) e.append(c);
  return e;
}

function yuvarla(x, basamak = 1) {
  const k = 10 ** basamak;
  return Math.round(x * k) / k;
}

function altBilgiyiGuncelle() {
  const d = modelDurumu();
  let metin;
  if (modelYukleniyor) {
    metin = "model: yükleniyor… · şimdilik v1 kuralları";
  } else if (!d.oturum) {
    metin = `model: kapalı${d.hata ? " (yüklenemedi)" : ""} · v1 kuralları`;
  } else {
    const kaynak = d.kaynak === "hf" ? `HF @${(d.commit || "").slice(0, 7)}` : "yerel kopya";
    const modAd = { acik: "açık", golge: "gölge", kapali: "kapalı" }[S?.mod] || d.mod;
    metin = `model ${d.surum || ""} · ${kaynak} · bu oturum: ${modAd}`;
  }
  $("[data-cy=model-durum]").textContent = metin;
  $("[data-cy=son-p]").textContent = S?.sonP == null ? "—" : S.sonP.toFixed(4);
  $("[data-cy=mudahale-durum]").textContent = S?.mudahale ? "müdahale: evet" : "müdahale: hayır";
}

// ------------------------------------------------------------------ GİRİŞ
function girisEkrani() {
  yeniOturum();
  S.mod = etkinMod(S.oturumId, VERI_MODU);
  altBilgiyiGuncelle();

  const basla = el("button", { cy: "basla", sinif: "birincil", disabled: true, onclick: () => sahneEkrani() }, "Başla");
  const riza = VERI_MODU
    ? el("input", { type: "checkbox", cy: "riza", id: "riza", onchange: kontrol })
    : null;

  function kontrol() {
    const tamam = S.seviye != null && S.rol != null && S.hedef != null && (!VERI_MODU || riza.checked);
    basla.disabled = !tamam;
  }

  const sorular = GIRIS_SORULARI.map((q) =>
    el("fieldset", { sinif: "soru" },
      el("legend", {}, q.soru),
      el("div", { sinif: "secenekler" },
        q.secenekler.map((o) =>
          el("button", {
            sinif: "secenek", cy: `giris-${q.ad}-${o.deger}`, type: "button",
            onclick: (ev) => {
              S[q.ad] = o.deger;
              ev.currentTarget.parentElement.querySelectorAll("button").forEach((b) => b.classList.remove("secili"));
              ev.currentTarget.classList.add("secili");
              kontrol();
            },
          }, o.etiket)))));

  ekran().replaceChildren(
    el("section", { cy: "giris", sinif: "kart" },
      el("p", { sinif: "ust-etiket" }, "SE Primer · Hastane krizi"),
      el("h1", {}, ACILIS.baslik),
      el("p", {}, ACILIS.metin),
      sorular,
      VERI_MODU
        ? el("label", { sinif: "riza", for: "riza" }, riza,
            " Ad, e-posta, cihaz veya konum toplanmadığını biliyorum; kararlarımın ve sürelerimin anonim olarak ödevde kullanılmasını kabul ediyorum.")
        : null,
      basla));
}

// ------------------------------------------------------------------ SAHNE
function sahneEkrani() {
  const sahne = SAHNELER[S.sahneIdx];
  S.sahne = { t0: Date.now(), ilkTiklama: null, secili: null, degisim: 0, ipucu: S.seviye === 0, zamanlayici: null };

  const onayla = el("button", { cy: "onayla", sinif: "birincil", disabled: true, onclick: () => kararVer(S.sahne.secili, false) }, "Kararı onayla");

  const secenekDugmesi = (harf) =>
    el("button", {
      sinif: "secenek genis", cy: `secenek-${harf}`, type: "button",
      onclick: (ev) => {
        const s = S.sahne;
        if (s.ilkTiklama == null) s.ilkTiklama = Date.now();
        else if (s.secili !== harf) s.degisim += 1;
        s.secili = harf;
        ev.currentTarget.parentElement.querySelectorAll("button").forEach((b) => b.classList.remove("secili"));
        ev.currentTarget.classList.add("secili");
        onayla.disabled = false;
      },
    }, el("b", {}, `${harf}) `), sahne.secenekler[harf].etiket);

  const ipucuKutusu = el("div", { cy: "ipucu", sinif: "tutor", hidden: !S.sahne.ipucu },
    el("b", {}, "Tutor: "), sahne.ipucu);
  const ipucuIste = el("button", {
    cy: "ipucu-iste", sinif: "ikincil", type: "button", hidden: S.sahne.ipucu,
    onclick: (ev) => { S.sahne.ipucu = true; ipucuKutusu.hidden = false; ev.currentTarget.hidden = true; },
  }, "İpucu iste");

  // Model müdahalesi: tetiklendiği karardan sonra gelen her sahnede mentor görünür.
  const mentor = S.mudahale
    ? el("div", { cy: "mentor", sinif: "mentor" },
        el("b", {}, "Mentor Deniz araya giriyor: "), sahne.mentor,
        el("div", { sinif: "kucuk" }, "Süre baskısı kaldırıldı. Acele etme."),
        S.geriAlHakki && S.secimler.length > 0
          ? el("button", { cy: "geri-al", sinif: "ikincil", type: "button", onclick: sonKarariGeriAl }, "Son kararımı gözden geçir")
          : null)
    : null;

  const sureVar = S.seviye === 2 && !S.mudahale;
  const sayac = sureVar ? el("div", { cy: "sayac", sinif: "sayac" }, `${SURE_SINIRI_SN} sn`) : null;

  ekran().replaceChildren(
    el("section", { cy: "sahne", "data-sahne": sahne.no, sinif: "kart" },
      el("div", { sinif: "satir" },
        el("p", { sinif: "ust-etiket" }, `Karar ${sahne.no}/5 · ${sahne.kategori}`),
        sayac),
      el("h2", { cy: "sahne-baslik" }, sahne.baslik),
      el("p", {}, sahne.metin),
      el("p", { sinif: "rol" }, sahne.rol[S.rol]),
      mentor,
      el("div", { sinif: "secenekler dikey" }, secenekDugmesi("A"), secenekDugmesi("B")),
      ipucuKutusu,
      el("div", { sinif: "satir" }, ipucuIste, onayla)));

  if (sureVar) {
    S.sahne.zamanlayici = setInterval(() => {
      const kalan = SURE_SINIRI_SN - Math.floor((Date.now() - S.sahne.t0) / 1000);
      sayac.textContent = `${Math.max(0, kalan)} sn`;
      sayac.classList.toggle("acil", kalan <= 10);
      if (kalan <= 0) {
        // Süre doldu: ekip panikle riskli seçeneği uygular (v1 kuralı, K3).
        const riskliHarf = sahne.secenekler.A.riskli ? "A" : "B";
        kararVer(riskliHarf, true);
      }
    }, 250);
  }
}

async function kararVer(harf, sureDoldu) {
  const s = S.sahne;
  if (s.bitti) return;
  s.bitti = true;
  clearInterval(s.zamanlayici);

  const sahne = SAHNELER[S.sahneIdx];
  const secenek = sahne.secenekler[harf];
  const simdi = Date.now();
  const kararSuresi = Math.min(120, (simdi - s.t0) / 1000);
  const ozellikler = {
    sahne_no: sahne.no,
    seviye: S.seviye,
    karar_suresi_sn: yuvarla(kararSuresi),
    ilk_tiklama_sn: yuvarla(s.ilkTiklama == null ? kararSuresi : Math.min(120, (s.ilkTiklama - s.t0) / 1000)),
    secim_degistirme: s.degisim,
    ipucu_goruldu: s.ipucu ? 1 : 0,
    onceki_riskli: S.secimler.filter((x) => x.riskli).length,
    bu_secim_riskli: secenek.riskli ? 1 : 0,
  };

  let p = null;
  try {
    p = S.mod === "kapali" ? null : await tahminEt(ozellikler);
  } catch (e) {
    console.warn("tahmin başarısız, v1 kurallarıyla devam", e);
  }
  S.sonP = p;
  if (S.mod === "acik" && p != null && p >= kararEsigi()) {
    S.mudahale = true; // etkisi bir sonraki sahneden itibaren görülür
  }

  S.secimler.push({ sahne_no: sahne.no, secim: harf, riskli: secenek.riskli });
  S.satirlar.push({
    oturum_id: S.oturumId,
    kaynak: "gercek",
    tarih: new Date().toISOString().slice(0, 10),
    ...ozellikler,
    rol: S.rol,
    hedef: S.hedef,
    secim: harf,
    sure_doldu: sureDoldu ? 1 : 0,
    geri_alindi: 0,
    model_p: p == null ? "" : p.toFixed(6),
    model_surum: modelDurumu().surum || "",
    mod: S.mod,
  });
  altBilgiyiGuncelle();
  sonucEkrani(sahne, secenek, sureDoldu);
}

function sonKarariGeriAl() {
  // Mentorun verdiği tek geri alma hakkı: önceki sahneye dön, kararı yeniden ver.
  S.geriAlHakki = false;
  S.secimler.pop();
  const son = S.satirlar[S.satirlar.length - 1];
  if (son) son.geri_alindi = 1;
  S.sahneIdx -= 1;
  sahneEkrani();
}

function sonucEkrani(sahne, secenek, sureDoldu) {
  const sonSahne = S.sahneIdx === SAHNELER.length - 1;
  ekran().replaceChildren(
    el("section", { cy: "sonuc", sinif: "kart" },
      el("p", { sinif: "ust-etiket" }, `Karar ${sahne.no}/5 · ${sahne.kategori} · sonuç`),
      sureDoldu ? el("p", { cy: "sure-doldu", sinif: "uyari" }, "Süre doldu: karar veremedin, ekip panikle riskli yolu uyguladı.") : null,
      el("p", { sinif: "secilen" }, el("b", {}, "Seçimin: "), secenek.etiket),
      el("h3", {}, "Ne oldu?"),
      el("p", { cy: "sonuc-ne" }, secenek.ne),
      el("h3", {}, "Neden?"),
      el("p", { cy: "sonuc-neden" }, secenek.neden),
      S.mudahale
        ? el("details", { cy: "derin", sinif: "derin", open: true },
            el("summary", {}, "Derinlemesine: neden?"), el("p", {}, sahne.derin))
        : null,
      el("button", {
        cy: "devam", sinif: "birincil",
        onclick: () => {
          if (sonSahne) sonEkrani();
          else { S.sahneIdx += 1; sahneEkrani(); }
        },
      }, sonSahne ? "Sonu gör" : "Devam")));
}

// ------------------------------------------------------------------ SON
function sonEkrani() {
  const riskli = S.secimler.filter((x) => x.riskli).length;
  const son = sonuBelirle(riskli);
  for (const r of S.satirlar) {
    r.son = son;
    r.kotu_son = son === "kotu" ? 1 : 0;
  }
  let kayitSayisi = null;
  if (VERI_MODU) kayitSayisi = kaydet(S.satirlar);

  const ozet = el("ol", { sinif: "ozet" },
    S.secimler.map((x) => {
      const sahne = SAHNELER[x.sahne_no - 1];
      return el("li", { sinif: x.riskli ? "riskli" : "guvenli" },
        `${sahne.kategori}: ${sahne.secenekler[x.secim].etiket}`);
    }));

  ekran().replaceChildren(
    el("section", { cy: "son", "data-son": son, sinif: `kart son-${son}` },
      el("h2", { cy: "son-baslik" }, SONLAR[son].baslik),
      el("p", {}, SONLAR[son].metin),
      el("p", { sinif: "kucuk" }, `Riskli karar sayın: ${riskli}/5`),
      ozet,
      el("p", { sinif: "tutor" }, HEDEF_NOTU[S.hedef]),
      VERI_MODU
        ? el("div", { cy: "veri-kutusu", sinif: "veri" },
            el("p", {}, `Bu oturum bu cihaza kaydedildi. Cihazdaki toplam: `,
              el("b", { cy: "kayit-sayisi" }, String(kayitSayisi)), " oturum."),
            el("div", { sinif: "satir" },
              el("button", { cy: "csv-indir", sinif: "ikincil", onclick: csvIndir }, "Tüm kayıtları CSV indir"),
              el("button", { cy: "kayit-sil", sinif: "ikincil", onclick: kayitlariSil }, "Kayıtları sil")))
        : null,
      el("button", { cy: "yeniden", sinif: "birincil", onclick: girisEkrani }, "Yeniden oyna")));
}

// ------------------------------------------------------------------ veri (yalnız bu cihaz)
function kayitlariOku() {
  try {
    return JSON.parse(localStorage.getItem(KAYIT_ANAHTARI) || "[]");
  } catch {
    return [];
  }
}

function kaydet(satirlar) {
  const hepsi = kayitlariOku().concat(satirlar);
  try {
    localStorage.setItem(KAYIT_ANAHTARI, JSON.stringify(hepsi));
  } catch (e) {
    console.warn("localStorage yazılamadı", e);
  }
  return new Set(hepsi.map((r) => r.oturum_id)).size;
}

function csvMetni(satirlar) {
  const kacis = (v) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [CSV_SUTUNLARI.join(","), ...satirlar.map((r) => CSV_SUTUNLARI.map((c) => kacis(r[c])).join(","))].join("\n") + "\n";
}

function csvIndir() {
  const blob = new Blob([csvMetni(kayitlariOku())], { type: "text/csv;charset=utf-8" });
  const a = el("a", { href: URL.createObjectURL(blob), download: `primer_oturumlar_${Date.now()}.csv` });
  document.body.append(a);
  a.click();
  a.remove();
}

function kayitlariSil() {
  if (confirm("Bu cihazdaki tüm oturum kayıtları silinsin mi? (Önce CSV indirdiğinden emin ol.)")) {
    localStorage.removeItem(KAYIT_ANAHTARI);
    const k = $("[data-cy=kayit-sayisi]");
    if (k) k.textContent = "0";
  }
}

// ------------------------------------------------------------------ model laboratuvarı (parite + demo)
const LAB_VARSAYILAN = {
  sahne_no: 2, seviye: 2, karar_suresi_sn: 45, ilk_tiklama_sn: 12,
  secim_degistirme: 3, ipucu_goruldu: 0, onceki_riskli: 1, bu_secim_riskli: 1,
};

function laboratuvar() {
  const d = modelDurumu();
  const kutu = $("#lab");
  if (!d.oturum) {
    kutu.replaceChildren(el("p", { sinif: "kucuk" }, modelYukleniyor ? "Model yükleniyor…" : "Model yüklenmedi; laboratuvar kapalı."));
    return;
  }
  const girdiler = d.config.features.map((f) =>
    el("label", {}, f.name,
      el("input", { type: "number", step: "any", name: f.name, cy: `lab-${f.name}`, value: LAB_VARSAYILAN[f.name] ?? f.example })));
  const cikti = el("output", { cy: "p" }, "—");
  const hesapla = el("button", {
    cy: "lab-hesapla", sinif: "birincil", type: "button",
    onclick: async () => {
      const x = Object.fromEntries(girdiler.map((l) => [l.querySelector("input").name, Number(l.querySelector("input").value)]));
      const p = await tahminEt(x);
      cikti.textContent = p.toFixed(6);
      cikti.dataset.p = String(p); // tam hassasiyet (parite testi bunu okur)
      cikti.dataset.karar = p >= kararEsigi() ? "mudahale" : "yok";
      karar.textContent = p >= kararEsigi() ? "→ müdahale (mentor + süre baskısı kalkar)" : "→ müdahale yok (v1 akışı)";
    },
  }, "p(kötü son) hesapla");
  const karar = el("span", { sinif: "kucuk", cy: "lab-karar" }, "");
  kutu.replaceChildren(
    el("p", { sinif: "kucuk" }, `Uygulamanın kendi çıkarım yolu (onnxruntime-web). Eşik: ${kararEsigi()}`),
    el("div", { sinif: "lab-izgara" }, girdiler),
    el("div", { sinif: "satir" }, hesapla, el("span", {}, "p = ", cikti), karar));
}

// ------------------------------------------------------------------ başlat
// Oyun modeli BEKLEMEZ: giriş ekranı hemen açılır, model arka planda iner.
// Model gelene kadar oturum "kapalı" (v1 kuralları) sayılır; gelince sonraki karardan itibaren devreye girer.
async function baslat() {
  if (VERI_MODU) $("[data-cy=veri-banner]").hidden = false;
  if (parametreler.get("lab") === "1") $("#lab-detay").open = true;
  modelYukleniyor = true;
  girisEkrani();
  laboratuvar();
  await modeliYukle();
  modelYukleniyor = false;
  if (S.mod === "kapali") S.mod = etkinMod(S.oturumId, VERI_MODU);
  altBilgiyiGuncelle();
  laboratuvar();
  document.body.dataset.hazir = "1"; // testler için: model yüklemesi bitti (başarılı ya da değil)
}

baslat();
