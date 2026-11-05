// Ortak komutlar. Riskli harfler app/hikaye.js ile aynı olmalı.
export const RISKLI_HARF = { 1: "B", 2: "A", 3: "B", 4: "A", 5: "B" };
export const GUVENLI_HARF = { 1: "A", 2: "B", 3: "A", 4: "B", 5: "A" };

// Sayfayı aç, model yüklemesinin bitmesini bekle (body[data-hazir=1]).
Cypress.Commands.add("primerAc", (yol = "/") => {
  cy.visit(yol);
  cy.get("body[data-hazir=1]", { timeout: 40000 }); // HF 15 sn + yerel yedek
});

Cypress.Commands.add("girisYap", (seviye = 1, rol = "backend", hedef = "is") => {
  cy.get(`[data-cy=giris-seviye-${seviye}]`).click();
  cy.get(`[data-cy=giris-rol-${rol}]`).click();
  cy.get(`[data-cy=giris-hedef-${hedef}]`).click();
  cy.get("[data-cy=basla]").should("be.enabled").click();
});

// Bir sahnede kararı ver (riskli: true/false) ve sonuç ekranını geç.
Cypress.Commands.add("karar", (sahneNo, riskli) => {
  const harf = riskli ? RISKLI_HARF[sahneNo] : GUVENLI_HARF[sahneNo];
  cy.get(`[data-cy=sahne][data-sahne=${sahneNo}]`);
  cy.get(`[data-cy=secenek-${harf}]`).click();
  cy.get("[data-cy=onayla]").click();
  cy.get("[data-cy=sonuc]");
  cy.get("[data-cy=devam]").click();
});
