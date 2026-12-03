(function () {
  'use strict';
  function create(request) {
    var token = '', expires = 0, generation = 0;
    function available() {
      return window.location.protocol === 'https:' || /^localhost$|^127\.0\.0\.1$/.test(window.location.hostname);
    }
    function paired() { return !!token && Date.now() < expires; }
    function read(resource) {
      if (!paired()) return Promise.reject(new Error('Pair first'));
      return request('/api/stevie/' + resource, 'json', {headers: {Authorization: 'Bearer ' + token}, maximum: 65536});
    }
    return {
      available: available, paired: paired, read: read,
      pair: function (code) {
        if (!available() || !/^\d{8}$/.test(code)) return Promise.reject(new Error('An eight-digit code is required'));
        var stamp = ++generation;
        return request('/api/stevie/pair', 'json', {method: 'POST',
          headers: {'Content-Type': 'application/json'}, body: JSON.stringify({code: code, role: 'screen'}), maximum: 4096
        }).then(function (result) {
          if (stamp !== generation || !result || !/^[\w-]{30,100}$/.test(result.token) || !(result.expires > Date.now())) {
            throw new Error('The bridge did not grant a session');
          }
          token = result.token;
          expires = result.expires;
        });
      },
      disconnect: function () {
        var previous = token;
        token = '';
        expires = 0;
        generation += 1;
        if (previous) request('/api/stevie/disconnect', 'json', {method: 'POST', headers: {
          Authorization: 'Bearer ' + previous, 'Content-Type': 'application/json'
        }, body: '{}'}).catch(function () {});
      },
      image: function (url, type, options) {
        if (!paired()) return request(url, type, options);
        return request('/api/stevie/image?source=' + encodeURIComponent(url), type, {
          headers: {Authorization: 'Bearer ' + token}, maximum: options.maximum
        });
      }
    };
  }
  Stevie.bridgeClient = {create: create};
}());
