"""SE Primer v2 — "kötü sona gidiş riski" modelini eğitir, ölçer, eval kapısından geçerse paketler.

Tek komut:   python train.py
Kapı demosu: python train.py --etiket-karistir   (etiketler karıştırılır → metrik düşer → exit 1, model/ değişmez)

Akış: data/oturumlar.csv → oturum bazlı bölme → Pipeline(StandardScaler → LogisticRegression)
      → metrikler → KABUL kapısı (spec.md §3) → ONNX'e aktar + sklearn ile eşdeğerlik (≤1e-4)
      → model/{model.onnx, config.json, README.md}
Kapıdan geçemeyen aday _out/aday/ klasöründe kalır; model/ klasörüne hiçbir şey yazılmaz.
"""
import argparse
import hashlib
import json
import shutil
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import sklearn
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, brier_score_loss, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import GroupShuffleSplit
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

BURASI = Path(__file__).resolve().parent
VERI = BURASI / "data" / "oturumlar.csv"
ADAY = BURASI / "_out" / "aday"
MODEL_DIR = BURASI / "model"

SEED = 13
SURUM = "v2.0-rc1"  # rc1: yalnız sentetik veri · v2.0: gerçek oturumlar eklenince
HEDEF = "kotu_son"
KARAR_ESIGI = 0.50  # oyun içi müdahale eşiği (spec.md §2)

# spec.md §3 — eğitimden ÖNCE yazıldı. Burayı değiştirmek spec'i değiştirmek demektir.
KABUL = {"auc": 0.75, "recall_kotu": 0.70}
ONNX_TOLERANS = 1e-4

OZELLIKLER = [
    # (ad, açıklama, birim)
    ("sahne_no", "Kararın verildiği sahne (1–5)", "sıra"),
    ("seviye", "Girişte beyan edilen seviye: 0 yeni, 1 orta, 2 deneyimli", "kategori"),
    ("karar_suresi_sn", "Sahne açılışından onaya kadar geçen süre (tereddüt)", "saniye"),
    ("ilk_tiklama_sn", "Sahne açılışından ilk seçenek tıklamasına kadar geçen süre", "saniye"),
    ("secim_degistirme", "Onaydan önce seçimin kaç kez değiştirildiği", "adet"),
    ("ipucu_goruldu", "Bu sahnede tutor ipucu görüldü mü", "0/1"),
    ("onceki_riskli", "Bu karardan önceki riskli seçim sayısı", "adet"),
    ("bu_secim_riskli", "Bu kararda riskli seçenek mi onaylandı", "0/1"),
]
AD = [o[0] for o in OZELLIKLER]


def metrikleri_hesapla(model, X, y, maske_erken, maske_gercek):
    p = model.predict_proba(X)[:, 1]
    tahmin = (p >= KARAR_ESIGI).astype(int)
    m = {
        "auc": roc_auc_score(y, p),
        "recall_kotu": recall_score(y, tahmin),
        "precision_kotu": precision_score(y, tahmin, zero_division=0),
        "accuracy": accuracy_score(y, tahmin),
        "brier": brier_score_loss(y, p),
    }
    # Kapı dışı, bilgi amaçlı: erken uyarı (sahne 1–2) ve yalnız gerçek veride AUC
    for ad, maske in [("auc_erken_sahne_1_2", maske_erken), ("auc_yalniz_gercek", maske_gercek)]:
        m[ad] = roc_auc_score(y[maske], p[maske]) if maske.sum() > 0 and len(set(y[maske])) == 2 else None
    return {k: (round(float(v), 4) if v is not None else None) for k, v in m.items()}


def onnx_aktar(model, X_ornek, yol):
    """model.onnx üretir ve sklearn ile karşılaştırır (başlangıç reposundaki onnx_aktar ile aynı sözleşme).

    Girdi 'input' float32 [n, 8] (sıra = config.features); çıktı 'label' [n] ve 'probabilities' [n, 2].
    """
    import onnxruntime as ort
    from skl2onnx import to_onnx
    from skl2onnx.common.data_types import FloatTensorType

    onx = to_onnx(model, initial_types=[("input", FloatTensorType([None, X_ornek.shape[1]]))],
                  options={id(model): {"zipmap": False}}, target_opset=17)
    yol.write_bytes(onx.SerializeToString())
    oturum = ort.InferenceSession(str(yol), providers=["CPUExecutionProvider"])
    p_onnx = oturum.run(["probabilities"], {"input": X_ornek.astype(np.float32)})[0]
    fark = float(np.abs(p_onnx - model.predict_proba(X_ornek)).max())
    return fark


