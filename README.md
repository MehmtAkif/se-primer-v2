# SE Primer v2 — hikâyene küçük bir model ekle

Yazılım mühendisi adayları için seçimli bir hikâye: Şehir Hastanesi'nin randevu sistemi sabah 08:00'de
çöktü, nöbetçi sensin. 5 karar (mimari, test, KVKK, iletişim, postmortem), 3 son.
**v2'de** oyuncunun davranışından (tereddüt süresi, tıklama hızı, seçim değiştirme, ipucu, riskli
seçimler) **kötü sona gidiş riskini** tahmin eden küçük bir model tarayıcıda çalışır ve risk yüksekse
oyunu değiştirir: mentor araya girer, süre baskısı kalkar, anlatım derinleşir.

| | Link |
|---|---|
| Uygulama (yerel, `npm run oyna`) | http://127.0.0.1:8080 · aynı Wi-Fi'deki telefon: `http://<bilgisayar-IP>:8080` |
| Veri Toplama Modu | `…:8080/?veri=1` |
| Model laboratuvarı | `…:8080/?lab=1` |
| Canlı uygulama (GitHub Pages) | https://mehmtakif.github.io/se-primer-v2/ (veri toplama modu: [`?veri=1`](https://mehmtakif.github.io/se-primer-v2/?veri=1)) |
| Hugging Face modeli (commit'e sabit) | https://huggingface.co/akifcodexclaude/se-primer-v2-risk/tree/5fce83366bbbd2948d1272961dab960f9a68f622 |
| Demo video (YouTube, 62 sn: iki oyuncu yan yana, canlı site) | https://youtu.be/hIyeCNXjQik |
| Demo video (88 sn, Cypress kaydı) | [demo/demo.mp4](demo/demo.mp4) |

## Kurulum (3 komut)

```bash
pip install -r requirements.txt                          # Python 3.12
python train.py && python tests/parite.py --kontrol      # eğit + eval kapısı + Oracle regresyonu
npm install && npm test                                  # Cypress: regresyon + model + parite
```

Diğer komutlar: `python data/veri_hazirla.py` (veriyi yeniden üret) ·
`python train.py --etiket-karistir` (eval kapısının modeli durdurduğunu gör) ·
`python yayinla.py --repo <kullanici>/<repo>` (HF'ye yükle, site.json'u commit'e sabitle) ·
`npm run serve` (yerelde http://localhost:8080).

## Yerelde oynatma (aynı Wi-Fi'deki telefonlar dahil)

```bash
npm run oyna        # Windows PowerShell'de: npm.cmd run oyna
```
Terminal `Available on:` altında iki adres yazar. Bilgisayarda `http://127.0.0.1:8080`, aynı Wi-Fi'deki
telefonda `http://<bilgisayarın-IP'si>:8080/?veri=1` açılır (ör. `http://192.168.1.50:8080/?veri=1`).
- Model internetten (Hugging Face, sabit commit) iner; internet yoksa repodaki `model/` kopyası kullanılır.
- Telefon açamıyorsa: Windows güvenlik duvarı Node.js'e "Özel ağ" izni vermeli; okul/kampüs Wi-Fi'leri
  cihazların birbirini görmesini engelleyebilir (o durumda telefonun kendi hotspot'una bağlanın).
- Yerel IP üzerinden (https olmadan) tarayıcı `crypto.randomUUID`'yi kapatır; oyun bu durumda oturum
  kimliğini `crypto.getRandomValues` ile üretir (`app/oyun.js` → `rastgeleKimlik`).

## Neden bu model? (Vizyon)

v1'de uyum girişte verilen beyana bağlıydı ("deneyimliyim" → 60 sn baskı). Ama beyan anlık durumu
göstermez: deneyimli biri o gün bocalayabilir. TikTok/Netflix "ne söylediğine" değil "ne yaptığına"
bakar. Bir olay sırasında kıdemli bir mühendisin "dur, bir nefes al" dediği an da budur: tereddüt,
kararsızlık, ardı ardına kestirmeler. Model bu anı yakalamaya çalışıyor.

En önemli bulgu: **aynı sahnede aynı riskli seçimi** yapan iki oyuncu farklı muamele görüyor.
6 sn'de, kararsızlık olmadan seçen p = 0.20 (müdahale yok); 45 sn tereddüt edip 3 kez fikir
değiştiren p = 0.88 (mentor gelir). Demo videosu bu iki oyuncuyu gösteriyor.

## Uçtan uca akış

```
Veri Toplama Modu (?veri=1, model gölgede) ──► CSV ──► data/gercek/
                                                        │  python data/veri_hazirla.py (+ sentetik, seed 13)
                                                        ▼
                                              data/oturumlar.csv
                                                        │  python train.py  (oturum bazlı bölme, eval kapısı)
                                                        ▼
                                  model/{model.onnx, config.json, README.md}
                                                        │  python yayinla.py  → HF commit'i
                                                        ▼
       site.json → https://huggingface.co/<repo>/resolve/<commit>/model.onnx
                                                        │
              ┌─────────────────────────────────────────┴────────────────────┐
              ▼                                                              ▼
   Tarayıcı (onnxruntime-web, GitHub Pages)              Python Oracle (tests/parite.py, onnxruntime)
              └────────── cypress/e2e/parite.cy.js: |fark| < 1e-4 ───────────┘
```

## Repo haritası

| Yol | Ne |
|---|---|
| [`spec.md`](spec.md) | Problem, model gereksinimi, **eğitimden önce yazılan** kabul eşikleri, K1–K9 |
| [`data/oturumlar.csv`](data/oturumlar.csv) · [`data/SOZLUK.md`](data/SOZLUK.md) | Veri (her karar bir satır, `kaynak` sütunu) ve sözlük |
| [`data/veri_hazirla.py`](data/veri_hazirla.py) | Sentetik üretici (kural + tohum) + gerçek CSV birleştirme |
| [`train.py`](train.py) | Tek komut eğitim, metrikler, **eval kapısı**, ONNX aktarımı ve eşdeğerlik |
| [`model/`](model/) | `model.onnx`, sözleşme `config.json` (özellik sırası, sınıflar, JSON şeması, metrikler), model kartı |
| [`RELEASE.md`](RELEASE.md) | v2.0, commit sabitleme, rollback, gölge/kanarya/aşamalı geçiş, ödünleşim matrisi |
| [`yayinla.py`](yayinla.py) | HF'ye yükleme + `site.json`'u commit'e sabitleme + sha256 doğrulama |
| [`index.html`](index.html), [`app/`](app/) | Oyun (vanilla JS), `app/model.js` = çıkarım ve dağıtım modları |
| [`site.json`](site.json) | Hangi model, hangi commit, hangi dağıtım modu (kill switch burada) |
| [`tests/parite.py`](tests/parite.py) · [`tests/parite.json`](tests/parite.json) | Test kahini (Oracle) ve 5 referans girdi |
| [`cypress/e2e/`](cypress/e2e/) | `regresyon.cy.js` (v1, 32 yol), `model.cy.js` (K6, K7, K9, gölge, veri modu), `parite.cy.js` (K8) |
| [`cypress/demo/demo.cy.js`](cypress/demo/demo.cy.js) · [`demo/demo.mp4`](demo/demo.mp4) | Demo videosunu üreten senaryo (gerçek zamanlı, `npm run demo`) ve kaydı |
| [`vendor/onnxruntime-web/`](vendor/onnxruntime-web/) | Tarayıcı çalışma zamanının repodaki kopyası (internetsiz yerel ağ için) |
| [`SINAV_TASARIMI.md`](SINAV_TASARIMI.md) | Vize hazırlık düşünce egzersizi |

## Sentetik veri kuralı (özet)

`data/veri_hazirla.py`, tohum **13**, 300 oturum × 5 karar. Her oyuncunun gizli bir "odak" puanı
d ~ N(0,1) var. Riskli seçim olasılığı `sigmoid(-0.9 - 0.9·d - 0.3·(seviye-1) + 0.35·önceki_riskli)`;
karar süresi log-normal ve odak düşükse uzar; seçim değiştirme Poisson; deneyimli oyuncuda 60 sn
aşılırsa riskli seçim zorlanır. Etiket: ≥ 3 riskli seçim → kötü son. Ayrıntı dosyanın başında.

## Gerçek veri nasıl toplandı?

Oyunun `?veri=1` modunu arkadaşlarımıza oynattık. Bu modda model **gölgede** çalışır (tahmin yapar,
kaydeder ama oyunu değiştirmez); böylece etiketler modelin kendi müdahalesiyle kirlenmez. Oyuncu
başlamadan önce rıza kutusunu işaretler; ad, e-posta, cihaz, konum, saat toplanmaz; oturum kimliği
rastgele UUID'dir. Kayıtlar oyuncunun cihazında kalır, oturum sonunda CSV indirilir ve
`data/gercek/` klasörüne konur. Toplam gerçek oturum: GERCEK_OTURUM (kişi sayısı: KISI_SAYISI).

## Demo videosu

`npm run demo` (sunucu açıkken) videoyu Cypress ile kaydeder → `cypress/videos/demo.cy.js.mp4`
(kopyası: `demo/demo.mp4`). Senaryo **gerçek zamanlıdır** (saat taklidi yok), model tarayıcıda gerçekten
çalışır: iki "deneyimli" oyuncu Karar 2'de aynı riskli seçeneği onaylar. Biri 6 sn'de, fikir
değiştirmeden (p ≈ 0.20, müdahale yok); diğeri ~32 sn bocalayıp 3 kez fikir değiştirerek (p ≈ 0.70,
Mentor Deniz araya girer, sayaç kalkar). Altyazılar yalnız videoya eklenir, uygulamanın parçası değildir.

## Ürün kararları — bilerek yapmadığımız 3 özellik

| Özellik | Neden yapmadık |
|---|---|
| Sunucuya otomatik telemetri | Kanarya metriklerini otomatik toplardı ama tereddüt ve tıklama süreleri cihazdan çıkardı; KVKK açısından "veri cihazdan çıkmaz" ilkesini tercih ettik (bedeli: kanarya metrikleri gönüllü CSV ile). |
| LLM tabanlı tutor/mentor (Gemini vb.) | Sorular kural tabanlı soru bankasından gelir: deterministik, Cypress ile test edilebilir, API anahtarı ve ağ gerektirmez, cevabı ele verme riski sıfır. |
| Oturumlar arası oyuncu profili | Aynı kişinin geçmiş oyunlarını birleştirmek modeli güçlendirirdi ama kalıcı bir kimlik (kişisel veri) gerektirirdi; her oturum bağımsız ve anonim. |

## Coding agent kullanım beyanı

- **Claude Code (Opus):** başlangıç reposunu ve geçen haftanın ödev sunumunu inceleyip v1 oyununu
  yeniden kurdu (geçen haftanın kodu elimizde değildi); `train.py`, `veri_hazirla.py`, `parite.py`,
  `yayinla.py`, Cypress testleri ve bu belgelerin ilk taslaklarını yazdı.
- **Hedefi biz seçtik:** taban örnek ("ipucu gerekiyor mu?") yerine "kötü sona gidiş riski" ve
  tarayıcı dağıtımı bizim kararımız; eşikler eğitimden önce `spec.md`'ye yazıldı.
- **Ajan çıktısında düzelttiğimiz/değiştirdiğimiz:** K6 kabul örneği ilk eğitimden sonra netleştirildi
  (Sahne 1'de riskli seçim olunca müdahale zaten Sahne 2'de başlıyordu; testin davranışı ölçtüğünü
  göstermek için senaryo ayrıldı, eşikler değişmedi — `spec.md` §6). Telefonla yerel ağdan denerken
  `crypto.randomUUID`'nin https olmadan çalışmadığını gördük ve yedek kimlik üreticisi ekledik.
  Aynı ödevi yapan bir arkadaşımızın reposuyla karşılaştırma yaptıktan sonra üç fikri kendi koşulumuza
  uyarladık (kod kopyalanmadı): çalışma zamanını repoya almak, oyunun modeli beklememesi, demo videosunu
  Cypress ile kaydetmek.
- Doğrulamayı ajanın sözüne değil komut çıktısına dayandırdık: `train.py` kapı çıktısı, iki koşuda aynı
  sha256, `parite.py --kontrol`, `npm test` sonucu.

## Kaynaklar

Stephenson (1995) *The Diamond Age*; Sommerville *Software Engineering* 10. baskı (Bl. 8, 17, 18, 25);
Amershi vd. (2019); Shankar vd. (2022); Mitchell vd. (2019) *Model Cards*; Breck vd. (2017)
*ML Test Score*; Stanford HAI (2025) *AI Index*; 6698 sayılı KVKK; Hugging Face Hub, ONNX Runtime,
skl2onnx ve Cypress belgeleri; başlangıç reposu `seyyah/huggingface-hello-web` (`onnx_aktar`
fonksiyonunun sözleşmesi ve web çıkarım deseni oradan alındı); aynı ödevin başka bir uygulaması
`ebubekirkarakurt/se-primer-v2` (onnxruntime-web'i repoda tutma, Cypress ile demo videosu ve
RELEASE.md'deki "küçük ölçekte kanarya anlamsızlaşır" uyarısı fikirleri oradan alındı).
