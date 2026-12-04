(function () {
  'use strict';
  function simulated(faults, configured) {
    var active = null;
    var apps = [
      ['netflix', 'Netflix'], ['hbomax', 'HBO Max'], ['disneyplus', 'Disney+'],
      ['primevideo', 'Prime Video'], ['appletv', 'Apple TV'], ['youtube', 'YouTube'],
      ['bbciplayer', 'BBC iPlayer'], ['itvx', 'ITVX']
    ].map(function (entry) { return {appId: 'demo.' + entry[0], name: entry[1], brand: entry[0]}; });
    function reply(operation, callback, value) {
      var failed = faults.indexOf(operation) >= 0;
      setTimeout(function () {
        callback(failed ? {message: 'Simulated ' + operation + ' failure. You can retry.'} : null, value);
      }, 100);
      return !failed;
    }
    return {
      mode: 'simulator', configured: configured === true,
      capabilities: Stevie.capabilities.detect(null),
      apps: function (done) { reply('apps', done, apps.slice()); },
      sources: function (done) {
        reply('sources', done, [1, 2, 3].map(function (number) {
          return {number: number, name: 'HDMI ' + number, connected: number < 3, active: active === number,
            demoName: configured && {2: 'PlayStation 5', 3: 'Media player'}[number],
            demoIcon: configured && {2: 'console', 3: 'player'}[number]};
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
      return simulated(query ? query[1].split(',') : [], /[?&]demo=1(?:&|$)/.test(host.location.search));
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
