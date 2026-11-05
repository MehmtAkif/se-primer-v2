// v2 kabul örnekleri: model oyunun davranışını değiştiriyor mu? (K6, K7, K9 + gölge/veri modu)
// cy.clock ile zamanı biz yönetiyoruz → tereddüt süresi (karar_suresi_sn) deterministik.
const SAAT = ["Date", "setInterval", "clearInterval"];

// Bir sahnede: ilk tıklamaya kadar bekle, seçimleri sırayla yap, onaya kadar bekle.
function davran(ilkTiklamaMs, secimler, onayaKadarMs) {
  cy.tick(ilkTiklamaMs);
  secimler.forEach((harf, i) => {
    if (i > 0) cy.tick(10000);
    cy.get(`[data-cy=secenek-${harf}]`).click();
  });
  cy.tick(onayaKadarMs);
  cy.get("[data-cy=onayla]").click();
  cy.get("[data-cy=sonuc]");
}

describe("K6 · aynı riskli seçim, farklı davranış → farklı model kararı", () => {
  beforeEach(() => {
    cy.primerAc();
    cy.clock(Date.now(), SAAT);
    cy.girisYap(2, "backend", "is");
    // Sahne 1: 2 sn'de güvenli seçim, 5 sn'de onay → p ≈ 0.075 (müdahale yok)
    davran(2000, ["A"], 3000);
    cy.get("[data-cy=mudahale-durum]").should("contain", "hayır");
    cy.get("[data-cy=devam]").click();
    cy.get("[data-cy=sahne][data-sahne=2]");
    cy.get("[data-cy=mentor]").should("not.exist");
    cy.get("[data-cy=sayac]").should("be.visible");
  });

  it("tereddütlü oyuncu (45 sn, 3 değiştirme) → p ≥ 0.5 → mentor gelir, sayaç kalkar", () => {
    // 12 sn'de ilk tıklama, 3 değiştirme (her biri 10 sn arayla), son seçim A = riskli, 45 sn'de onay
    davran(12000, ["B", "A", "B", "A"], 3000);
    cy.get("[data-cy=son-p]").invoke("text").then((t) => expect(Number(t)).to.be.closeTo(0.8796, 1e-4));
    cy.get("[data-cy=mudahale-durum]").should("contain", "evet");
    cy.get("[data-cy=derin]").should("be.visible"); // anlatım derinleşti
    cy.get("[data-cy=devam]").click();
    cy.get("[data-cy=sahne][data-sahne=3]");
    cy.get("[data-cy=mentor]").should("be.visible");
    cy.get("[data-cy=sayac]").should("not.exist");
  });

  it("hızlı oyuncu (6 sn, değiştirme yok) aynı riskli seçimde → p < 0.5 → v1 akışı", () => {
    davran(3000, ["A"], 3000);
    cy.get("[data-cy=son-p]").invoke("text").then((t) => expect(Number(t)).to.be.closeTo(0.1987, 1e-4));
    cy.get("[data-cy=derin]").should("not.exist");
    cy.get("[data-cy=devam]").click();
    cy.get("[data-cy=sahne][data-sahne=3]");
    cy.get("[data-cy=mentor]").should("not.exist");
    cy.get("[data-cy=sayac]").should("be.visible");
  });

  it("mentorun geri alma hakkı: son karar bir kez gözden geçirilebilir", () => {
    davran(12000, ["B", "A", "B", "A"], 3000);
    cy.get("[data-cy=devam]").click();
    cy.get("[data-cy=geri-al]").click();
    cy.get("[data-cy=sahne][data-sahne=2]");
    cy.get("[data-cy=geri-al]").should("not.exist"); // hak bir kez
    cy.get("[data-cy=mentor]").should("be.visible");
  });
});

