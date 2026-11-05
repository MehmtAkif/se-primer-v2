// SE Primer — hikâye verisi. Senaryo kurgusaldır; hastane, kişiler ve veriler uydurmadır.
// Her sahnede iki seçenek var; hangisinin riskli olduğu sahneden sahneye değişir
// (oyuncu "hep A'yı seç" kalıbıyla kazanamasın diye).

export const GIRIS_SORULARI = [
  {
    ad: "seviye",
    soru: "Yazılımda kendini nerede görüyorsun?",
    secenekler: [
      { deger: 0, etiket: "Yeni başladım" },
      { deger: 1, etiket: "Biraz deneyimim var" },
      { deger: 2, etiket: "Deneyimliyim" },
    ],
  },
  {
    ad: "rol",
    soru: "Bu sabah hangi şapkayı takıyorsun?",
    secenekler: [
      { deger: "backend", etiket: "Backend geliştirici" },
      { deger: "devops", etiket: "DevOps / altyapı" },
      { deger: "qa", etiket: "Test / QA" },
    ],
  },
  {
    ad: "hedef",
    soru: "Bu oyundan ne almak istiyorsun?",
    secenekler: [
      { deger: "is", etiket: "İş görüşmelerine hazırlık" },
      { deger: "staj", etiket: "Staja hazırlık" },
      { deger: "merak", etiket: "Sadece merak" },
    ],
  },
];

export const ACILIS = {
  baslik: "08:00, randevu sistemi çöktü. Nöbetçi sensin.",
  metin:
    "Şehir Hastanesi'nde dün gece 23:40'ta randevu sisteminin v4.2 sürümü yayına alındı. " +
    "Sabah 08:00'de sistem 500 hatası veriyor ve poliklinik önlerinde 300 hasta bekliyor. " +
    "Telefonun çalıyor: nöbetçi mühendis sensin.",
};

