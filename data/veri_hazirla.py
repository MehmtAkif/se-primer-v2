"""data/oturumlar.csv'yi üretir: sentetik oturumlar + data/gercek/*.csv (oyundan indirilen gerçek oturumlar).

Çalıştırma:  python data/veri_hazirla.py

Sentetik üretici kuralı (tohum = 13, 300 oturum, her oturum 5 karar):
  - Oyuncu: seviye ~ Uniform{0,1,2}; gizli "odak" puanı d ~ Normal(0, 1). d düşük = bocalayan oyuncu.
  - Sahne k'da riskli seçim olasılığı:
        P(riskli) = sigmoid(-0.9 - 0.9·d - 0.3·(seviye-1) + 0.35·onceki_riskli)
    (onceki_riskli terimi "kestirme kestirmeyi çağırır" etkisini modeller.)
  - karar_suresi_sn ~ LogNormal(ln 12 - 0.35·d + 0.25·[riskli], 0.45), en fazla 120 sn.
    Deneyimli (seviye=2) oyuncuda 60 sn'yi aşarsa: sure_doldu=1, karar_suresi=60, seçim riskli olur (oyundaki K3 kuralı).
  - ilk_tiklama_sn = karar_suresi · Uniform(0.25, 0.9)
  - secim_degistirme ~ Poisson(exp(-0.7 - 0.6·d + 0.3·[riskli]))
  - ipucu_goruldu = 1 (seviye=0, oyun otomatik gösterir) yoksa Bernoulli(sigmoid(-1.2 - 0.6·d))
  - Etiket: oturumdaki riskli sayısı ≥ 3 → kotu_son = 1 (oyundaki sonuBelirle ile aynı kural).
Kural kasıtlı olarak "gürültülü": aynı d'ye sahip iki oyuncu farklı sona gidebilir.
"""
from pathlib import Path

import numpy as np
import pandas as pd

BURASI = Path(__file__).resolve().parent
SEED = 13
N_OTURUM = 300

SUTUNLAR = [
    "oturum_id", "kaynak", "tarih", "sahne_no", "seviye", "rol", "hedef",
    "karar_suresi_sn", "ilk_tiklama_sn", "secim_degistirme", "ipucu_goruldu",
    "onceki_riskli", "bu_secim_riskli", "secim", "sure_doldu", "geri_alindi",
    "model_p", "model_surum", "mod", "son", "kotu_son",
]
# Oyundaki seçenek harfleri: hangi harf riskli? (app/hikaye.js ile aynı)
RISKLI_HARF = {1: "B", 2: "A", 3: "B", 4: "A", 5: "B"}


def sigmoid(z):
    return 1 / (1 + np.exp(-z))


def sentetik_uret(n=N_OTURUM, seed=SEED):
    rng = np.random.default_rng(seed)
    satirlar = []
    for i in range(n):
        oturum = f"sentetik-{i:04d}"
        seviye = int(rng.integers(0, 3))
        rol = str(rng.choice(["backend", "devops", "qa"]))
        hedef = str(rng.choice(["is", "staj", "merak"]))
        d = rng.normal()
        onceki = 0
        oturum_satirlari = []
        for k in range(1, 6):
            riskli = int(rng.random() < sigmoid(-0.9 - 0.9 * d - 0.3 * (seviye - 1) + 0.35 * onceki))
            sure = float(min(120, rng.lognormal(np.log(12) - 0.35 * d + 0.25 * riskli, 0.45)))
            sure_doldu = 0
            if seviye == 2 and sure > 60:
                sure, sure_doldu, riskli = 60.0, 1, 1
            ilk = sure * rng.uniform(0.25, 0.9)
            degisim = int(rng.poisson(np.exp(-0.7 - 0.6 * d + 0.3 * riskli)))
            ipucu = 1 if seviye == 0 else int(rng.random() < sigmoid(-1.2 - 0.6 * d))
            harf = RISKLI_HARF[k] if riskli else ("A" if RISKLI_HARF[k] == "B" else "B")
            oturum_satirlari.append({
                "oturum_id": oturum, "kaynak": "sentetik", "tarih": "", "sahne_no": k,
                "seviye": seviye, "rol": rol, "hedef": hedef,
                "karar_suresi_sn": round(sure, 1), "ilk_tiklama_sn": round(ilk, 1),
                "secim_degistirme": degisim, "ipucu_goruldu": ipucu,
                "onceki_riskli": onceki, "bu_secim_riskli": riskli, "secim": harf,
                "sure_doldu": sure_doldu, "geri_alindi": 0,
                "model_p": "", "model_surum": "", "mod": "sentetik",
            })
            onceki += riskli
        son = "kotu" if onceki >= 3 else ("orta" if onceki == 2 else "iyi")
        for r in oturum_satirlari:
            r["son"], r["kotu_son"] = son, int(son == "kotu")
        satirlar.extend(oturum_satirlari)
    return pd.DataFrame(satirlar, columns=SUTUNLAR)


def gercekleri_oku():
    dosyalar = sorted((BURASI / "gercek").glob("*.csv"))
    if not dosyalar:
        return pd.DataFrame(columns=SUTUNLAR)
    df = pd.concat([pd.read_csv(f, dtype={"oturum_id": str}) for f in dosyalar], ignore_index=True)
    # Aynı CSV birden çok kez indirilmiş olabilir (oyun cihazdaki TÜM kayıtları indirir) → tekilleştir.
    df = df.drop_duplicates(subset=["oturum_id", "sahne_no", "geri_alindi"], keep="first")
    # Geri alınan kararlar oturumun son hâlinde yok; eğitimde de kullanılmaz.
    df = df[df["geri_alindi"].fillna(0).astype(int) == 0]
    # Yarım kalan oturum (5 karar yok) etiketsizdir → çıkar.
    tam = df.groupby("oturum_id")["sahne_no"].transform("nunique") == 5
    df = df[tam & df["kotu_son"].notna()]
    df["kaynak"] = "gercek"
    return df[SUTUNLAR]


def main():
    sentetik = sentetik_uret()
    gercek = gercekleri_oku()
    hepsi = pd.concat([gercek, sentetik], ignore_index=True)
    hedef = BURASI / "oturumlar.csv"
    hepsi.to_csv(hedef, index=False, lineterminator="\n")
    ozet = hepsi.groupby("kaynak")["oturum_id"].nunique().to_dict()
    print(f"✓ {hedef.name}: {len(hepsi)} satır · oturum sayısı {ozet} · "
          f"kötü son oranı (oturum) {hepsi.groupby('oturum_id')['kotu_son'].first().mean():.2f}")
    if ozet.get("gercek", 0) < 15:
        print(f"! Uyarı: gerçek oturum sayısı {ozet.get('gercek', 0)} < 15 (ödev en az 15 ister). "
              "Oyundan indirdiğin CSV'leri data/gercek/ klasörüne koy.")


if __name__ == "__main__":
    main()
