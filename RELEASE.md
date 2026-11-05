# RELEASE.md — SE Primer model sürümleri

Hugging Face reposu: [`akifcodexclaude/se-primer-v2-risk`](https://huggingface.co/akifcodexclaude/se-primer-v2-risk) ·
Eğitim: `python train.py` (seed 13, scikit-learn 1.9.1, skl2onnx 1.20.0) ·
Kabul kapısı: AUC ≥ 0.75, recall(kötü) ≥ 0.70, ONNX↔sklearn ≤ 1e-4 (`spec.md` §3)

### Sürüm geçmişi

| Sürüm | HF commit (sabit) | Veri | Test AUC / recall | model.onnx sha256 | Durum |
|---|---|---|---|---|---|
| v2.0-rc1 | [`5fce833`](https://huggingface.co/akifcodexclaude/se-primer-v2-risk/tree/5fce83366bbbd2948d1272961dab960f9a68f622) | 300 sentetik oturum | 0.959 / 0.897 | `1bb445bf9998e548…` | Veri toplama sırasında gölgede çalıştı |
| v2.0 | `V20_COMMIT` | gerçek + sentetik | `V20_METRIK` | `V20_SHA` | Yayında |

Tüketicinin indirdiği URL (main değil, commit):
`https://huggingface.co/akifcodexclaude/se-primer-v2-risk/resolve/5fce83366bbbd2948d1272961dab960f9a68f622/model.onnx`

### Durum: ne yapıldı, ne yapılmadı (dürüst tablo)

| Bileşen | Durum | Kanıt |
|---|---|---|
| Eval kapısı (eşik eğitimden önce) | ✅ Yapıldı, durdurduğu sınandı | `python train.py --etiket-karistir` → AUC 0.49, `exit 1` |
| Tekrarlanabilir eğitim | ✅ İki koşuda aynı `model.onnx` sha256 | `train.py` çıktısı |
| HF'de commit'e sabit model | ✅ v2.0-rc1 `5fce833` | `yayinla.py` sha256 doğrulaması |
| Tarayıcıda çıkarım, modeli HF'den okuma | ✅ Çalışma zamanı repoda (`vendor/`), model HF'den, yoksa yerel kopya | Alt bilgi: `HF @5fce833` |
| Gölge / kanarya / kill switch | ✅ Kodda var (`site.json` → `dagitim`) | `model.cy.js` gölge testi, K9 |
| Oturum içi otomatik düşüş | ✅ Model indirilemezse ya da 15 sn'de gelmezse v1 kuralları; oyun modeli beklemez | K9 testi |
| Parite (Python ↔ tarayıcı) | ✅ 5/5 girdide fark ≤ 6e-8 | `parite.cy.js` |
| Gerçek veriyle eğitim | ⏳ Bekliyor (en az 15 oturum toplanıyor) | `data/gercek/` |
| İstemcide sha256 bütünlük kontrolü | ❌ Yapılmadı: `crypto.subtle` yerel ağ IP'sinde (https yok) çalışmıyor; bütünlük yayın anında `yayinla.py` ve `parite.py --url` ile kontrol ediliyor | — |
| Canlı (internete açık) yayın | ❌ GitHub Pages açılmadı; oyun yerel ağda oynatılıyor (`npm run oyna`) | README |
| Kendi sunucumuzda tüketici (bonus) | ❌ Yapılmadı | — |

## v2.0 — "Kötü sona gidiş riski" (ilk model sürümü)

### Ne değişti? (v1 → v2.0)

- **v1:** Uyum sabit kurallardı: "yeni başladım" → her kararda ipucu, "deneyimliyim" → 60 sn sayaç.
- **v2.0:** Her karardan sonra tarayıcıda çalışan lojistik regresyon modeli p(kötü son) hesaplar.
  `p ≥ 0.50` olursa oturumun geri kalanında: Mentor Deniz Sokratik soru sorar ve bir kez "son kararı
  gözden geçir" hakkı verir, 60 sn süre baskısı kalkar, sonuç ekranına "Derinlemesine: neden?" eklenir.
- v1 kuralları korunur (regresyon testleri: `cypress/e2e/regresyon.cy.js`, 32 yolun hepsi).
- Model uygulamaya `site.json` üzerinden bağlanır; uygulama kodu modelin adresini bilmez. Model
  sürümü değiştirmek = `site.json`'da bir satır değiştirmek.

### Neden `main` değil de commit?

`resolve/main/` her zaman en son yükleneni verir: biri HF reposuna yeni (belki kapıdan geçmemiş)
bir model yüklerse uygulama **habersizce** değişir ve parite testi anlamsızlaşır. Commit hash'i
değişmez bir adrestir: aynı URL her zaman aynı baytları döndürür (Sommerville Bl. 25,
konfigürasyon yönetimi: "sürüm tabanı / baseline"). `yayinla.py` yükledikten sonra dosyayı geri
indirip sha256 karşılaştırır; `python tests/parite.py --url <taban>` ile tekrar doğrulanabilir.

### Rollback (geri dönüş) planı — hızlıdan yavaşa

| Seviye | Ne zaman | Nasıl | Süre |
|---|---|---|---|
| 0. Otomatik düşüş (oturum içi) | Model indirilemedi, 15 sn'de gelmedi ya da tahmin hata verdi | Kod kendisi yapar (`app/model.js`): o oturum v1 kurallarıyla sürer, alt bilgide "model: kapalı (yüklenemedi)" | Anında |
| 1. Kill switch | Model yanlış müdahale ediyor, oyuncular şikâyetçi | `site.json` → `"dagitim": {"mod": "kapali"}` → commit + push. Uygulama v1 kurallarına döner (K9 testi bunu doğrular) | ~1 dk (yayın + sayfa yenileme) |
| 2. Önceki modele dön | v2.x sorunlu, v2.(x−1) iyiydi | `site.json` → `model` bloğunu `onceki_model` ile değiştir (`yayinla.py` her yayında önceki commit'i oraya yazar) | ~1 dk |
| 3. Kod geri alma | Uygulama kodu da bozuldu | `git revert <commit>` → push | ~2 dk |

v2.0 ilk model sürümü olduğu için "bir önceki sürüm" = model kapalı (v1 kuralları), yani Seviye 1.
HF'deki eski commit'ler silinmez; eski bir sürümün URL'si sonsuza kadar aynı dosyayı verir.

### Yeni sürümü güvenle devreye alma (bu senaryoda)

Uygulama `site.json` → `dagitim.mod` ile dört modda çalışır (kod: `app/model.js` → `etkinMod`):

**1) Shadow / Gölge (`"mod": "golge"`)** — Model her karardan sonra çalışır ve `p`'yi kayda yazar ama
oyunu **değiştirmez**. Veri Toplama Modu (`?veri=1`) zaten her zaman gölgededir: arkadaşlarımız
oynarken model sessizce tahmin yaptı, gerçek son da kaydedildi. Böylece modeli canlıya açmadan
gerçek veride ölçtük (`model_p` sütunu ↔ `kotu_son`). Yeni bir sürümde (v2.1) gölge karşılaştırması:
aynı gerçek oturumlarda v2.0 ve v2.1'in `p`'leri yan yana; geçme koşulu → gerçek oturumlarda
AUC v2.1 ≥ AUC v2.0 ve müdahale oranı (p ≥ 0.5 olan oturum yüzdesi) en fazla 10 puan artmış.

**2) Canary / Kanarya (`"mod": "kanarya", "oran": 0.05`)** — Oturum kimliğinin özetinden (FNV-1a)
[0,1) arası kararlı bir sayı çıkar; < 0.05 olan oturumlarda (%5) model açık, diğerlerinde gölge.
Aynı oturum yenilense de aynı kovada kalır. İzlenecekler: oturumu yarıda bırakma oranı, kötü son
oranı, "gözden geçir" kullanım oranı, tarayıcı hata sayısı. Durdurma koşulu: kanarya grubunda
yarıda bırakma oranı kontrol grubundan belirgin şekilde yüksekse → Seviye 1 rollback.

**3) Progressive rollout / Aşamalı geçiş** — `oran`: 0.05 → 0.25 → 0.50 → 1.00 (sonra `"mod": "acik"`).
Her adım en az 20 tamamlanmış oturum gördükten ve durdurma koşulu tetiklenmedikten sonra.
Her adım tek satırlık bir commit olduğundan git geçmişi aynı zamanda dağıtım günlüğüdür.