def model_karti(c):
    """Model kartı (Mitchell vd., 2019). Metrikler config.json'dan gelir → kart her eğitimde günceldir."""
    m, a, d = c["metrics"], c["acceptance"], c["data"]
    fmt = lambda v: "—" if v is None else v  # noqa: E731
    kaynak = " · ".join(f"{k}: {v['oturum']} oturum / {v['satir']} karar" for k, v in d["by_source"].items())
    katsayi = "\n".join(f"| `{k}` | {v:+.3f} |" for k, v in sorted(c["coefficients"].items(), key=lambda x: -abs(x[1])))
    ozellik = "\n".join(f"| {i} | `{f['name']}` | {f['label']} | {f['unit']} |" for i, f in enumerate(c["features"]))
    return f"""---
library_name: onnx
license: mit
language: tr
tags:
- onnx
- sklearn
- tabular-classification
- education
- game
pipeline_tag: tabular-classification
---

# {c["title"]} ({c["version"]})

{c["description"]}

## Amaç
SE Primer, yazılım mühendisi adayları için seçimli bir hastane krizi hikâyesidir. Model, her karardan
sonra oyuncunun **o ana kadarki davranışından** oturumun KÖTÜ sonla bitme olasılığını verir.
`p ≥ {c["decision_threshold"]}` ise oyun müdahale eder: Mentor Deniz Sokratik bir soru sorar, 60 sn süre
baskısı kalkar, sonuç açıklamaları derinleşir.

## Kullanılmaması gereken durumlar
- Kişiyi **değerlendirmek, notlamak, işe almak** veya "yetenekli/yeteneksiz" diye sınıflandırmak için.
- Bu oyunun dışındaki herhangi bir senaryo, sahne sayısı veya seçenek düzeni için (özellikler bu oyuna özgü).
- Gerçek bir olay yönetiminde (incident) nöbetçi mühendisin performansını tahmin etmek için.

## Model
- `Pipeline(StandardScaler → LogisticRegression(class_weight="balanced"))`, seed = {c["seed"]}
- Eğitim: Python {c["python_version"]}, scikit-learn {c["sklearn_version"]}; ONNX opset 17 (skl2onnx)
- Girdi `input` float32 `[n, {len(c["features"])}]`, çıktı `probabilities` float32 `[n, 2]` (sıra: `classes` = {c["classes"]})

| # | Özellik | Anlamı | Birim |
|---|---|---|---|
{ozellik}

Standartlaştırılmış katsayılar (büyükten küçüğe; + kötü son riskini artırır):

| Özellik | Katsayı |
|---|---|
{katsayi}

## Veri
- {kaynak}
- Bölme: {a["split"]}, `random_state={c["seed"]}` · eğitim {d["train_sessions"]} / test {d["test_sessions"]} oturum
- Veri dosyası sha256: `{d["sha256"][:16]}…` (sözlük: `data/SOZLUK.md` GitHub reposunda)
- Sentetik üretici kuralı ve tohumu: `data/veri_hazirla.py` başındaki açıklama

## Metrikler (test kümesi, oturum bazlı hold-out)

| Metrik | Değer | Kabul eşiği (spec.md, eğitimden önce) |
|---|---|---|
| ROC-AUC | {m["auc"]} | ≥ {a["auc"]} |
| Recall (kötü son) @ p≥{c["decision_threshold"]} | {m["recall_kotu"]} | ≥ {a["recall_kotu"]} |
| Precision (kötü son) | {m["precision_kotu"]} | — |
| Accuracy | {m["accuracy"]} | — |
| Brier skoru | {m["brier"]} | — (düşük iyi) |
| AUC, yalnız sahne 1–2 (erken uyarı) | {fmt(m["auc_erken_sahne_1_2"])} | — |
| AUC, yalnız gerçek oturumlar | {fmt(m["auc_yalniz_gercek"])} | — (az veri, güven aralığı geniş) |
| ONNX ↔ sklearn maks. fark | {m["onnx_sklearn_maks_fark"]} | ≤ {a["onnx_tolerance"]} |

## Sınırlar ve dürüst notlar
- **Etiket büyük ölçüde seçimlerden gelir.** Son, riskli seçim sayısıyla belirlenir; bu yüzden
  `onceki_riskli` ve `bu_secim_riskli` en güçlü özelliklerdir. Modelin katkısı, *aynı seçimi* yapan iki
  oyuncuyu davranışlarıyla (tereddüt, değiştirme) ayırabilmesidir: hızlı riskli seçim p≈0.20,
  45 sn tereddütlü aynı seçim p≈0.88 (bkz. `tests/parite.json`).
- **Sentetik veri ağırlıklı.** Gerçek oturum sayısı küçüktür; sentetik üretici bizim varsayımlarımızı
  taşır (ör. "bocalayan oyuncu daha uzun düşünür"). Gerçek davranış farklıysa model yanılır.
  Gerçek verideki AUC ayrıca raporlanır ve yeni sürüm kararı ona göre verilir.
- **Geri besleme döngüsü:** Model müdahale ettiğinde oyuncu daha az kötü sona gider; bu oturumlar
  etiket olarak kullanılırsa model kendi etkisini öğrenir. Bu yüzden eğitim verisi yalnız
  **Veri Toplama Modu**'ndan (model gölgede, oyunu etkilemiyor) toplanır.
- Tarayıcı ve cihaz hızı karar süresini etkileyebilir; mobilde dokunma daha yavaş olabilir.
- Model dosyası istemciye iner (public). Kişisel veriyle eğitilmediği için kabul edilebilir.

## Kullanım
```js
// onnxruntime-web
const s = await ort.InferenceSession.create("https://huggingface.co/<repo>/resolve/<commit>/model.onnx");
const x = new ort.Tensor("float32", Float32Array.from([2, 2, 45, 12, 3, 0, 0, 1]), [1, 8]);
const p = (await s.run({{ input: x }})).probabilities.data[1]; // ≈ 0.88
```
"""


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--etiket-karistir", action="store_true",
                    help="kapı demosu: etiketleri karıştır (model hiçbir şey öğrenemez → kapı durdurmalı)")
    args = ap.parse_args()

    veri = pd.read_csv(VERI, dtype={"oturum_id": str})
    X = veri[AD].to_numpy(np.float64)
    y = veri[HEDEF].to_numpy(int)
    gruplar = veri["oturum_id"].to_numpy()
    if args.etiket_karistir:
        # Oturum etiketlerini oturumlar arasında karıştır (oturum içi tutarlılık korunur)
        rng = np.random.default_rng(SEED)
        etiket = veri.groupby("oturum_id")[HEDEF].first()
        karisik = dict(zip(etiket.index, rng.permutation(etiket.to_numpy())))
        y = veri["oturum_id"].map(karisik).to_numpy(int)

    # Oturum bazlı bölme: aynı oturumun kararları hem eğitimde hem testte olamaz.
    egitim_i, test_i = next(GroupShuffleSplit(n_splits=1, test_size=0.3, random_state=SEED).split(X, y, gruplar))
    model = Pipeline([
        ("olcek", StandardScaler()),
        ("lr", LogisticRegression(class_weight="balanced", max_iter=1000, random_state=SEED)),
    ])
    model.fit(X[egitim_i], y[egitim_i])

    test = veri.iloc[test_i]
    metrikler = metrikleri_hesapla(model, X[test_i], y[test_i],
                                   (test["sahne_no"] <= 2).to_numpy(), (test["kaynak"] == "gercek").to_numpy())

    # Aday her zaman _out/aday'a yazılır; model/ yalnız kapı geçilirse güncellenir.
    if ADAY.exists():
        shutil.rmtree(ADAY)
    ADAY.mkdir(parents=True)
    onnx_fark = onnx_aktar(model, X[test_i], ADAY / "model.onnx")
    metrikler["onnx_sklearn_maks_fark"] = float(f"{onnx_fark:.2e}")

    kaynak_ozeti = {
        k: {"oturum": int(g["oturum_id"].nunique()), "satir": int(len(g))}
        for k, g in veri.groupby("kaynak")
    }
    ornek = veri.iloc[test_i[0]]
    lr = model.named_steps["lr"]
    config = {
        "title": "SE Primer v2 — kötü sona gidiş riski",
        "description": "Seçimli hastane krizi oyununda oyuncunun davranışından (tereddüt, seçim değiştirme, "
                       "ipucu, riskli seçimler) oturumun KÖTÜ sonla bitme olasılığını tahmin eder. "
                       "Yalnız bu oyun içindir; kişiyi değerlendirmek için KULLANILMAZ.",
        "version": SURUM,
        "target": HEDEF,
        "classes": [str(c) for c in model.classes_],
        "class_labels": {"0": "kötü son değil", "1": "kötü son"},
        "decision_threshold": KARAR_ESIGI,
        "onnx": {"input": "input", "input_dtype": "float32", "input_shape": [None, len(AD)],
                 "outputs": {"label": "[n] int64", "probabilities": "[n, 2] float32 (sıra = classes)"}},
        "features": [
            {"name": ad, "label": aciklama, "unit": birim, "example": float(ornek[ad]),
             "min": float(veri[ad].min()), "max": float(veri[ad].max())}
            for ad, aciklama, birim in OZELLIKLER
        ],
        "input_schema": {
            "$schema": "https://json-schema.org/draft/2020-12/schema",
            "title": "PrimerKararGirdisi",
            "type": "object",
            "required": AD,
            "additionalProperties": False,
            "properties": {
                "sahne_no": {"type": "integer", "minimum": 1, "maximum": 5},
                "seviye": {"type": "integer", "enum": [0, 1, 2]},
                "karar_suresi_sn": {"type": "number", "minimum": 0, "maximum": 120},
                "ilk_tiklama_sn": {"type": "number", "minimum": 0, "maximum": 120},
                "secim_degistirme": {"type": "integer", "minimum": 0},
                "ipucu_goruldu": {"type": "integer", "enum": [0, 1]},
                "onceki_riskli": {"type": "integer", "minimum": 0, "maximum": 4},
                "bu_secim_riskli": {"type": "integer", "enum": [0, 1]},
            },
        },
        "metrics": metrikler,
        "acceptance": {**KABUL, "onnx_tolerance": ONNX_TOLERANS, "split": "GroupShuffleSplit(oturum, test=0.3)"},
        "coefficients": {ad: round(float(c), 4) for ad, c in zip(AD, lr.coef_[0])},
        "intercept": round(float(lr.intercept_[0]), 4),
        "data": {"file": "data/oturumlar.csv", "sha256": hashlib.sha256(VERI.read_bytes()).hexdigest(),
                 "by_source": kaynak_ozeti, "train_sessions": int(len(set(gruplar[egitim_i]))),
                 "test_sessions": int(len(set(gruplar[test_i])))},
        "seed": SEED,
        "sklearn_version": sklearn.__version__,
        "python_version": f"{sys.version_info.major}.{sys.version_info.minor}",
    }
    (ADAY / "config.json").write_text(json.dumps(config, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    (ADAY / "README.md").write_text(model_karti(config), encoding="utf-8")

    print(f"• veri: {kaynak_ozeti} · eğitim/test oturum: {config['data']['train_sessions']}/{config['data']['test_sessions']}")
    print(f"• test metrikleri: {json.dumps(metrikler, ensure_ascii=False)}")

    # ------------------------------------------------------------ EVAL KAPISI
    hatalar = [f"{k} = {metrikler[k]} < {esik}" for k, esik in KABUL.items() if metrikler[k] < esik]
    if onnx_fark > ONNX_TOLERANS:
        hatalar.append(f"ONNX↔sklearn farkı {onnx_fark:.2e} > {ONNX_TOLERANS}")
    if hatalar:
        print("✗ EVAL KAPISI: model kabul eşiğini geçemedi → YAYINLANMADI (model/ değişmedi)")
        for h in hatalar:
            print(f"   - {h}")
        print(f"  aday incelemek için: {ADAY.relative_to(BURASI)}/")
        sys.exit(1)

    MODEL_DIR.mkdir(exist_ok=True)
    for f in ("model.onnx", "config.json", "README.md"):
        shutil.copy2(ADAY / f, MODEL_DIR / f)
    sha = hashlib.sha256((MODEL_DIR / "model.onnx").read_bytes()).hexdigest()
    print(f"✓ EVAL KAPISI geçildi (AUC ≥ {KABUL['auc']}, recall ≥ {KABUL['recall_kotu']}, ONNX farkı {onnx_fark:.1e})")
    print(f"✓ model/ güncellendi · model.onnx sha256 {sha[:16]}…")


if __name__ == "__main__":
    main()
