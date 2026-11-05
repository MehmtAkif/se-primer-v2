# onnxruntime-web 1.22.0 (değiştirilmemiş kopya)

- Kaynak: npm paketi `onnxruntime-web@1.22.0` → `dist/` (`ort.wasm.min.js` — yalnız WASM paketi, `ort-wasm-simd-threaded.mjs`, `ort-wasm-simd-threaded.wasm`)
- Lisans: MIT, © Microsoft Corporation — https://github.com/microsoft/onnxruntime
- Neden repoda? Oyun yerel ağda (internet olmadan da) oynatılabilsin ve CDN kesintisi modeli kapatmasın.
  Fikir: aynı ödevi yapan arkadaşımızın reposu (`ebubekirkarakurt/se-primer-v2`, `vendor/onnxruntime-web/`).
- Güncellemek: `npm install onnxruntime-web@<sürüm>` → bu üç dosyayı kopyala → `npm test` (parite testi tekrar geçmeli).
