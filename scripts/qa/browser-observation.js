// QA-only browser sample. Exposes aggregate observations in a local DOM data attribute.
if (["127.0.0.1", "localhost"].includes(location.hostname)) {
  const snapshot = { lcpMs: null, cls: 0, samplesMs: [] };
  let shiftWindow = null;
  function record() {
    const resources = performance.getEntriesByType("resource");
    const origins = new Set();
    let mediaBytes = 0;
    let videos = 0;
    for (const entry of resources) {
      const url = new URL(entry.name, location.origin);
      origins.add(url.origin);
      if (url.pathname.includes("/api/contest-media/")) {
        if (url.pathname.includes("/video-")) videos++;
        else mediaBytes += entry.encodedBodySize;
      }
    }
    document.documentElement.dataset.qaObservation = JSON.stringify({
      ...snapshot, resources: resources.length, origins: [...origins], mediaBytes, videos,
    });
  }
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) snapshot.lcpMs = Math.round(entry.startTime);
    record();
  }).observe({ type: "largest-contentful-paint", buffered: true });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (entry.hadRecentInput) continue;
      if (!shiftWindow || entry.startTime - shiftWindow.last > 1000 || entry.startTime - shiftWindow.start > 5000) {
        shiftWindow = { start: entry.startTime, last: entry.startTime, value: 0 };
      }
      shiftWindow.last = entry.startTime;
      shiftWindow.value += entry.value;
      snapshot.cls = Math.max(snapshot.cls, shiftWindow.value);
    }
    record();
  }).observe({ type: "layout-shift", buffered: true });
  new PerformanceObserver(record).observe({ type: "resource", buffered: true });
  addEventListener("click", (event) => {
    const control = event.target.closest?.("button");
    const cart = document.querySelector("#pos-order-panel");
    if (!cart || !control || !/Añad|cantid|Quitar/i.test(control.ariaLabel || control.innerText)) return;
    const started = performance.now();
    const observer = new MutationObserver(() => {
      observer.disconnect();
      requestAnimationFrame(() => {
        snapshot.samplesMs.push(Math.round(performance.now() - started));
        record();
      });
    });
    observer.observe(cart, { childList: true, characterData: true, attributes: true, subtree: true });
    setTimeout(() => observer.disconnect(), 1_000);
  }, { capture: true });
  record();
}
