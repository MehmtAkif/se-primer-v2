// DEMO VİDEOSU (60–90 sn): aynı sahnede (Karar 2 · Test) aynı riskli seçimi yapan iki oyuncu,
// modelin iki farklı kararı. Süreler GERÇEK zamanlıdır (cy.clock yok); model tarayıcıda gerçekten çalışır.
// Çalıştırma: npm run demo  →  cypress/videos/demo.cy.js.mp4
// Video kaydını Cypress ile alma fikri: aynı ödevi yapan arkadaşımızın reposu (ebubekirkarakurt/se-primer-v2).

function altyazi(metin) {
  cy.document().then((doc) => {
    let e = doc.getElementById("demo-altyazi");
    if (!e) {
      e = doc.createElement("div");
      e.id = "demo-altyazi";
      e.style.cssText =
        "position:fixed;left:0;right:0;bottom:0;z-index:9999;padding:10px 14px;background:#1f5fbf;" +
        "color:#fff;font:600 15px/1.35 system-ui,sans-serif;text-align:center;box-shadow:0 -2px 8px #0004";
      doc.body.append(e);
    }
    e.textContent = metin;
  });
}

// Altyazıya modelin son kararını yaz (footer'daki son-p değerinden)
function modelKarariniGoster(onEk) {
  cy.get("[data-cy=son-p]").invoke("text").then((p) => {
    const sayi = Number(p);
    altyazi(`${onEk} → model p(kötü son) = ${sayi.toFixed(2)} ${sayi >= 0.5 ? "≥ 0.50 → MÜDAHALE" : "< 0.50 → müdahale yok"}`);
  });
}

function oyunuAc(baslik) {
  cy.visit("/");
  cy.get("body[data-hazir=1]", { timeout: 30000 });
  altyazi(baslik);
  cy.wait(2500);
  cy.get("[data-cy=giris-seviye-2]").click(); // ikisi de "Deneyimliyim" → 60 sn süre baskısı
  cy.wait(500);
  cy.get("[data-cy=giris-rol-backend]").click();
  cy.wait(500);
  cy.get("[data-cy=giris-hedef-is]").click();
  cy.wait(500);
  cy.get("[data-cy=basla]").click();
  // Sahne 1: ikisi de hızlı ve güvenli → model sessiz
  cy.get("[data-cy=sahne][data-sahne=1]");
  cy.wait(2000);
  cy.get("[data-cy=secenek-A]").click();
  cy.wait(1000);
  cy.get("[data-cy=onayla]").click();
  cy.get("[data-cy=sonuc]");
  cy.wait(1500);
  cy.get("[data-cy=devam]").click();
  cy.get("[data-cy=sahne][data-sahne=2]");
}

describe("SE Primer v2 demo", () => {
  it("aynı sahne, aynı riskli seçim, iki farklı oyuncu → iki farklı model kararı", () => {
    // ---------------------------------------------------------------- Oyuncu 1: kararlı
    oyunuAc("Oyuncu 1 · Deneyimli, kararlı · Karar 2'ye geliyor");
    altyazi("Oyuncu 1 · Karar 2 (Test): 3 sn'de seçiyor, fikir değiştirmiyor");
    cy.wait(3000);
    cy.get("[data-cy=secenek-A]").click(); // A = riskli: "Hemen yayına al"
    cy.wait(3000);
    cy.get("[data-cy=onayla]").click();
    cy.get("[data-cy=sonuc]");
    modelKarariniGoster("Oyuncu 1 · riskli seçim, 6 sn, 0 değiştirme");
    cy.wait(4000);
    cy.get("[data-cy=devam]").click();
    cy.get("[data-cy=sahne][data-sahne=3]");
    cy.get("[data-cy=mentor]").should("not.exist");
    cy.get("[data-cy=sayac]").should("be.visible");
    altyazi("Oyuncu 1 · Karar 3: mentor YOK, 60 sn sayaç devam ediyor (v1 akışı)");
    cy.wait(4500);

    // ---------------------------------------------------------------- Oyuncu 2: tereddütlü
    oyunuAc("Oyuncu 2 · Aynı profil, aynı sahne · ama bocalıyor");
    altyazi("Oyuncu 2 · Karar 2 (Test): bekliyor…");
    cy.wait(6000);
    cy.get("[data-cy=secenek-B]").click();
    altyazi("Oyuncu 2 · B'yi seçti… fikir değiştiriyor (1)");
    cy.wait(8000);
    cy.get("[data-cy=secenek-A]").click();
    altyazi("Oyuncu 2 · A… emin değil (2)");
    cy.wait(8000);
    cy.get("[data-cy=secenek-B]").click();
    altyazi("Oyuncu 2 · tekrar B… (3)");
    cy.wait(8000);
    cy.get("[data-cy=secenek-A]").click();
    altyazi("Oyuncu 2 · sonunda riskli A'yı onaylıyor — Oyuncu 1 ile AYNI seçim");
    cy.wait(2000);
    cy.get("[data-cy=onayla]").click();
    cy.get("[data-cy=sonuc]");
    modelKarariniGoster("Oyuncu 2 · aynı riskli seçim, ~32 sn, 3 değiştirme");
    cy.get("[data-cy=derin]").should("be.visible");
    cy.wait(4500);
    cy.get("[data-cy=devam]").click();
    cy.get("[data-cy=sahne][data-sahne=3]");
    cy.get("[data-cy=mentor]").should("be.visible");
    cy.get("[data-cy=sayac]").should("not.exist");
    altyazi("Oyuncu 2 · Karar 3: Mentor Deniz araya girdi, süre baskısı KALKTI, geri alma hakkı var");
    cy.wait(5000);
    cy.get("[data-cy=geri-al]").scrollIntoView();
    cy.wait(1500);
  });
});
