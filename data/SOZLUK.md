# Veri sözlüğü — `data/oturumlar.csv`

**Bir satır = bir karar.** Her oturum 5 karardan oluşur (5 satır). Etiket (`kotu_son`) oturumun
sonunda belli olur ve o oturumun 5 satırına da yazılır.

| Sütun | Tür | Birim / değerler | Açıklama | Modele girer mi? |
|---|---|---|---|---|
| `oturum_id` | metin | UUID v4 (`crypto.randomUUID`) ya da `sentetik-0000` | Rastgele üretilir; kişiyle bağı yoktur. Eğitim/test bölmesi bununla gruplanır | Hayır (grup anahtarı) |
| `kaynak` | metin | `gercek` \| `sentetik` | Gerçek insan oynadı mı, üretici mi yazdı | Hayır |
| `tarih` | metin | `YYYY-AA-GG` (saat yok) | Oturumun günü; sentetikte boş | Hayır |
| `sahne_no` | tam sayı | 1–5 | 1 Mimari · 2 Test · 3 KVKK · 4 İletişim · 5 Postmortem | **Evet** |
| `seviye` | tam sayı | 0 yeni · 1 biraz deneyimli · 2 deneyimli | Girişteki 1. soru (beyan) | **Evet** |
| `rol` | metin | `backend` \| `devops` \| `qa` | Girişteki 2. soru; anlatıyı değiştirir | Hayır (az veri, aşırı uyum riski) |
| `hedef` | metin | `is` \| `staj` \| `merak` | Girişteki 3. soru; son ekranı değiştirir | Hayır |
| `karar_suresi_sn` | ondalık | saniye, 0.1 hassasiyet, en fazla 120 | Sahne açılışından "Kararı onayla"ya kadar geçen süre (**tereddüt**) | **Evet** |
| `ilk_tiklama_sn` | ondalık | saniye, 0.1 hassasiyet | Sahne açılışından ilk seçenek tıklamasına kadar (**tıklama hızı**). Hiç tıklanmadan süre dolarsa = karar süresi | **Evet** |
| `secim_degistirme` | tam sayı | adet, ≥ 0 | Onaydan önce seçimin kaç kez değiştirildiği (A→B→A = 2) | **Evet** |
| `ipucu_goruldu` | 0/1 | | Bu sahnede tutor ipucu göründü mü (yeni başlayanda otomatik 1, diğerlerinde "İpucu iste" ile) | **Evet** |
| `onceki_riskli` | tam sayı | 0–4 | Bu karardan önceki riskli seçim sayısı | **Evet** |
| `bu_secim_riskli` | 0/1 | | Onaylanan seçenek riskli mi (hangi seçeneğin riskli olduğu `app/hikaye.js`'te) | **Evet** |
| `secim` | metin | `A` \| `B` | Onaylanan seçenek harfi | Hayır |
| `sure_doldu` | 0/1 | | 60 sn sayaç doldu ve riskli seçenek otomatik uygulandı mı (yalnız deneyimli) | Hayır |
| `geri_alindi` | 0/1 | | Mentorun "gözden geçir" hakkıyla geri alınan karar. `veri_hazirla.py` bu satırları eğitimden çıkarır | Hayır |
| `model_p` | ondalık | 0–1, 6 basamak | Karar anında modelin verdiği p(kötü son). Veri modunda **gölge** çıktısıdır; sentetikte boş | Hayır (izleme) |
| `model_surum` | metin | ör. `v2.0` | p'yi üreten model sürümü | Hayır |
| `mod` | metin | `golge` \| `acik` \| `kapali` \| `sentetik` | O oturumda model oyunu etkiliyor muydu | Hayır |
| `son` | metin | `iyi` \| `orta` \| `kotu` | Oturumun sonu (riskli sayısı 0–1 / 2 / ≥3) | Hayır |
| `kotu_son` | 0/1 | | **Hedef (etiket).** `son == "kotu"` | **Hedef** |

## Toplanmayanlar (KVKK)

Ad, soyad, e-posta, telefon, IP adresi, cihaz kimliği, konum, tarayıcı parmak izi, saat
bilgisi **toplanmaz**. Oturum kimliği her oyunda yeniden ve rastgele üretilir; aynı kişinin
iki oturumu birbirine bağlanamaz. Veriler oyuncunun cihazında (`localStorage`) kalır, oyuncu
oturum sonunda kendi isteğiyle CSV indirir. Veri modunda oyuna başlamadan önce açık rıza
kutusu işaretlenir.

## Nasıl üretilir?

```
python data/veri_hazirla.py
```
- `data/gercek/*.csv` → oyunun Veri Toplama Modu'ndan (`?veri=1`) indirilen dosyalar (kaynak = `gercek`)
- sentetik oturumlar → `veri_hazirla.py` içindeki üretici (kural ve tohum dosyanın başında, README'de de özetli)
