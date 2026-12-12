const http = require('http');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Drizzle migrations are imported as .sql files (inlined by babel-plugin-inline-import).
config.resolver.sourceExts.push('sql');

// expo-sqlite on web runs wa-sqlite (WebAssembly) in a worker and needs SharedArrayBuffer,
// which only exists on cross-origin isolated pages (COOP + COEP headers).
config.resolver.assetExts.push('wasm');

// The documented `server.enhanceMiddleware` hook only wraps Metro's own middleware. In Expo SDK 58
// the web HTML page is served earlier in the dev server's stack, so it never gets the headers.
// Add them to every dev server response instead. Production hosting must set the same headers.
const CROSS_ORIGIN_ISOLATION = {
  'Cross-Origin-Embedder-Policy': 'credentialless',
  'Cross-Origin-Opener-Policy': 'same-origin',
};
if (!http.ServerResponse.prototype.__zabaIsolationPatched) {
  const writeHead = http.ServerResponse.prototype.writeHead;
  http.ServerResponse.prototype.writeHead = function (...args) {
    if (!this.headersSent) {
      for (const [name, value] of Object.entries(CROSS_ORIGIN_ISOLATION)) {
        if (!this.hasHeader(name)) this.setHeader(name, value);
      }
    }
    return writeHead.apply(this, args);
  };
  http.ServerResponse.prototype.__zabaIsolationPatched = true;
}

module.exports = config;
