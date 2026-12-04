(function () {
  'use strict';
  function timed(work, milliseconds) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () { reject(new Error('Request timed out')); }, milliseconds);
      Promise.resolve().then(work).then(function (value) {
        clearTimeout(timer);
        resolve(value);
      }, function (error) {
        clearTimeout(timer);
        reject(error);
      });
    });
  }
  function request(url, type, options) {
    options = options || {};
    // XHR remains available on the supported Tizen web runtime.
    return new Promise(function (resolve, reject) {
      var xhr = new window.XMLHttpRequest();
      xhr.open(options.method || 'GET', url, true);
      xhr.responseType = type;
      xhr.timeout = 8000;
      Object.keys(options.headers || {}).forEach(function (name) {
        xhr.setRequestHeader(name, options.headers[name]);
      });
      xhr.onload = function () {
        if (xhr.status < 200 || xhr.status > 299) {
          var error = new Error('HTTP ' + xhr.status);
          error.status = xhr.status;
          reject(error);
          return;
        }
        resolve(xhr.response);
      };
      xhr.onerror = xhr.ontimeout = function () { reject(new Error('The source did not respond')); };
      if (options.maximum) xhr.onprogress = function (event) {
        if (event.loaded > options.maximum || event.lengthComputable && event.total > options.maximum) {
          xhr.abort();
          reject(new Error('The source exceeded its size limit'));
        }
      };
      xhr.send(options.body || null);
    });
  }
  function lru(limit, release) {
    var records = Object.create(null), order = [], bytes = 0;
    function remove(key) {
      var entry = records[key];
      if (!entry) return;
      delete records[key];
      order.splice(order.indexOf(key), 1);
      bytes -= entry.bytes;
      if (release) release(entry.value);
    }
    function trim() { while (bytes > limit && order.length) remove(order[0]); }
    return {
      get: function (key) {
        var entry = records[key];
        if (!entry) return null;
        order.splice(order.indexOf(key), 1);
        order.push(key);
        return entry.value;
      },
      put: function (key, value, size) {
        if (typeof size !== 'number' || !isFinite(size) || size <= 0 || size > limit) return false;
        remove(key);
        records[key] = {value: value, bytes: size};
        order.push(key);
        bytes += size;
        trim();
        return true;
      },
      resize: function (size) { limit = size; trim(); },
      clear: function () { order.slice().forEach(remove); },
      size: function () { return bytes; },
      limit: function () { return limit; }
    };
  }
  var fourHours = 4 * 60 * 60 * 1000;
  function slot(time) {
    var date = new Date(time);
    return [date.getFullYear(), date.getMonth() + 1, date.getDate(), Math.floor(date.getHours() / 4)].join('-');
  }
  function rotation(now, previous, items, foreground) {
    if (!foreground || !items.length) return null;
    var currentSlot = slot(now);
    previous = previous || {};
    var valid = typeof previous.at === 'number' && previous.at <= now && now - previous.at < 30 * 86400000;
    // A skipped local hour shortens one wall-clock interval. Repeated hours
    // still need a new slot and at least four elapsed hours.
    var skipped = valid ? Math.max(0, new Date(previous.at).getTimezoneOffset() - new Date(now).getTimezoneOffset()) : 0;
    var minimum = fourHours - Math.min(60, skipped) * 60000;
    if (valid && (previous.slot === currentSlot || now - previous.at < minimum)) return null;
    var history = valid && Array.isArray(previous.history) ? previous.history : [];
    var current = previous.id;
    var candidates = items.filter(function (item) { return item.id !== current && history.indexOf(item.id) < 0; });
    if (!candidates.length) candidates = items.filter(function (item) { return item.id !== current; });
    if (!candidates.length) return null;
    var hour = new Date(now).getHours(), dark = hour < 8 || hour >= 20;
    var preferred = candidates.filter(function (item) { return item.tone === (dark ? 'dark' : 'light'); });
    if (preferred.length) candidates = preferred;
    return {
      item: candidates[0],
      state: {at: now, slot: currentSlot, id: candidates[0].id, history: [candidates[0].id].concat(history).slice(0, 24)}
    };
  }
  // The target has no verified public upload/select/readback transport. A future
  // transport must supply each operation and an independent viewing-state guard.
  function art(transport, viewing, clock, timeout) {
    var jobs = Object.create(null), failures = Object.create(null), uploaded = Object.create(null), busy = false;
    timeout = timeout || 8000;
    function supported() {
      return transport && ['upload', 'select', 'readback'].every(function (name) {
        return typeof transport[name] === 'function';
      });
    }
    function publish(item) {
      var id = item && item.id;
      if (!id) return Promise.resolve({status: 'error', message: 'Artwork identifier is required'});
      if (!supported()) return Promise.resolve({status: 'unsupported'});
      if (viewing() !== 'idle') return Promise.resolve({status: 'busy'});
      if (jobs[id]) return jobs[id];
      if (busy) return Promise.resolve({status: 'busy'});
      if (failures[id] && clock() < failures[id].retryAt) return Promise.resolve({status: 'backoff', retryAt: failures[id].retryAt});
      busy = true;
      function guarded(work) {
        if (viewing() !== 'idle') throw {code: 'busy'};
        return timed(work, timeout);
      }
      var task = Promise.resolve().then(function () {
        return uploaded[id] || guarded(function () { return transport.upload(item, id); });
      }).then(function (nativeId) {
        if (!nativeId) throw new Error('Missing native artwork identifier');
        uploaded[id] = nativeId;
        return guarded(function () { return transport.select(nativeId); }).then(function () {
          return guarded(function () { return transport.readback(); });
        }).then(function (selected) {
          if (selected !== nativeId) throw new Error('Native selection could not be verified');
          delete failures[id];
          return {status: 'ready', nativeId: nativeId};
        });
      }).catch(function (error) {
        if (error && error.code === 'busy') return {status: 'busy'};
        var attempts = (failures[id] ? failures[id].attempts : 0) + 1;
        var retryAt = clock() + Math.min(3600000, 30000 * Math.pow(2, attempts - 1));
        failures[id] = {attempts: attempts, retryAt: retryAt};
        return {status: error && error.code === 'storage-full' ? 'storage-full' : 'error', retryAt: retryAt};
      }).then(function (result) { delete jobs[id]; busy = false; return result; });
      jobs[id] = task;
      return task;
    }
    return {capability: supported() ? 'transport configured' : 'unsupported', publish: publish};
  }
  Stevie.connectedCore = {request: request, lru: lru, rotation: rotation, slot: slot, art: art};
}());
