(function () {
  'use strict';
  function create(request) {
    var cache = Stevie.connectedCore.lru(16 * 1048576);
    var pending = Object.create(null), generation = 0, active = 0, queued = [];
    function next() {
      while (active < 3 && queued.length) queued.shift()();
    }
    function clear() {
      generation += 1;
      cache.clear();
      pending = Object.create(null);
      var waiting = queued;
      queued = [];
      waiting.forEach(function (work) { work(); });
    }
    function read(url, online) {
      var known = cache.get(url);
      if (known) return Promise.resolve(known);
      if (online === false) return Promise.reject(new Error('Image is not in the offline cache'));
      if (pending[url]) return pending[url];
      if (queued.length >= 60) return Promise.reject(new Error('Image queue is full'));
      var stamp = generation;
      var job = new Promise(function (resolve, reject) {
        queued.push(function () {
          if (stamp !== generation) { reject(new Error('Image request cancelled')); return; }
          active += 1;
          request(url, 'blob', {maximum: Math.min(cache.limit(), 12 * 1048576)}).then(function (blob) {
            if (stamp !== generation || !blob || !/^image\/(?:jpeg|png|webp)$/i.test(blob.type) ||
              !cache.put(url, blob, blob.size)) throw new Error('Image unavailable within current quota');
            resolve(blob);
          }).catch(reject).then(function () { active -= 1; next(); });
        });
      }).then(function (blob) {
        if (pending[url] === job) delete pending[url];
        return blob;
      }, function (error) {
        if (pending[url] === job) delete pending[url];
        throw error;
      });
      pending[url] = job;
      next();
      return job;
    }
    return {read: read, resize: cache.resize, clear: clear, size: cache.size};
  }
  Stevie.imageCache = {create: create};
}());
