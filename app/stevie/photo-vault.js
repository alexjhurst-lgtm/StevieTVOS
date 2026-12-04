(function () {
  'use strict';
  function create(indexedDB) {
    var opening;
    function database() {
      if (!indexedDB) return Promise.reject(new Error('Local photo storage is unavailable'));
      if (opening) return opening;
      opening = new Promise(function (resolve, reject) {
        var request = indexedDB.open('stevietvos-photos', 1);
        request.onupgradeneeded = function () { request.result.createObjectStore('albums'); };
        request.onerror = request.onblocked = function () { reject(new Error('Local photo storage could not be opened')); };
        request.onsuccess = function () {
          var db = request.result;
          db.onversionchange = function () { db.close(); opening = null; };
          resolve(db);
        };
      });
      return opening;
    }
    function transaction(mode, operation) {
      return database().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction('albums', mode), data;
          var action = operation(tx.objectStore('albums'));
          action.onsuccess = function () { data = action.result; };
          tx.oncomplete = function () { resolve(data); };
          tx.onerror = tx.onabort = function () { reject(new Error('Local photo storage operation failed')); };
        });
      });
    }
    return {
      read: function () { return transaction('readonly', function (table) { return table.get('photos'); }); },
      write: function (photos) { return transaction('readwrite', function (table) { return table.put(photos, 'photos'); }); },
      clear: function () { return transaction('readwrite', function (table) { return table.delete('photos'); }); }
    };
  }
  Stevie.photoVault = {create: create};
}());
