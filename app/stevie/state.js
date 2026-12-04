(function () {
  'use strict';
  var S = window.Stevie = {};
  var key = 'stevietvos.preferences';
  var version = 3;
  function array(value, pattern, limit) {
    return Array.isArray(value) ? value.filter(function (item, index) {
      return typeof item === 'string' && pattern.test(item) && value.indexOf(item) === index;
    }).slice(0, limit) : [];
  }
  function port(value) {
    return typeof value === 'number' && value >= 0 && value <= 99 && value % 1 === 0 ? value : null;
  }
  function normalise(value) {
    value = value && typeof value === 'object' ? value : {};
    var aliases = value.aliases || {};
    var result = {
      layout: value.layout === 'compact' ? 'compact' : 'gallery',
      motion: value.motion === 'reduced' ? 'reduced' : 'system',
      contrast: value.contrast === true,
      clock: value.clock !== false,
      startup: value.startup === true,
      lastInput: port(value.lastInput),
      resumeInput: value.resumeInput === true,
      aliases: {}, inputIcons: {},
      memoryBackdrop: value.memoryBackdrop === true,
      sportsEnabled: value.sportsEnabled === true,
      inputPins: array(value.inputPins, /^\d{1,2}$/, 16),
      dock: array(value.dock, /^[a-z0-9_.-]{1,100}$/i, 8),
      dockConfigured: value.dockConfigured === true,
      favourites: array(value.favourites, /^[a-z0-9-]{1,64}$/i, 100),
      museum: value.museum === true,
      matte: value.matte === true,
      artworkMode: ['automatic', 'matte', 'fill'].indexOf(value.artworkMode) >= 0 ? value.artworkMode :
        value.matte === true ? 'matte' : 'automatic',
      crop: ['center', 'top', 'bottom', 'fit'].indexOf(value.crop) >= 0 ? value.crop : 'center',
      rotationMode: ['collection', 'favourites'].indexOf(value.rotationMode) >= 0 ? value.rotationMode : 'collection',
      briefing: value.briefing !== false,
      retainPhotos: value.retainPhotos === true,
      ambientVolume: [15, 30, 45].indexOf(value.ambientVolume) >= 0 ? value.ambientVolume : 15,
      calendarFeeds: value.calendarFeeds === true,
      sportsLive: value.sportsLive === true,
      cacheQuota: [8, 16, 32, 64].indexOf(value.cacheQuota) >= 0 ? value.cacheQuota : 16,
      redact: value.redact !== false,
      weatherLocation: typeof value.weatherLocation === 'string' && /^-?[\d.]+,-?[\d.]+$/.test(value.weatherLocation) ?
        value.weatherLocation.slice(0, 24) : '',
      sportTeam: typeof value.sportTeam === 'string' ? value.sportTeam.trim().slice(0, 60) : '',
      showGolf: value.showGolf !== false,
      reminders: array(value.reminders, /^[^\x00-\x1f]{1,80}$/, 16),
      artHistory: array(value.artHistory, /^[a-z0-9-]{1,64}$/i, 40),
      rotation: null
    };
    var rotation = value.rotation;
    if (rotation && typeof rotation.at === 'number' && isFinite(rotation.at) &&
      typeof rotation.slot === 'string' && typeof rotation.id === 'string') {
      result.rotation = {at: rotation.at, slot: rotation.slot.slice(0, 20), id: rotation.id.slice(0, 64),
        history: array(rotation.history, /^[a-z0-9-]{1,64}$/i, 24)};
    }
    Object.keys(value.inputIcons || {}).forEach(function (id) {
      var icon = value.inputIcons[id];
      if (/^\d{1,2}$/.test(id) && ['hdmi', 'console', 'player'].indexOf(icon) >= 0) result.inputIcons[id] = icon;
    });
    Object.keys(aliases).forEach(function (id) {
      if (/^\d{1,2}$/.test(id) && typeof aliases[id] === 'string') {
        var label = aliases[id].trim().slice(0, 24);
        if (label) result.aliases[id] = label;
      }
    });
    return result;
  }
  function store(storage) {
    var data = normalise(), problem = '', readOnly = false;
    try {
      var raw = storage().getItem(key);
      if (raw !== null) {
        var saved = JSON.parse(raw);
        if (saved && typeof saved.version === 'number' && saved.version > version) {
          readOnly = true;
          problem = 'Preferences use a newer version. Reset to save changes on this version.';
        } else if (saved && (saved.version === 1 || saved.version === 2 || saved.version === 3)) {
          data = normalise(saved.data);
        } else if (saved && (saved.version === 0 || !Object.prototype.hasOwnProperty.call(saved, 'version'))) {
          var old = saved.version === 0 ? saved.data || {} : saved;
          data = normalise(old);
          if (!data.clock || old.showClock === false) data.clock = false;
        } else {
          problem = 'Preferences could not be read. Defaults are in use.';
        }
      }
    } catch (error) { problem = 'Preferences could not be read. Defaults are in use.'; }
    return {
      get: function () { return normalise(data); },
      problem: function () { return problem; },
      update: function (changes) {
        if (readOnly) return false;
        var next = normalise(data);
        Object.keys(changes).forEach(function (field) { next[field] = changes[field]; });
        next = normalise(next);
        try {
          storage().setItem(key, JSON.stringify({version: version, data: next}));
          problem = '';
          data = next;
          return true;
        } catch (error) {
          problem = 'Could not save preferences. Previous settings are still in use.';
          return false;
        }
      },
      reset: function () {
        try {
          storage().removeItem(key);
          data = normalise();
          problem = '';
          readOnly = false;
          return true;
        } catch (error) {
          problem = 'Could not reset preferences. Previous settings are still in use.';
          return false;
        }
      }
    };
  }
  S.state = { key: key, create: store };
}());
