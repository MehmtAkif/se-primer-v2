"""Test Kahini (Oracle): aynı model.onnx'i Python onnxruntime ile çalıştırır.

    python tests/parite.py            → tests/parite.json'u (yeniden) üretir
    python tests/parite.py --kontrol  → mevcut parite.json'daki olasılıklarla karşılaştırır (regresyon)
    python tests/parite.py --url https://huggingface.co/<kullanici>/<repo>/resolve/<commit>/
                                      → HF'deki sabit sürümü indirip yerel kopyayla aynı mı bakar (sha256 + p)

Uygulama (onnxruntime-web) aynı 5 girdiye cypress/e2e/parite.cy.js içinde cevap verir;
iki sistemin farkı TOLERANS'ı (1e-4) geçmemelidir (diferansiyel test).
"""
import argparse
import hashlib
import json
import sys
import urllib.request
from pathlib import Path

import numpy as np
import onnxruntime as ort

KOK = Path(__file__).resolve().parent.parent
MODEL = KOK / "model" / "model.onnx"
CONFIG = KOK / "model" / "config.json"
CIKTI = Path(__file__).resolve().parent / "parite.json"
TOLERANS = 1e-4

# Referans girdiler: düşük / sınıra yakın / yüksek olasılık bölgelerini kapsayacak şekilde seçildi.
REFERANS = [
    ("deneyimli_hizli_guvenli_s1", dict(sahne_no=1, seviye=2, karar_suresi_sn=5, ilk_tiklama_sn=2,
                                         secim_degistirme=0, ipucu_goruldu=0, onceki_riskli=0, bu_secim_riskli=0)),
    ("tereddutlu_riskli_s2", dict(sahne_no=2, seviye=2, karar_suresi_sn=45, ilk_tiklama_sn=12,
                                  secim_degistirme=3, ipucu_goruldu=0, onceki_riskli=0, bu_secim_riskli=1)),
    ("hizli_riskli_s2", dict(sahne_no=2, seviye=2, karar_suresi_sn=6, ilk_tiklama_sn=3,
                             secim_degistirme=0, ipucu_goruldu=0, onceki_riskli=0, bu_secim_riskli=1)),
    ("yeni_ipuculu_s3", dict(sahne_no=3, seviye=0, karar_suresi_sn=20, ilk_tiklama_sn=8,
                             secim_degistirme=1, ipucu_goruldu=1, onceki_riskli=1, bu_secim_riskli=0)),
    ("orta_cok_riskli_s5", dict(sahne_no=5, seviye=1, karar_suresi_sn=30, ilk_tiklama_sn=10,
                                secim_degistirme=2, ipucu_goruldu=0, onceki_riskli=2, bu_secim_riskli=1)),
]


def olasiliklar(model_bytes, config):
    oturum = ort.InferenceSession(model_bytes, providers=["CPUExecutionProvider"])
    adlar = [f["name"] for f in config["features"]]
    X = np.array([[girdi[a] for a in adlar] for _, girdi in REFERANS], dtype=np.float32)
    p = oturum.run(["probabilities"], {"input": X})[0]
    return p[:, config["classes"].index("1")].astype(float)


def indir(url):
    with urllib.request.urlopen(url, timeout=30) as r:
        return r.read()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--kontrol", action="store_true")
    ap.add_argument("--url", help="HF resolve tabanı (sonu / ile biter)")
    args = ap.parse_args()

    yerel = MODEL.read_bytes()
    config = json.loads(CONFIG.read_text(encoding="utf-8"))
    p_yerel = olasiliklar(yerel, config)
    sha = hashlib.sha256(yerel).hexdigest()

    if args.url:
        uzak = indir(args.url + "model.onnx")
        sha_uzak = hashlib.sha256(uzak).hexdigest()
        fark = float(np.abs(olasiliklar(uzak, config) - p_yerel).max())
        print(f"• HF sha256 {sha_uzak[:16]}… · yerel {sha[:16]}… · {'AYNI' if sha_uzak == sha else 'FARKLI'}")
        print(f"• HF ↔ yerel maks fark {fark:.2e}")
        if sha_uzak != sha or fark >= TOLERANS:
            sys.exit("✗ HF'deki model yerel artefaktla aynı değil")
        print("✓ HF'deki sabit sürüm yerel artefaktla birebir aynı")
        return

    if args.kontrol:
        beklenen = json.loads(CIKTI.read_text(encoding="utf-8"))
        hata = 0
        for kayit, p in zip(beklenen["girdiler"], p_yerel):
            fark = abs(p - kayit["p"])
            durum = "✓" if fark < TOLERANS else "✗"
            hata += fark >= TOLERANS
            print(f"{durum} {kayit['ad']:<28} beklenen {kayit['p']:.6f} · şimdi {p:.6f} · fark {fark:.1e}")
        sys.exit(1 if hata else 0)

    veri = {
        "aciklama": "Python Oracle (onnxruntime) referans olasılıkları: p = P(kötü son). "
                    "Üretmek için: python tests/parite.py",
        "model_surum": config.get("version"),
        "model_sha256": sha,
        "onnxruntime_python": ort.__version__,
        "tolerans": TOLERANS,
        "karar_esigi": config.get("decision_threshold", 0.5),
        "girdiler": [{"ad": ad, "girdi": girdi, "p": round(float(p), 8)}
                     for (ad, girdi), p in zip(REFERANS, p_yerel)],
    }
    CIKTI.write_text(json.dumps(veri, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    for k in veri["girdiler"]:
        print(f"  {k['ad']:<28} p = {k['p']:.6f}")
    print(f"✓ {CIKTI.relative_to(KOK)} yazıldı (model sha256 {sha[:16]}…)")


if __name__ == "__main__":
    main()
