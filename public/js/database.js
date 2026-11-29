/* Kamai Bol: local storage in IndexedDB. Records never leave the device.
 * add() resolves ONLY after the IndexedDB transaction has completed, so the app never
 * reports "saved" before the write is confirmed.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KamaiDB = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DB_NAME = 'kamaibol', STORE = 'transactions', VERSION = 1;
  const isArr = Array.isArray;

  // A stored record is usable only if its shape is sound; anything else is skipped and counted.
  function isValid(r) {
    if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.date || '')) return false;
    if (!isArr(r.incomes) || !isArr(r.bonuses) || !isArr(r.expenses) || !isArr(r.penalties)) return false;
    const okAmt = (x) => x && Number.isFinite(x.amount) && x.amount >= 0;
    return [].concat(r.incomes, r.bonuses, r.expenses, r.penalties).every(okAmt);
  }

  function open(idb) {
    const factory = idb || (typeof indexedDB !== 'undefined' ? indexedDB : null);
    return new Promise((resolve, reject) => {
      if (!factory) return reject(new Error('IndexedDB unavailable'));
      let req;
      try { req = factory.open(DB_NAME, VERSION); } catch (e) { return reject(e); }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const os = db.createObjectStore(STORE, { keyPath: 'id' });
          os.createIndex('date', 'date', { unique: false });
        }
      };
      req.onsuccess = () => resolve(wrap(req.result));
      req.onerror = () => reject(req.error || new Error('open failed'));
      req.onblocked = () => reject(new Error('open blocked'));
    });
  }

  function wrap(db) {
    // Run a write and resolve only on transaction COMPLETE.
    const write = (fn) => new Promise((resolve, reject) => {
      let tx;
      try { tx = db.transaction(STORE, 'readwrite'); fn(tx.objectStore(STORE)); } catch (e) { return reject(e); }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error || new Error('write failed'));
      tx.onabort = () => reject(tx.error || new Error('write aborted'));
    });
    return {
      add: (rec) => write((os) => os.add(rec)),
      addMany: (recs) => write((os) => recs.forEach((r) => os.add(r))),
      clear: () => write((os) => os.clear()),
      removeSamples: () => new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite'), os = tx.objectStore(STORE), req = os.openCursor();
        req.onsuccess = () => { const c = req.result; if (c) { if (c.value && c.value.sample) c.delete(); c.continue(); } };
        tx.oncomplete = () => resolve(true);
        tx.onerror = tx.onabort = () => reject(tx.error || new Error('remove failed'));
      }),
      all: () => new Promise((resolve, reject) => {
        let req;
        try { req = db.transaction(STORE, 'readonly').objectStore(STORE).getAll(); } catch (e) { return reject(e); }
        req.onsuccess = () => {
          const rows = req.result || [];
          const records = rows.filter(isValid);
          resolve({ records, invalid: rows.length - records.length });
        };
        req.onerror = () => reject(req.error || new Error('read failed'));
      }),
      close: () => db.close()
    };
  }

  return { open, isValid, DB_NAME, STORE };
});
