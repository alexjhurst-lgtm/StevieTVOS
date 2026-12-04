(function () {
  'use strict';
  function create(request) {
    var token = '', expires = 0, generation = 0;
    var packaged = window.location.protocol === 'file:';
    var endpoint = packaged ? window.StevieBridgeOrigin || '' : '';
    function available() {
      return packaged ? /^https:\/\/[a-z0-9.-]+(?::[0-9]{1,5})?$/i.test(endpoint) :
        window.location.protocol === 'https:' || /^localhost$|^127\.0\.0\.1$/.test(window.location.hostname);
    }
    function route(name) { return endpoint + '/api/stevie/' + name; }
    function paired() {
      if (token && Date.now() >= expires) { token = ''; expires = 0; }
      return !!token;
    }
    function authenticated(url, type, options) {
      var active = token;
      return request(url, type, options).catch(function (error) {
        if (error.status === 401 && active === token) { token = ''; expires = 0; generation += 1; }
        throw error;
      });
    }
    function read(resource) {
      if (!paired()) return Promise.reject(new Error('Pair first'));
      return authenticated(route(resource), 'json', {headers: {Authorization: 'Bearer ' + token}, maximum: 262144});
    }
    return {
      available: available, paired: paired, read: read,
      homeCommand: function (entity, action) {
        if (!paired()) return Promise.reject(new Error('Pair first'));
        return authenticated(route('home-command'), 'json', {method: 'POST',
          headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'},
          body: JSON.stringify({entity: entity, action: action, confirmed: true}), maximum: 4096});
      },
      pair: function (code) {
        if (!available() || !/^\d{8}$/.test(code)) return Promise.reject(new Error('An eight-digit code is required'));
        var stamp = ++generation;
        return request(route('pair'), 'json', {method: 'POST',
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
        if (previous) request(route('disconnect'), 'json', {method: 'POST', headers: {
          Authorization: 'Bearer ' + previous, 'Content-Type': 'application/json'
        }, body: '{}'}).catch(function () {});
      },
      image: function (url, type, options) {
        if (!paired()) return request(url, type, options);
        return authenticated(route('image') + '?source=' + encodeURIComponent(url), type, {
          headers: {Authorization: 'Bearer ' + token}, maximum: options.maximum
        });
      }
    };
  }
  Stevie.bridgeClient = {create: create};
}());
