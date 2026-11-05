# spec.md — SE Primer v2: "Kötü Sona Gidiş Riski" modeli

> Sürüm: v2.0 · Yazım tarihi: 5 Kasım 2026 · **Bu dosyadaki eşikler eğitimden ÖNCE yazıldı.**
> Eşiği geçmeyen model yayınlanmaz (`train.py` hata kodu 1 ile durur, `model/` klasörüne dokunmaz).

## 1. Problem

SE Primer, oyuncuyu bir hastane randevu sisteminin çöktüğü sabaha koyan seçimli bir hikâye.
Oyuncu 5 mühendislik kararı verir; her kararın "ne oldu / neden oldu" açıklaması gelir.

v1'de uyum **sabit kurallara** dayanıyordu: girişteki 3 soruya (seviye, rol, hedef) göre
"yeni başladım" diyene her kararda ipucu, "deneyimliyim" diyene 60 sn süre baskısı.
Kural, oyuncunun *o an* ne yaptığına bakmıyordu: deneyimli ama bugün bocalayan bir oyuncu
süre baskısıyla kötü sona sürükleniyor, yeni ama hızlı ve doğru giden bir oyuncu gereksiz
ipucuyla yavaşlatılıyordu.

v2'de uyumu oyuncunun **davranışından** öğrenen küçük bir model veriyor:

> **Soru:** "Bu oyuncu, şu ana kadarki davranışına bakılırsa kötü sona gidiyor mu?"

Gerçek hayattaki karşılığı: bir olay (incident) sırasında nöbetçi mühendisin tereddüt edip
kararını defalarca değiştirmesi, ipucu araması ve riskli kestirmeler seçmesi, kıdemli bir
mentorun "dur, bir nefes al" demesi gereken andır. Modelin işi o anı yakalamak.

## 2. Model gereksinimi

| Alan | Değer |
|---|---|
| Görev | İkili sınıflandırma: `kotu_son` (1 = oturum KÖTÜ sonla bitti) |
| Birim | Bir satır = bir karar. Tahmin her karardan **sonra** yapılır, etkisi **sonraki** sahnede görülür |
| Model | Küçük ve açıklanabilir: `StandardScaler → LogisticRegression` (sklearn) → ONNX |
| Girdi (sıra sabit, `config.json` → `features`) | `sahne_no`, `seviye`, `karar_suresi_sn`, `ilk_tiklama_sn`, `secim_degistirme`, `ipucu_goruldu`, `onceki_riskli`, `bu_secim_riskli` |
| Çıktı | `probabilities[:,1]` = p(kötü son) |
| Karar eşiği (oyun içi) | `p ≥ 0.50` → **müdahale** |
| Çalıştığı yer | Tarayıcı (`onnxruntime-web`), model Hugging Face'ten commit'e sabitlenmiş URL ile iner |
| Kişisel veri | Toplanmaz. Oturum kimliği rastgele (`crypto.randomUUID`). Ad, e-posta, cihaz, konum yok |

### Model çıktısı oyunu nasıl değiştirir? (p ≥ 0.50 ise, oturumun geri kalanında)

1. **Mentor Deniz araya girer:** sonraki sahnede cevabı söylemeyen, Sokratik bir soru sorar ve
   "Son kararımı gözden geçir" düğmesi sunar (son kararı bir kez geri alma hakkı).
2. **Süre baskısı kalkar:** "deneyimliyim" diyen oyuncunun 60 sn sayacı kapanır.
3. **Anlatım derinleşir:** her sonuç ekranına "Derinlemesine: neden?" paragrafı eklenir.

p < 0.50 ise oyun v1 kurallarıyla aynı akar.

### Güvenli devreye alma modları (`site.json` → `dagitim.mod`)

| Mod | Davranış |
|---|---|
| `kapali` | Model hiç yüklenmez; v1 kuralları (geri alma / kill switch) |
| `golge` | Model çalışır, `p` kaydedilir ama oyunu **değiştirmez** (Shadow) |
| `kanarya` | Oturumların `oran` kadarında (ör. 0.05) model açık, diğerlerinde gölge (Canary) |
| `acik` | Tüm oturumlarda model açık |

**Veri Toplama Modu** (`?veri=1`) her zaman `golge` gibi davranır: model oyunu etkilemez, böylece
toplanan etiketler modelin kendi müdahalesiyle kirlenmez (geri besleme döngüsü önlenir).

## 3. Eval metriği ve kabul eşiği (altın standart)

Bölme: **oturum bazlı** (`GroupShuffleSplit`, test %30, `random_state=13`). Aynı oturumun
kararları hem eğitimde hem testte olamaz; aksi halde model oturumu ezberler ve metrik şişer.