> **Dürüst sınır:** Uygulama bilerek hiçbir sunucuya veri göndermiyor (KVKK, `spec.md` §5). Bu yüzden
> kanarya metrikleri otomatik toplanmıyor; gönüllü oyunculardan CSV ile geliyor. Gerçek bir üründe
> kanarya için anonim, toplu (aggregate) bir telemetri uç noktası gerekir; bu da 2. sorudaki
> "veri cihazdan çıkar mı?" dengesini değiştirir.
>
> **Ölçek uyarısı:** Ders ölçeğinde (15–30 oturum) %5'lik kanarya 1–2 oturum eder; istatistiksel olarak
> hiçbir şey söylemez. %5'te "en az 20 oturum" koşulu için toplam ~400 oturum gerekir. Bu ölçekte
> kanarya ve aşamalı geçişi gerçek bir risk azaltımı olarak değil, **sürecin ve mekanizmanın gösterimi**
> olarak raporluyoruz; asıl güvenceyi gölge karşılaştırması ve kill switch veriyor.
> (Bu uyarı fikri: aynı ödevi yapan arkadaşımızın RELEASE.md'si, `ebubekirkarakurt/se-primer-v2`.)

### Mimari dağıtım kararı ve ödünleşim matrisi

Seçenekler: **(T)** tarayıcı, `onnxruntime-web` (GitHub Pages) · **(M)** cihaz içi mobil,
React Native/Expo + `onnxruntime-react-native`, gömülü model · **(S)** kendi sunucumuz
(Render.com, FastAPI/Rails + `onnxruntime`).

| Soru | (T) Tarayıcı — **seçildi** | (M) Mobil gömülü | (S) Sunucu |
|---|---|---|---|
| **1. İnternet zorunlu mu, gecikme?** | İlk açılışta model (~1 KB, HF) + ORT wasm (~11 MB, bizim sunucudan `vendor/`) iner; sonra her tahmin yerel, < 5 ms. Oyun indirmeyi beklemez (model gelene kadar v1 kuralları). Yerel ağda internet olmadan da çalışır (HF yerine `model/` kopyası) | İnternetsiz çalışır; tahmin < 5 ms. Model güncellemesi uygulama güncellemesi ister (ya da uzaktan indirme) | Her karar bir HTTP isteği: ağ gecikmesi + Render ücretsiz katmanda **soğuk başlangıç (~30–50 sn)**. Oyun sırasında takılma demek |
| **2. Veri cihazdan çıkar mı? (KVKK)** | **Hayır.** Tereddüt süreleri tarayıcıda kalır | **Hayır** | **Evet:** her kararın davranış verisi sunucuya gider; log, saklama süresi, aydınlatma metni gerekir |
| **3. Model gizli kalır mı?** | **Hayır.** `model.onnx` herkes tarafından indirilebilir (8 katsayı okunabilir) | Hayır; APK açılıp model çıkarılabilir | **Evet**, dosya sunucuda. Ama istek-yanıtla sorgulanarak model taklit edilebilir (model extraction / REA); 8 özellikli lineer model için birkaç yüz istek yeter → oran sınırlama gerekir |
| Maliyet | 0 ₺ (Pages + HF) | 0 ₺ (Expo), ama mağaza/APK dağıtımı zahmetli | Ücretsiz katman uyuyor; sürekli açık tutmak ücretli |
| Güncelleme hızı | `site.json` commit'i, ~1 dk | Yavaş (yeni APK) ya da uzaktan indirme | Sunucu yeniden başlatma |

**Karar: Tarayıcı (T).** Gerekçe: (1) oyun anlık tepki istiyor, sunucu soğuk başlangıcı oyunu bozar;
(2) davranış verisi kişisel veriye yakın (tereddüt, tıklama hızı) ve cihazdan çıkmaması en güçlü KVKK
argümanı; (3) modelin gizli olması gerekmiyor: kamuya açık, kişisel veri içermeyen, 8 katsayılı bir
oyun modeli. **Feragat ettiğimiz şey:** model gizliliği ve merkezi izleme (kanarya metrikleri).
Hassas veriyle eğitilmiş bir model olsaydı karar (S) olurdu.

### Doğrulama kanıtları (bu sürüm için)

| Kontrol | Komut | Sonuç |
|---|---|---|
| Eval kapısı | `python train.py` | `CONFIG_METRICS` |
| Kapı gerçekten durduruyor mu? | `python train.py --etiket-karistir` | AUC 0.49 → `exit 1`, `model/` değişmedi |
| Tekrarlanabilirlik | `python train.py` iki kez | Aynı model.onnx sha256 |
| HF = yerel | `python tests/parite.py --url <taban>` | sha256 aynı |
| Parite (Oracle ↔ tarayıcı) | `npm test` → `parite.cy.js` | 5/5 fark < 1e-4 |
| Regresyon | `npm test` → `regresyon.cy.js` | 32 yol + K1–K5 |

### Kaynaklar
- Sommerville, I. *Software Engineering* (10. baskı), Bl. 8 (V&V, regresyon), Bl. 17 (dağıtık sistemler), Bl. 18 (servis odaklı mimari), Bl. 25 (konfigürasyon yönetimi, sürüm tabanı).
- Amershi vd. (2019), *Software Engineering for Machine Learning: A Case Study* — ML yaşam döngüsünün izleme → veri toplama döngüsü; gölge mod tam bu döngünün parçası.
- Shankar vd. (2022), *Operationalizing Machine Learning: An Interview Study* — 3V: Velocity (site.json ile 1 dk'da dağıtım), Validation (eval kapısı + parite), Versioning (commit'e sabit URL).
- Breck vd. (2017), *The ML Test Score* — "model spec'i kodda test edilir", "eğitim tekrarlanabilir", "yeni model canary ile açılır", "eski modele dönülebilir".
- Mitchell vd. (2019), *Model Cards for Model Reporting* — `model/README.md`.
- Hugging Face Hub belgeleri: `resolve/<revision>` URL'leri ve `revision` parametresi.
