const { defineConfig } = require("cypress");

module.exports = defineConfig({
  e2e: {
    baseUrl: "http://localhost:8080",
    specPattern: "cypress/e2e/**/*.cy.js",
    supportFile: "cypress/support/e2e.js",
    viewportWidth: 390,   // telefon genişliği
    viewportHeight: 844,
    defaultCommandTimeout: 15000, // model ilk yüklemede HF/CDN'den iner
    video: false,
    screenshotOnRunFailure: true,
  },
});