describe("K7 · hızlı ve güvenli yeni oyuncu → hiç müdahale yok", () => {
  it("5 sahnede mentor görünmez, son İYİ", () => {
    cy.primerAc();
    cy.clock(Date.now(), SAAT);
    cy.girisYap(0, "qa", "staj");
    const guvenli = { 1: "A", 2: "B", 3: "A", 4: "B", 5: "A" };
    for (let k = 1; k <= 5; k++) {
      cy.get(`[data-cy=sahne][data-sahne=${k}]`);
      cy.get("[data-cy=mentor]").should("not.exist");
      davran(3000, [guvenli[k]], 2000);
      cy.get("[data-cy=son-p]").invoke("text").then((t) => expect(Number(t)).to.be.lessThan(0.5));
      cy.get("[data-cy=devam]").click();
    }
    cy.get("[data-cy=son]").should("have.attr", "data-son", "iyi");
  });
});

describe("Gölge dağıtım (?mod=golge)", () => {
  it("model p'yi hesaplar ama oyunu değiştirmez", () => {
    cy.primerAc("/?mod=golge");
    cy.clock(Date.now(), SAAT);
    cy.get("[data-cy=model-durum]").should("contain", "gölge");
    cy.girisYap(2, "backend", "is");
    davran(2000, ["A"], 3000);
    cy.get("[data-cy=devam]").click();
    davran(12000, ["B", "A", "B", "A"], 3000);
    cy.get("[data-cy=son-p]").invoke("text").then((t) => expect(Number(t)).to.be.greaterThan(0.5));
    cy.get("[data-cy=mudahale-durum]").should("contain", "hayır");
    cy.get("[data-cy=devam]").click();
    cy.get("[data-cy=mentor]").should("not.exist");
    cy.get("[data-cy=sayac]").should("be.visible");
  });
});

describe("K9 · model indirilemezse oyun v1 kurallarıyla devam eder", () => {
  it("model.onnx 404 → 'kapalı (yüklenemedi)', oyun sonuna kadar oynanır", () => {
    cy.intercept("GET", "**/model.onnx", { statusCode: 404, body: "yok" });
    cy.primerAc();
    cy.get("[data-cy=model-durum]").should("contain", "kapalı (yüklenemedi)");
    cy.girisYap(1);
    [true, true, true, false, false].forEach((r, i) => cy.karar(i + 1, r));
    cy.get("[data-cy=son]").should("have.attr", "data-son", "kotu");
    cy.get("[data-cy=son-p]").should("have.text", "—");
  });
});

describe("Veri Toplama Modu (?veri=1)", () => {
  it("rıza olmadan başlamaz; oturum sonunda 5 satır cihazda saklanır, model gölgede", () => {
    cy.primerAc("/?veri=1");
    cy.get("[data-cy=veri-banner]").should("be.visible");
    cy.get("[data-cy=giris-seviye-1]").click();
    cy.get("[data-cy=giris-rol-backend]").click();
    cy.get("[data-cy=giris-hedef-is]").click();
    cy.get("[data-cy=basla]").should("be.disabled");
    cy.get("[data-cy=riza]").check();
    cy.get("[data-cy=basla]").click();
    [false, true, false, true, true].forEach((r, i) => cy.karar(i + 1, r));
    cy.get("[data-cy=son]").should("have.attr", "data-son", "kotu");
    cy.get("[data-cy=mentor]").should("not.exist");
    cy.get("[data-cy=kayit-sayisi]").should("have.text", "1");
    cy.window().then((w) => {
      const satirlar = JSON.parse(w.localStorage.getItem("primer_v2_kayitlar"));
      expect(satirlar).to.have.length(5);
      satirlar.forEach((s) => {
        expect(s.kaynak).to.eq("gercek");
        expect(s.kotu_son).to.eq(1);
        expect(s.mod).to.eq("golge");
        expect(s.model_p).to.match(/^0\.\d{6}$/);
        // KVKK: kişisel alan yok
        ["ad", "email", "eposta", "ip", "konum", "cihaz"].forEach((k) => expect(s).not.to.have.property(k));
      });
    });
  });
});
