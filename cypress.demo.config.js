// Yalnız demo videosu için: npm run demo
const { defineConfig } = require("cypress");
const temel = require("./cypress.config.js");

// Videoda Cypress'in komut listesi görünmesin, yalnız oyun görünsün.
process.env.NO_COMMAND_LOG = "1";

module.exports = defineConfig({
  ...temel,
  e2e: {
    ...temel.e2e, // ana ayarda e2e.video = false; burada ezmek gerekiyor
    specPattern: "cypress/demo/**/*.cy.js",
    video: true,
    videoCompression: 28,
  },
});
