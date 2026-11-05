// REGRESYON (v1 kabul örnekleri K1–K5): model devreye girdikten sonra da v1 davranışı bozulmamalı.
// Model bu testlerde AÇIK (site.json → dagitim.mod = acik); mentor kutusu akışı engellemez.
import { RISKLI_HARF, GUVENLI_HARF } from "../support/e2e";

const beklenenSon = (riskli) => (riskli >= 3 ? "kotu" : riskli === 2 ? "orta" : "iyi");

describe("K1 · giriş soruları", () => {
  it("3 soru cevaplanmadan Başla pasif", () => {
    cy.primerAc();
    cy.get("[data-cy=basla]").should("be.disabled");
    cy.get("[data-cy=giris-seviye-0]").click();
    cy.get("[data-cy=basla]").should("be.disabled");
    cy.get("[data-cy=giris-rol-qa]").click();
    cy.get("[data-cy=basla]").should("be.disabled");
    cy.get("[data-cy=giris-hedef-staj]").click();
    cy.get("[data-cy=basla]").should("be.enabled");
  });

  it("rol seçimi anlatıyı değiştirir", () => {
    cy.primerAc();
    cy.girisYap(1, "qa", "merak");
    cy.contains(".rol", "test raporunda");
  });
});

describe("K2 · yeni başlayan her kararda ipucu görür", () => {
  it("5 sahnenin hepsinde tutor kutusu açık", () => {
    cy.primerAc();
    cy.girisYap(0, "backend", "staj");
    for (let k = 1; k <= 5; k++) {
      cy.get(`[data-cy=sahne][data-sahne=${k}]`);
      cy.get("[data-cy=ipucu]").should("be.visible");
      cy.get("[data-cy=ipucu-iste]").should("not.be.visible");
      cy.karar(k, false);
    }
    cy.get("[data-cy=son]");
  });

  it("biraz deneyimli oyuncu ipucunu kendisi ister", () => {
    cy.primerAc();
    cy.girisYap(1);
    cy.get("[data-cy=ipucu]").should("not.be.visible");
    cy.get("[data-cy=ipucu-iste]").click();
    cy.get("[data-cy=ipucu]").should("be.visible");
  });
});

describe("K3 · deneyimli oyuncuya 60 sn süre baskısı", () => {
  it("sayaç görünür; süre dolunca riskli seçenek uygulanır", () => {
    cy.primerAc();
    cy.clock(Date.now(), ["Date", "setInterval", "clearInterval"]);
    cy.girisYap(2, "devops", "is");
    cy.get("[data-cy=sayac]").should("contain", "60 sn");
    cy.tick(30000);
    cy.get("[data-cy=sayac]").should("contain", "30 sn");
    cy.tick(31000);
    cy.get("[data-cy=sure-doldu]").should("be.visible");
    cy.contains(".secilen", "Canlıda yama yap"); // Sahne 1'in riskli seçeneği
  });
});

describe("K5 · her karardan sonra ne oldu / neden; tutor cevabı söylemez", () => {
  it("sonuç ekranı iki açıklamayı da gösterir, ipuçları soru biçiminde", () => {
    cy.primerAc();
    cy.girisYap(0);
    for (let k = 1; k <= 5; k++) {
      cy.get("[data-cy=ipucu]").invoke("text").should("match", /\?\s*$/);
      cy.get(`[data-cy=secenek-${GUVENLI_HARF[k]}]`).click();
      cy.get("[data-cy=onayla]").click();
      cy.get("[data-cy=sonuc-ne]").invoke("text").should("have.length.greaterThan", 20);
      cy.get("[data-cy=sonuc-neden]").invoke("text").should("have.length.greaterThan", 20);
      cy.get("[data-cy=devam]").click();
    }
  });
});

// K4 · TÜM YOLLAR: 5 ikili karar = 32 yol. Her biri doğru sona varmalı.
describe("K4 · 32 yolun hepsi doğru sona varır", () => {
  for (let maske = 0; maske < 32; maske++) {
    const riskliler = [1, 2, 3, 4, 5].map((k) => Boolean(maske & (1 << (k - 1))));
    const say = riskliler.filter(Boolean).length;
    const yol = riskliler.map((r, i) => (r ? RISKLI_HARF[i + 1] : GUVENLI_HARF[i + 1])).join("");
    it(`yol ${yol} (${say} riskli) → ${beklenenSon(say)}`, () => {
      cy.primerAc();
      cy.girisYap(1, ["backend", "devops", "qa"][maske % 3], ["is", "staj", "merak"][maske % 3]);
      riskliler.forEach((r, i) => cy.karar(i + 1, r));
      cy.get("[data-cy=son]").should("have.attr", "data-son", beklenenSon(say));
      cy.get("[data-cy=son-baslik]").should("be.visible");
      cy.get("[data-cy=yeniden]").click();
      cy.get("[data-cy=giris]");
    });
  }
});
