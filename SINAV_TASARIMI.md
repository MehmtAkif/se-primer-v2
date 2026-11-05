# Sizinle uyumlanan vize sorusu (taslak — 1 sayfa)

> **Not:** Bu sayfa Claude Code ile birlikte taslak olarak yazıldı; soru fikri ve çeldiriciler
> bizim tartışmamızdan çıktı. Teslimden önce kendi cümlelerimizle son hâlini veriyoruz.

## Tasarım fikri

The Primer oyuncunun davranışına göre uyum sağlıyordu. Sınav da öğrencinin **ilk cevabına göre
dallanabilir**: (a) şıkkındaki gerekçe hangi kavramı yanlış anladığını gösterir, (b) şıkkı o kavramın
üstüne gider. Ezber cümle ("parite testi iki sistemi karşılaştırır") puan almaz; puan **gerekçeye** verilir.
Kapalı kitap, 30 dakika, tek senaryo.

## Soru

Bir hastane, acil serviste "bu hastanın 2 saat içinde yoğun bakıma ihtiyacı olur mu?" sorusuna
küçük bir lojistik regresyon modeli kullanıyor. Aynı `model.onnx` üç yerde çalışıyor: Python (eğitim
ekibinin referansı), tarayıcı (`onnxruntime-web`) ve hemşire tabletindeki uygulama. 300 girdilik
diferansiyel test sonucu:

| Karşılaştırma | Maks. fark | Farkın > 1e-4 olduğu girdi |
|---|---|---|
| Python ↔ Tarayıcı | 3e-7 | 0 / 300 |
| Python ↔ Tablet | 0.21 | 37 / 300 (hepsinde `yas` alanı boş bırakılmış) |

**(a) [8 puan]** Tablet mi hatalı, Python mu? Bunu **bu tablodan** kesin olarak söyleyebilir misiniz?
Test kahini (oracle) kavramını kullanarak gerekçelendirin. Toleransı neden 0 değil de 1e-4 seçeriz?

**(b) — (a)'daki cevabınıza göre birini seçin [12 puan]**
- *(b1) "Tablet hatalı" dediyseniz:* Boş `yas` alanı tablette 0'a, Python'da ortalamaya dönüşüyorsa
  hata modelde mi, **sözleşmede** mi? `config.json`'a ne eklerdiniz? Hangi testi yazarsanız bu hata bir
  daha yayına çıkamaz?
- *(b2) "Bilemeyiz" dediyseniz:* 300 girdinin 300'ünde fark 0 olsaydı bu modelin **doğru** olduğunu
  gösterir miydi? Doğrulama (verification) ile geçerlemeyi (validation) bu örnek üzerinden ayırın.

**(c) [10 puan]** Yeni sürüm (v2) eğitildi; test AUC'si v1'den yüksek. Hastane yarın sabah herkese
açmak istiyor. Gölge dağıtım, kanarya ve geri dönüş planıyla 5 adımlık bir devreye alma planı yazın.
Hangi gözlemde durur, nasıl geri dönersiniz? Modeli `resolve/main` yerine commit'e sabitlemek bu
planda neyi garanti eder?

## Beklediğim temel kavramlar

- **Oracle problemi:** Python "doğru" kabul edilir çünkü eğitim ortamıdır, ama bu bir *varsayım*.
  Tablo yalnız "iki sistem farklı" der, hangisinin doğru olduğunu değil. 37 girdinin hepsinin aynı
  özelliği (boş alan) paylaşması hatanın **girdi işlemede** olduğunu gösterir.
- **Hata toleransı:** float32 hesap sırası farkları ~1e-7 düzeyindedir; 0 tolerans sahte alarm üretir.
  0.21 ise sayısal gürültü değil, mantık farkıdır.
- **Sözleşme:** eksik değer politikası (`null` → ne?) sözleşmenin parçasıdır; karakterizasyon testi
  mevcut davranışı belgeler, regresyon testi onu korur.
- **V&V:** parite = doğrulama ("aynı şeyi mi hesaplıyoruz?"); doğru hastaya doğru uyarı = geçerleme
  ("doğru şeyi mi hesaplıyoruz?"). Parite %100 olan bir model klinik olarak yanlış olabilir.
- **Güvenli devreye alma:** gölge → kanarya (%5) → %25/%50/%100, durdurma metriği, kill switch, commit'e
  sabit sürüm = tekrarlanabilirlik ve geri dönüş.

## Çeldiriciler (bilerek konan tuzaklar)

1. "Python her zaman doğrudur" → oracle'ı sorgusuz kabul etmek.
2. "Fark küçük, 1e-4 altına indirmek için toleransı 0.3 yapalım" → toleransı hatayı gizlemek için büyütmek.
3. "Yüksek AUC = yarın herkese açılabilir" → çevrimdışı metrik ile canlı davranışı karıştırmak.
4. "Tablet farklı, tabletin onnxruntime sürümünü yükseltelim" → kök nedeni (girdi ön işleme) aramadan araç değiştirmek.