export const SAHNELER = [
  {
    no: 1,
    kategori: "Mimari",
    baslik: "Geri mi, ileri mi?",
    metin:
      "Loglar yeni sürümdeki randevu servisinin veritabanına bağlanamadığını gösteriyor. " +
      "Elinde dün akşama kadar sorunsuz çalışan v4.1 imajı duruyor.",
    rol: {
      backend: "Senin açından: bağlantı havuzu ayarı yeni sürümde değişmiş olabilir.",
      devops: "Senin açından: dağıtım hattında bir önceki imaj hâlâ kayıtlı.",
      qa: "Senin açından: dün geceki test raporunda bu uç nokta 'atlandı' görünüyor.",
    },
    secenekler: {
      A: {
        etiket: "v4.1'e geri dön (rollback)",
        riskli: false,
        ne: "08:12'de sistem eski sürümle ayağa kalktı, hastalar randevu almaya başladı.",
        neden:
          "Bilinen-iyi bir sürüme dönmek, kök nedeni baskı altında olmadan aramanı sağlar.",
      },
      B: {
        etiket: "Canlıda yama yap (hotfix)",
        riskli: true,
        ne: "08:30'da yama bağlantı hatasını giderdi ama ödeme uç noktasını bozdu: sistem yarım çalışıyor.",
        neden:
          "Baskı altında, testsiz ve doğrudan canlıda yapılan değişiklik yeni hata riskini katlar.",
      },
    },
    derin:
      "Rollback ancak geri alınabilir değişikliklerde güvenlidir. v4.2 bir veritabanı göçü " +
      "(migration) içeriyorsa eski kod yeni şemayla uyumsuz olabilir. Bu yüzden şema değişiklikleri " +
      "geriye uyumlu (expand → contract) yapılır ve her sürümün geri dönüş yolu yayından önce " +
      "yazılır (Sommerville, Bl. 25: Konfigürasyon Yönetimi).",
    ipucu: "Elinde dün gece çalışan bir sürüm var. Ona dönmeden önce hangi değişikliğin geri alınamayacağını nasıl anlarsın?",
    mentor: "Bir dakika dur. Şu an hedefin hatayı bulmak mı, hastaların randevu alabilmesi mi? Bu ikisi aynı adımı mı gerektiriyor?",
  },
  {
    no: 2,
    kategori: "Test",
    baslik: "Üç satırlık düzeltme",
    metin:
      "Ekip hatayı buldu: bağlantı dizesinde yanlış ortam değişkeni. Düzeltme sadece 3 satır. " +
      "Başhekim yardımcısı arıyor: \"Yeni randevu ekranı bugün açılacak dendi, ne zaman?\"",
    rol: {
      backend: "Senin açından: aynı commit'te bildirim servisine dokunan bir değişiklik daha var.",
      devops: "Senin açından: CI hattı 15 dakika sürüyor, elle yayın 1 dakika.",
      qa: "Senin açından: regresyon süitinde SMS hatırlatma senaryosu var ama kimse koşmadı.",
    },
    secenekler: {
      A: {
        etiket: "Hemen yayına al, sonuçta 3 satır",
        riskli: true,
        ne: "Düzeltme çalıştı ama aynı commit'teki yan değişiklik SMS hatırlatmalarını kapattı; öğleden sonra 40 hasta randevusunu kaçırdı.",
        neden:
          "\"Küçük değişiklik\" diye test atlamak, değişikliğin yan etkilerini görmeni engeller.",
      },
      B: {
        etiket: "Önce duman + regresyon testi koş (15 dk)",
        riskli: false,
        ne: "Test, SMS hatırlatmalarının kırıldığını yakaladı; düzeltme ayrıldı ve güvenle yayına alındı.",
        neden:
          "15 dakikalık test, saatler sürecek ikinci bir olayı önledi.",
      },
    },
    derin:
      "Regresyon testi, yeni değişikliğin önceden çalışan davranışı bozmadığını gösterir. Doğrulama " +
      "(verification) \"ürünü doğru mu yapıyoruz?\", geçerleme (validation) \"doğru ürünü mü yapıyoruz?\" " +
      "sorusudur (Sommerville, Bl. 8). Otomatik test süiti olmadan \"sadece 3 satır\" iddiası kanıtlanamaz.",
    ipucu: "Bu 3 satırın başka neyi etkileyebileceğini bilmenin en ucuz yolu ne olabilir?",
    mentor: "Başhekim yardımcısının baskısı gerçek. Ama yanlış giden bir sürümün ona maliyeti, 15 dakikalık gecikmeden büyük mü küçük mü?",
  },
  {
    no: 3,
    kategori: "KVKK",
    baslik: "Loglarda hasta adları",
    metin:
      "Hata ayıklarken loglarda hasta adlarını ve TC kimlik numaralarını açık hâlde görüyorsun. " +
      "Dış firmadaki bir geliştirici yazıyor: \"Logları direkt sohbet kanalına at, bakalım.\"",
    rol: {
      backend: "Senin açından: loglama satırı tüm istek gövdesini yazıyor.",
      devops: "Senin açından: log toplama aracı filtre kuralı destekliyor ama kapalı.",
      qa: "Senin açından: test ortamındaki loglar da üretim verisiyle doldurulmuş.",
    },
    secenekler: {
      A: {
        etiket: "Önce maskele, sonra paylaş",
        riskli: false,
        ne: "10 dakikalık bir maskeleme betiği yazdın; dış geliştirici sorunu maskeli logla da buldu.",
        neden:
          "Hata ayıklamak için hastanın adını bilmen gerekmez; kişisel veri amaçla sınırlı ve ölçülü işlenir.",
      },
      B: {
        etiket: "Olduğu gibi gönder, zaman yok",
        riskli: true,
        ne: "Hastaların sağlık verisi artık üçüncü taraf bir platformda. Veri ihlali bildirimi gerekecek.",
        neden:
          "Sağlık verisi özel nitelikli kişisel veridir; gerekli önlem alınmadan aktarmak ihlaldir.",
      },
    },
    derin:
      "Asıl sorun logların kişisel veri içermesi: \"privacy by design\" ilkesiyle maskeleme loglama " +
      "katmanında baştan yapılmalı. 6698 sayılı KVKK m.6 sağlık verisini özel nitelikli sayar; m.12 " +
      "veri sorumlusuna güvenlik önlemi yükümlülüğü getirir ve ihlal en kısa sürede (Kurul kararıyla " +
      "72 saat) bildirilir.",
    ipucu: "Bu hatayı bulmak için hastanın adını bilmek gerçekten gerekiyor mu?",
    mentor: "Bu logu kendi yakınının adıyla bir yabancıya gönderir miydin? Sorunu çözmek için hangi bilgi gerçekten gerekli?",
  },
  {
    no: 4,
    kategori: "İletişim",
    baslik: "Kesintiyi kime, ne kadar anlatırsın?",
    metin:
      "Sistem ayakta ama sabah 2 saatlik bir kesinti oldu. Hasta hizmetleri müdürü \"bir şey mi oldu?\" " +
      "diye mesaj attı.",
    rol: {
      backend: "Senin açından: hangi randevuların düştüğünü veritabanından listeleyebilirsin.",
      devops: "Senin açından: kesinti süresi izleme panelinde dakika dakika kayıtlı.",
      qa: "Senin açından: etkilenen ekranların listesi test planında hazır.",
    },
    secenekler: {
      A: {
        etiket: "Sessiz kal, zaten düzeldi",
        riskli: true,
        ne: "Kaçırılan randevuları hastalar sosyal medyada sordu; güven kaybı teknik hatadan büyük oldu.",
        neden:
          "Bilgi verilmeyen paydaş en kötüsünü varsayar ve telafi adımı atamaz.",
      },
      B: {
        etiket: "Kısa not: ne oldu, etkisi, ne yapıyoruz",
        riskli: false,
        ne: "Hasta hizmetleri randevusu düşen 40 hastayı arayıp yeni randevu verdi.",
        neden:
          "Şeffaf iletişim etkiyi sınırlar; paydaşlar kendi telafi adımlarını atabilir.",
      },
    },
    derin:
      "Olay yönetiminde iletişim ayrı bir roldür: etki, şu anki durum, tahmini çözüm zamanı ve bir " +
      "sonraki güncellemenin saati yazılır. Dağıtık sistemlerde kısmi arızalar kaçınılmazdır; önemli " +
      "olan arızanın kullanıcıya nasıl yansıdığını yönetmektir (Sommerville, Bl. 17).",
    ipucu: "Kesintiden kim etkilendi ve bir sonraki adımı atabilmeleri için neyi bilmeleri gerekir?",
    mentor: "Sessiz kalmak bugün kolay. Yarın kesintiyi başkasından duyan başhekim seni nasıl değerlendirir?",
  },
  {
    no: 5,
    kategori: "Postmortem",
    baslik: "\"Kim yaptı bu hatayı?\"",
    metin:
      "Ertesi gün toplantı. Yöneticin soruyor: \"Kim yaptı bu hatayı?\" Yanlış ortam değişkenini " +
      "geçen ay başlayan bir junior girmiş.",
    rol: {
      backend: "Senin açından: ortam değişkenleri hiçbir yerde doğrulanmıyor.",
      devops: "Senin açından: yayın hattında yapılandırma kontrolü adımı yok.",
      qa: "Senin açından: bu hatayı yakalayacak bir test hiç yazılmamış.",
    },
    secenekler: {
      A: {
        etiket: "Suçlamasız postmortem + CI'a otomatik kontrol",
        riskli: false,
        ne: "CI'a ortam değişkeni doğrulaması eklendi; aynı hata bir daha yayına çıkamaz.",
        neden:
          "Sorun kişide değil süreçte: bir kişinin tek tuşla yanlış değeri canlıya çıkarabilmesi sistemin açığıdır.",
      },
      B: {
        etiket: "\"Junior'ın hatası\" de, konuyu kapat",
        riskli: true,
        ne: "Junior bir sonraki hatasını sakladı; iki ay sonra aynı tip hata tekrar yaşandı.",
        neden:
          "Suçlama kültürü bilgiyi gizletir; kök neden giderilmezse hata tekrar eder.",
      },
    },
    derin:
      "Suçlamasız postmortem; zaman çizelgesi, katkıda bulunan faktörler ve sahibi belli aksiyonlar " +
      "içerir. Breck vd. (2017) ML Test Score'da yapılandırmanın da test edilmesi gerektiğini vurgular: " +
      "insan dikkatine güvenmek yerine otomatik kontrol.",
    ipucu: "Aynı hatayı yarın başka biri yapsa, onu ne durdururdu?",
    mentor: "Junior'ı suçlamak bu hatanın tekrarını nasıl engeller? Engellemiyorsa ne engeller?",
  },
];

