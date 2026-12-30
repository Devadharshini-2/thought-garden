// Network-only. Let waiting versions activate naturally after all old tabs close.
// Never cache pages, tokens, images, notes, or API responses.
self.addEventListener("fetch", event => {
  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request, { cache: "no-store" }).catch(() => new Response(
      '<meta name="viewport" content="width=device-width"><title>Thought Garden</title><p>Reconnect to open your garden.</p><a href="/">Retry</a>',
      {headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}}
    )));
  }
});
