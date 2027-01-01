// Large per-film caches share neither the small Web Storage quota nor Jellyfin's own settings.
export function subtitleCache(databaseName: string) {
  let database: Promise<IDBDatabase> | undefined;

  function open() {
    return (database ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(databaseName, 1);
      request.onupgradeneeded = () => request.result.createObjectStore("subtitles");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }));
  }

  async function transact<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => () => T) {
    const db = await open();
    return new Promise<T>((resolve, reject) => {
      const transaction = db.transaction("subtitles", mode);
      const result = run(transaction.objectStore("subtitles"));
      transaction.oncomplete = () => resolve(result());
      transaction.onabort = () => reject(transaction.error);
    });
  }

  return {
    handles: (key: string) => /^(foundSubsFile|secondarySubsCache):/.test(key),
    get(keys: string[]) {
      return transact("readonly", (store) => {
        const reads = keys.map((key) => store.get(key));
        return () => Object.fromEntries(keys.map((key, i) => [key, reads[i].result]));
      });
    },
    update(entries: [string, unknown][]) {
      return transact("readwrite", (store) => {
        for (const [key, value] of entries) {
          if (value === undefined) store.delete(key);
          else store.put(value, key);
        }
        return () => undefined;
      });
    },
  };
}