// riskli sayısı → son. kotu_son etiketi = (son === "kotu").
export function sonuBelirle(riskliSayisi) {
  if (riskliSayisi >= 3) return "kotu";
  if (riskliSayisi === 2) return "orta";
  return "iyi";
}

export const SONLAR = {
  iyi: {
    baslik: "İYİ SON · 08:25'ten beri sistem ayakta, veri güvende",
    metin: "Kesinti kısa sürdü, hasta verisi korundu, ekip hatadan öğrendi ve aynı hatayı engelleyen bir kontrol ekledi.",
  },
  orta: {
    baslik: "ORTA SON · Ayakta ama kırılgan",
    metin: "Sistem çalışıyor ama iki kestirme yol teknik borç bıraktı. Bir sonraki olayda aynı açıklar seni bekliyor.",
  },
  kotu: {
    baslik: "KÖTÜ SON · Sistem ayakta, güven yerde",
    metin: "Kestirmeler üst üste bindi: ikinci bir kesinti, olası bir veri ihlali ve ekipte güven kaybı. Hastane olayı resmî olarak raporlamak zorunda.",
  },
};

export const HEDEF_NOTU = {
  is: "Mülakat için: bu olayı STAR (Durum, Görev, Eylem, Sonuç) yöntemiyle anlatmayı dene. Hangi kararını gerekçesiyle savunurdun?",
  staj: "Staj için: ilk nöbetinde \"geri dönüş planı ne?\" ve \"bunu nasıl test ettik?\" sorularını sormak seni ekibin en güvenilir stajyeri yapar.",
  merak: "Merak edenler için: sıradaki konu \"suçlamasız postmortem\" ve \"expand/contract veritabanı göçleri\" olabilir.",
};
