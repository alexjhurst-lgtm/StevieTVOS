(function () {
  'use strict';
  var labels = {
    apps: 'Installed app discovery', launch: 'App launch', inputs: 'HDMI sources',
    startup: 'Native startup', nativeArt: 'Native Art Mode'
  };
  var descriptions = {
    simulated: 'Simulated', api: 'API present · hardware unverified', unavailable: 'Unavailable'
  };
  function detect(tv) {
    if (!tv) return {
      apps: 'simulated', launch: 'simulated', inputs: 'simulated', startup: 'unavailable', nativeArt: 'unavailable'
    };
    var application = tv.application || {};
    var video = tv.tvwindow || {};
    var launch = typeof application.launch === 'function';
    var input = tv.systeminfo && typeof tv.systeminfo.getPropertyValue === 'function' &&
      typeof video.setSource === 'function' && launch;
    return {
      apps: typeof application.getAppsInfo === 'function' ? 'api' : 'unavailable',
      launch: launch ? 'api' : 'unavailable',
      inputs: input ? 'api' : 'unavailable',
      startup: 'unavailable', nativeArt: 'unavailable'
    };
  }
  function list(registry) {
    return Object.keys(labels).map(function (id) {
      return {id: id, label: labels[id], description: descriptions[registry[id]]};
    });
  }
  Stevie.capabilities = {detect: detect, list: list};
}());