| # | Metrik (test kümesi) | Kabul eşiği | Neden |
|---|---|---|---|
| E1 | ROC-AUC | **≥ 0.75** | Sıralama kalitesi; eşikten bağımsız |
| E2 | Kötü son için Recall @ p≥0.50 | **≥ 0.70** | Kötü sona gidenin çoğunu yakalamak, yanlış alarmdan önemli (mentorun maliyeti düşük, kaçırılan oyuncunun maliyeti yüksek) |
| E3 | ONNX ↔ sklearn maks. olasılık farkı | **≤ 1e-4** | Artefakt eğitilen modelle aynı olmalı |

Ek olarak (kapı değil, raporlanır): erken sahneler (1–2) için AUC, yalnız gerçek veride AUC,
Brier skoru. Bunlar model kartında yazılır.

E1, E2 veya E3 sağlanmazsa `train.py` `exit 1` ile durur ve `model/` güncellenmez.

## 4. Kabul örnekleri

### v1 (korunuyor — regresyon testleri bunları doğrular)

- **K1** 3 giriş sorusu (seviye, rol, hedef) cevaplanmadan "Başla" düğmesi pasiftir.
- **K2** "Yeni başladım" diyen oyuncu her kararda tutor ipucu kutusunu görür.
- **K3** "Deneyimliyim" diyen oyuncu her kararda 60 sn sayaç görür; süre dolarsa riskli seçenek
  uygulanır ve sonuç ekranında "Süre doldu" yazar.
- **K4** Tüm güvenli seçimler → İYİ son; en az 3 riskli seçim → KÖTÜ son; tam 2 riskli → ORTA son.
- **K5** Her karardan sonra "Ne oldu?" ve "Neden?" gösterilir. Tutor cevabı söylemez; ipucu her
  zaman soru biçimindedir.

### v2 (yeni)

- **K6 — Müdahale (davranış, yalnız seçim değil):** Deneyimli oyuncu Sahne 1'de hızlı ve güvenli
  seçer (Sahne 2'de mentor yok, sayaç var). Sahne 2'de 45 sn tereddüt edip seçimini 3 kez değiştirir ve
  riskli seçeneği onaylarsa model p ≥ 0.50 verir: Sahne 3'te Mentor Deniz kutusu (`data-cy="mentor"`)
  görünür ve 60 sn sayacı (`data-cy="sayac"`) **görünmez**. Aynı riskli seçimi ~6 sn'de, seçim
  değiştirmeden yapan oyuncuda p < 0.50 kalır ve Sahne 3'te mentor görünmez.
- **K7 — Müdahale yok:** Yeni başlayan oyuncu her kararı ~5 sn içinde, seçim değiştirmeden ve güvenli
  seçenekle verirse p < 0.50 kalır; mentor kutusu hiçbir sahnede görünmez, akış v1 ile aynıdır.
- **K8 — Parite:** `tests/parite.json`'daki 5 referans girdi için uygulamanın gösterdiği olasılık
  (`data-cy="p"`) ile Python Oracle'ın (`tests/parite.py`, aynı `model.onnx`) olasılığı arasındaki
  mutlak fark **< 1e-4**.
- **K9 — Zarif bozulma (ek):** Model indirilemezse oyun çökmez, v1 kurallarıyla devam eder ve
  alt bilgide "model: kapalı (yüklenemedi)" yazar.

## 5. Kapsam dışı

- LLM ince ayarı; tutor ve mentor soruları kural tabanlı soru bankasından gelir.
- Ücretli barındırma (HF PRO Space, ücretli GPU).
- Gerçek kişisel veri veya hasta verisi; senaryo kurgusal.
- Kullanıcı hesabı, giriş, sunucuya veri gönderimi (veriler cihazda kalır, oyuncu kendi isteğiyle CSV indirir).
- İkinci bölüm / yeni senaryo.

## 6. Değişiklik günlüğü

- 5 Kasım 2026 — İlk yazım (eşikler E1–E3, K1–K9).
- 5 Kasım 2026, ilk eğitimden sonra — K6 senaryosu netleştirildi: ilk hâlinde Sahne 1'de de riskli
  seçim vardı; bu durumda müdahale zaten Sahne 2'de başlıyor ve testin "davranış mı, seçim mi?"
  sorusunu ayırt etmesi zorlaşıyordu. **Eşikler (E1–E3) ve karar eşiği değişmedi.**

## 7. Akış (durum makinesi)

```
GİRİŞ (3 soru) ─► S1 Mimari ─► S2 Test ─► S3 KVKK ─► S4 İletişim ─► S5 Postmortem ─► SON
                    │  her sahnede: seç → (değiştir…) → onayla → SONUÇ (ne oldu / neden)
                    │  onaydan sonra: model p hesaplar → p ≥ 0.50 ise sonraki sahnelerde müdahale
                    └─ SON: riskli sayısı 0–1 → İYİ · 2 → ORTA · ≥3 → KÖTÜ
```
