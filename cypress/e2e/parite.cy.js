// K8 · DİFERANSİYEL TEST (parite): Python Oracle (tests/parite.py, onnxruntime) ile
// uygulamanın kendi çıkarım yolu (onnxruntime-web) aynı 5 girdiye aynı olasılığı vermeli.
// Hata toleransı: |p_uygulama − p_python| < 1e-4 (float32 hesap farkları için).

describe("K8 · parite: Python Oracle ↔ tarayıcı (onnxruntime-web)", () => {
  before(() => {
    cy.readFile("tests/parite.json").as("parite");
  });

  it("5 referans girdinin hepsinde fark < tolerans", function () {
    const { girdiler, tolerans } = this.parite;
    cy.primerAc("/?lab=1");
    cy.get("[data-cy=model-durum]").should("not.contain", "kapalı");
    const farklar = [];
    girdiler.forEach(({ ad, girdi, p }) => {
      Object.entries(girdi).forEach(([alan, deger]) => {
        cy.get(`[data-cy=lab-${alan}]`).clear().type(String(deger));
      });
      cy.get("[data-cy=lab-hesapla]").click();
      cy.get("[data-cy=p]").should("have.attr", "data-p").then((pUygulama) => {
        const fark = Math.abs(Number(pUygulama) - p);
        farklar.push({ ad, python: p, uygulama: Number(pUygulama), fark });
        cy.log(`${ad}: python ${p.toFixed(6)} · web ${Number(pUygulama).toFixed(6)} · fark ${fark.toExponential(1)}`);
        expect(fark, ad).to.be.lessThan(tolerans);
      });
      // Bir sonraki girdiden önce çıktıyı sıfırla ki eski değer okunmasın
      cy.get("[data-cy=p]").then(($p) => $p.removeAttr("data-p"));
    });
    cy.then(() => cy.writeFile("cypress/sonuclar/parite-sonuc.json", farklar));
  });
});
