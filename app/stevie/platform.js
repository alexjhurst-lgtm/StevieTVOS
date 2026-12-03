(function () {
  'use strict';
  function simulated(faults) {
    var active = null;
    var apps = [
      {appId: 'demo.cinema', name: 'Cinema', glyph: 'C'},
      {appId: 'demo.music', name: 'Music', glyph: 'M'},
      {appId: 'demo.video', name: 'Video', glyph: 'V'},
      {appId: 'demo.library', name: 'Library', glyph: 'L'}
    ];
    function reply(operation, callback, value) {
      var failed = faults.indexOf(operation) >= 0;
      setTimeout(function () {
        callback(failed ? {message: 'Simulated ' + operation + ' failure. You can retry.'} : null, value);
      }, 100);
      return !failed;
    }
    return {
      mode: 'simulator',
      capabilities: Stevie.capabilities.detect(null),
      apps: function (done) { reply('apps', done, apps.slice()); },
      sources: function (done) {
        reply('sources', done, [1, 2, 3].map(function (number) {
          return {number: number, name: 'HDMI ' + number, connected: number < 3, active: active === number};
        }));
      },
      launchApp: function (id, done) { reply('launch', done); },
      setSource: function (number, done) {
        if (reply('input', done, {number: number})) active = number;
      },
      cancelSource: function () {}
    };
  }
  function create(host, frame) {
    var tv = host.location.protocol === 'file:' && host.tizen;
    if (!tv) {
      var query = host.location.search.match(/[?&]simulateFailure=([a-z,]+)/);
      return simulated(query ? query[1].split(',') : []);
    }
    return {
      mode: 'tizen',
      capabilities: Stevie.capabilities.detect(tv),
      apps: frame.apps, sources: frame.sources, launchApp: frame.launchApp,
      setSource: frame.setSource, cancelSource: frame.cancelSource
    };
  }
  Stevie.platform = {create: create, simulated: simulated};
}());
