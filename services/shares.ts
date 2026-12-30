type Draft = {
  file?: File;
  files?: File[];
  text: string;
  owner?: string;
  expires: number;
};
// Bind the random handoff token to the first authenticated recipient, atomically.
export function sharedDraft(id: string, userId: string, remove = false) {
  return new Promise<Draft | undefined>((resolve, reject) => {
    const db = indexedDB.open("garden-shares", 1);
    db.onupgradeneeded = () => db.result.createObjectStore("drafts");
    db.onerror = () => reject(db.error);
    db.onsuccess = () => {
      const tx = db.result.transaction("drafts", "readwrite");
      const store = tx.objectStore("drafts");
      const read = store.get(id);
      let draft: Draft | undefined;
      read.onsuccess = () => {
        const value: Draft | undefined = read.result;
        if (!value || (value.owner && value.owner !== userId)) return;
        if (remove || value.expires < Date.now()) {
          store.delete(id);
          return;
        }
        draft = { ...value, owner: userId };
        if (!value.owner) store.put(draft, id);
      };
      tx.oncomplete = () => {
        db.result.close();
        resolve(draft);
      };
      tx.onabort = () => reject(tx.error);
    };
  });
}
