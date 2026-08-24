// Duka — registers the service worker so the app shell can be installed
// and reused on a flaky connection. Silently no-ops if unsupported.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Older browsers or file:// testing without a real server — safe to ignore.
    });
  });
}
