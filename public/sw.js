// Only the unsubmitted share lives locally. Never put its contents in a URL.
async function receiveShare(request) {
  const redirect = (hash) =>
    Response.redirect(new URL("/capture#" + hash, self.location.origin), 303);
  try {
    if (Number(request.headers.get("content-length")) > 26 * 1024 * 1024)
      return redirect("invalid");
    const form = await request.formData();
    const files = form
      .getAll("image")
      .filter((f) => f instanceof File && f.size);

    const parts = ["title", "text", "url"]
      .map((key) => String(form.get(key) || "").trim())
      .filter(Boolean);
    const text = [...new Set(parts)].join("\n");
    if (
      (!text && !files.length) ||
      text.length > 20000 ||
      files.length > 5 ||
      files.reduce((sum, f) => sum + f.size, 0) > 25 * 1024 * 1024 ||
      files.some(
        (file) =>
          !/^image\/(jpeg|png|webp|bmp)$/.test(file.type) ||
          file.size > 10 * 1024 * 1024,
      )
    )
      return redirect("invalid");
    const id = crypto.randomUUID();
    await new Promise((resolve, reject) => {
      const db = indexedDB.open("garden-shares", 1);
      db.onupgradeneeded = () => db.result.createObjectStore("drafts");
      db.onerror = () => reject(db.error);
      db.onsuccess = () => {
        const tx = db.result.transaction("drafts", "readwrite");
        const store = tx.objectStore("drafts");

        const cursor = store.openCursor();
        cursor.onsuccess = () => {
          const row = cursor.result;
          if (row) {
            if (row.value.expires < Date.now()) row.delete();
            row.continue();
          }
        };
        store.add({ files, text, expires: Date.now() + 86400000 }, id);
        tx.oncomplete = () => {
          db.result.close();
          resolve();
        };
        tx.onabort = () => reject(tx.error);
      };
    });
    return redirect(id);
  } catch {
    return redirect("invalid");
  }
}
// Network-only. Let waiting versions activate naturally after all old tabs close.
// Never cache pages, tokens, images, notes, or API responses.
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    url.origin === self.location.origin &&
    url.pathname === "/share" &&
    event.request.method === "POST"
  ) {
    event.respondWith(receiveShare(event.request));
    return;
  }
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request, { cache: "no-store" }).catch(
        () =>
          new Response(
            '<meta name="viewport" content="width=device-width"><title>Thought Garden</title><p>Reconnect to open your garden.</p><button onclick="location.reload()">Retry</button>',
            {
              headers: {
                "Content-Type": "text/html; charset=utf-8",
                "Cache-Control": "no-store",
              },
            },
          ),
      ),
    );
  }
});
