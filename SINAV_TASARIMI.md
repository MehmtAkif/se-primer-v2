# Benimle uyumlanan vize sorusu — "Parite geçti, müşteri kızgın"

> Senaryo, odak kavram, uyum biçimi ve çeldirici seçimleri benim; metni Claude Code ile birlikte yazdık.

## Neden böyle tasarladım?

The Primer oyuncuya uyuyordu: bocalayana mentor geliyordu. Bu sınav da öğrenciye uyuyor, ama
tersinden: **iyi cevap verene soru zorlaşıyor**, yüzeysel cevap verene somut bir örnek veriliyor ve
oradan tekrar denemesi isteniyor. Ezber tanım ("doğrulama = ürünü doğru yapmak") puan almıyor;
puan, kavramı senaryoya bağlayan **gerekçeye** veriliyor.

Odak kavramı **doğrulama ile geçerleme** seçtim, çünkü bu ödevde bizi en çok düşündüren yer oydu.
Modelimiz sentetik veride AUC 0.96 aldı, parite testinde fark 1e-8 çıktı; her şey "yeşil".
Ama model kartımızda "yalnız gerçek oturumlarda AUC" satırı hâlâ boş. Yani modelin **doğru
hesapladığını** kanıtladık, **doğru şeyi hesapladığını** henüz kanıtlamadık.

## Senaryo (kapalı kitap, 30 dk)

Bir banka, kart işlemlerinde dolandırıcılık riskini tahmin eden küçük bir lojistik regresyon modelini
hem mobil uygulamada (cihaz içi ONNX) hem sunucuda çalıştırıyor. Risk ≥ 0.80 ise işlem durduruluyor.

- Test kümesinde AUC **0.97**.
- 300 girdilik diferansiyel test: mobil ↔ sunucu (Python kahini) maks. fark **4e-7**, 300/300 geçti.
- Canlıya açılışın ilk haftasında çağrı merkezine **1.200 şikâyet**: gece 23:00'ten sonra yapılan
  market ve eczane alışverişleri bloklanıyor. Model eğitim verisinde gece işlemlerinin neredeyse
  hepsi dolandırıcılıktı.

## Basamaklı sorular

**Basamak 1 — herkes (10 puan):** Testlerin hepsi geçtiği hâlde müşteriler neden kızgın? Diferansiyel
test ve AUC **neyi kanıtladı, neyi kanıtlamadı**? Doğrulama ve geçerlemeyi bu senaryo üzerinden ayırın.

> *Yüzeysel cevap gelirse* (ör. "model yanlış"): Öğrenciye somut bir müşteri verilir: "Ayşe Hanım
> 23:40'ta nöbetçi eczaneden 340 TL'lik ilaç aldı, işlem durdu." Mobil ve sunucu bu işleme aynı riski
> (0.83) verdi. Hata hangi aşamada? Öğrenci bu örnekle Basamak 1'e tekrar cevap verir.

**Basamak 2 — Basamak 1 yeterliyse (10 puan):** Yeni bir kısıt: ekip düzeltilmiş v2 modelini eğitti,
test AUC'si 0.98. Yönetim "yarın herkese açalım" diyor. Gölge dağıtım ve kanarya ile bir plan yazın:
gölgedeyken **hangi ölçüm geçerlemeyi gösterir** (AUC mi, yanlış bloklanan işlem oranı mı, şikâyet
sayısı mı)? Hangi gözlemde durursunuz, nasıl geri dönersiniz?

**Basamak 3 — Basamak 2 de yeterliyse (10 puan):** Daha zor kısıt: bir işlemin gerçekten dolandırıcılık
olup olmadığı ancak **3–6 hafta sonra** (müşteri itirazıyla) belli oluyor. Canlıda etiket yokken modeli
nasıl geçerlersiniz? Etiket gelene kadar neye bakarsınız?

## Beklediğim kavramlar

- **Doğrulama:** "Aynı şeyi mi hesaplıyoruz?" Parite ve birim testleri. 300/300 parite, iki ortamın
  aynı modeli aynı şekilde çalıştırdığını kanıtlar; modelin **iyi** olduğunu kanıtlamaz.
- **Geçerleme:** "Doğru şeyi mi hesaplıyoruz?" Gerçek kullanıcı, gerçek dağılım. Gece alışverişi
  eğitim verisinde yok denecek kadar azdı; test kümesi de aynı dağılımdan geldiği için AUC bunu göremedi.
- **Gölge dağıtım:** Model karar vermeden tahmin yazar; eski modelle ve gerçek sonuçlarla karşılaştırılır.
- **Gecikmeli etiket:** Etiket gelene kadar vekil ölçümlere (itiraz oranı, bloklanan işlem oranı, tahmin
  dağılımının kayması) bakılır; kanarya küçük ve uzun tutulur.

## Çeldiriciler

1. **"AUC 0.97 + parite 300/300 = model hazır"** → Bu ödevde neredeyse bizim de düştüğümüz tuzak
   (sentetik veride 0.96). Çevrimdışı metrik, canlı davranışı garanti etmez.
2. **"Parite girdisini 3.000'e çıkaralım"** → Daha fazla doğrulama, geçerlemenin yerine geçmez.
3. **"Eşiği 0.80'den 0.95'e çekelim, sorun biter"** → Şikâyet azalır ama gerçek dolandırıcılık da kaçar;
   kök neden (eğitim verisindeki gece dağılımı) yerinde durur.
