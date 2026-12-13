// Load with NODE_OPTIONS=--import=<absolute path> in a disposable QA process.
// Record host and protocol only, with no paths, credentials or headers.
import { channel } from "node:diagnostics_channel";

function report(protocol, host) {
  if (typeof host !== "string" || !host || !/^[\w.:[\]-]+$/.test(host)) return;
  process.stderr.write(`[qa-egress] ${protocol} ${host}\n`);
}

channel("undici:request:create").subscribe(({ request }) => {
  try {
    const target = new URL(request.origin);
    report(target.protocol, target.host);
  } catch {
    // Ignore records that do not identify an HTTP origin.
  }
});

channel("http.client.request.start").subscribe(({ request }) => {
  report(request.protocol, request.host);
});

channel("net.client.socket").subscribe(({ socket }) => {
  socket.once("connect", () => report("tcp:", socket.remoteAddress));
});
