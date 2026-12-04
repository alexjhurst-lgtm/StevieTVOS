(function () {
  'use strict';
  function label(value, limit) { return typeof value === 'string' ? value.trim().slice(0, limit) : ''; }
  function coords(value) {
    var parts = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(value || '');
    if (!parts || Math.abs(+parts[1]) > 90 || Math.abs(+parts[2]) > 180) return null;
    return {lat: Math.round(+parts[1] * 10) / 10, lon: Math.round(+parts[2] * 10) / 10};
  }
  function datetime(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return null;
    var ms = Date.parse(value);
    return isFinite(ms) ? ms : null;
  }
  function localTime(value) {
    return new Date(value).toLocaleString(undefined, {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'});
  }
  function calendarTime(value, zone) {
    var match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(value || '');
    if (!match) return null;
    var fields = [+match[1], +match[2], +match[3], +(match[4] || 0), +(match[5] || 0), +(match[6] || 0)];
    if (fields[1] < 1 || fields[1] > 12 || fields[2] < 1 || fields[2] > 31 || fields[3] > 23 || fields[4] > 59 || fields[5] > 59) return null;
    var utcValue = Date.UTC(fields[0], fields[1] - 1, fields[2], fields[3], fields[4], fields[5]);
    var asDate = new Date(utcValue);
    if (asDate.getUTCMonth() !== fields[1] - 1 || asDate.getUTCDate() !== fields[2]) return null;
    if (match[7]) return utcValue;
    if (!zone) return new Date(fields[0], fields[1] - 1, fields[2], fields[3], fields[4], fields[5]).getTime();
    try {
      var formatter = new window.Intl.DateTimeFormat('en-GB', {
        timeZone: zone, year: 'numeric', month: 'numeric', day: 'numeric',
        hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23'
      });
      var estimate = utcValue;
      function difference(at) {
        var parts = {};
        formatter.formatToParts(at).forEach(function (part) { parts[part.type] = Number(part.value); });
        return utcValue - Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour % 24, parts.minute, parts.second);
      }
      estimate += difference(estimate);
      estimate += difference(estimate);
      return difference(estimate) ? null : estimate;
    } catch (error) { return null; }
  }
  function calendar(text) {
    if (text.indexOf('BEGIN:VCALENDAR') < 0) throw new Error('Choose an iCalendar .ics export.');
    var entries = [], current;
    text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/).forEach(function (line) {
      if (line === 'BEGIN:VEVENT') current = {title: '', at: null, allDay: false, depth: 0};
      else if (line === 'END:VEVENT') {
        if (current && current.at !== null && current.title && entries.length < 200) entries.push(current);
        current = null;
      } else if (current) {
        if (line.indexOf('BEGIN:') === 0) { current.depth += 1; return; }
        if (line.indexOf('END:') === 0) { current.depth = Math.max(0, current.depth - 1); return; }
        if (current.depth) return;
        var match = /^([^:]+):(.*)$/.exec(line);
        if (!match) return;
        if (/^SUMMARY(?:;|$)/.test(match[1])) current.title = label(match[2].replace(/\\([,;\\])/g, '$1').replace(/\\n/ig, ' '), 100);
        if (/^DTSTART(?:;|$)/.test(match[1])) {
          var zone = /(?:^|;)TZID=([^;]+)/.exec(match[1]);
          current.at = calendarTime(match[2], zone && zone[1]);
          current.allDay = /^\d{8}$/.test(match[2]);
        }
      }
    });
    return entries.sort(function (a, b) { return a.at - b.at; });
  }
  function sports(text) {
    var data = JSON.parse(text);
    if (data.version !== 1 || !label(data.source, 90) || !Array.isArray(data.events) ||
      datetime(data.updatedAt) === null) throw new Error('Use the documented sports feed format.');
    var seen = Object.create(null);
    var events = data.events.slice(0, 300).map(function (event) {
      if (!event || !['team', 'golf'].some(function (kind) { return kind === event.kind; })) return null;
      var at = datetime(event.startsAt), id = label(event.id, 60), title = label(event.title, 110);
      if (!id || seen[id] || at === null || !title) return null;
      seen[id] = true;
      return {id: id, at: at, kind: event.kind, title: title, team: label(event.team, 60),
        score: label(event.score, 70), status: label(event.status, 32)};
    }).filter(Boolean).sort(function (a, b) { return a.at - b.at; });
    return {source: label(data.source, 90), updatedAt: data.updatedAt, events: events};
  }
  function weatherDescription(code) {
    if (code === 0) return 'Clear';
    if (code < 4) return 'Cloud cover';
    if (code < 50) return 'Fog';
    if (code < 60) return 'Drizzle';
    if (code < 70 || code >= 80 && code < 85) return 'Rain';
    if (code < 80 || code < 90 && code >= 85) return 'Snow';
    return 'Thunderstorms';
  }
  function create(request, bridge) {
    var agenda = null, fixtures = null, photos = [], weather = null, pending = null, generation = 0;
    function release() {
      photos.forEach(function (photo) { window.URL.revokeObjectURL(photo.image); });
      photos = [];
    }
    function importPhotos(files, album) {
      var accepted = [], bytes = 0;
      Array.prototype.slice.call(files, 0, 40).forEach(function (file, index) {
        if (!/^image\/(?:jpeg|png|webp)$/.test(file.type) || file.size > 8 * 1048576 ||
          file.size <= 0 || bytes + file.size > 32 * 1048576) return;
        bytes += file.size;
        var url = window.URL.createObjectURL(file);
        accepted.push({id: 'memory-' + index, title: label(file.name.replace(/\.[^.]+$/, ''), 65),
          image: url, thumbnail: url, album: label(album, 32) || 'Local import', at: file.lastModified, rights: 'Your local photo'});
      });
      if (!accepted.length) throw new Error('Choose JPEG, PNG or WebP photos within the import limits.');
      release();
      photos = accepted;
      return photos.length;
    }
    function forecast(location, online) {
      var key = location.lat + ',' + location.lon, now = Date.now();
      function snapshot() { return weather && weather.key === key && now - weather.at < 86400000 ? weather : null; }
      if (!online || (snapshot() && now - weather.at <= 30 * 60000)) return Promise.resolve(snapshot());
      if (pending && pending.key === key) return pending.promise;
      var stamp = generation;
      var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + location.lat + '&longitude=' + location.lon +
        '&current=temperature_2m,weather_code&timezone=auto';
      var promise = request(url, 'json', {maximum: 100000}).then(function (payload) {
        var current = payload && payload.current;
        if (!current || typeof current.temperature_2m !== 'number' || typeof current.weather_code !== 'number') throw new Error('Invalid forecast');
        if (stamp !== generation) return null;
        weather = {key: key, at: now, updatedAt: new Date(now).toISOString(),
          description: Math.round(current.temperature_2m) + ' °C · ' + weatherDescription(current.weather_code)};
        return weather;
      }).catch(snapshot).then(function (result) {
        if (pending && pending.promise === promise) pending = null;
        return result;
      });
      pending = {key: key, promise: promise};
      return promise;
    }
    function response(status, sections, rows, message, updatedAt, photos) {
      return {status: status, data: {sections: sections, rows: rows, photos: photos}, message: message, updatedAt: updatedAt || null};
    }
    function today(prefs, online) {
      var location = coords(prefs.weatherLocation);
      var fetch = location ? forecast(location, online) : Promise.resolve(null);
      return fetch.then(function (current) {
        var dayStart = new Date();
        dayStart.setHours(0, 0, 0, 0);
        var events = agenda && agenda.events.filter(function (event) { return event.at >= dayStart.getTime(); });
        var rows = {Calendar: (events || []).slice(0, 12).map(function (event) {
          return {title: prefs.redact ? 'Busy' : event.title, detail: event.allDay ? new Date(event.at).toLocaleDateString() + ' · All day' : localTime(event.at)};
        }), Reminders: prefs.reminders.map(function (reminder) { return {title: prefs.redact ? 'Private reminder' : reminder, detail: 'Local reminder'}; })};
        var sections = {
          Weather: current ? current.description + ' · Open-Meteo (CC BY 4.0)' :
            location ? (online ? 'Forecast unavailable. Refresh to retry.' : 'Offline · no saved forecast for this location.') : 'Opt in with approximate coordinates',
          Calendar: agenda ? rows.Calendar.length + ' upcoming · imported calendar' : 'Import an authorised calendar export',
          Reminders: rows.Reminders.length + ' local reminders',
          Briefing: [current ? current.description : '', events && events.length ? events.length + ' upcoming calendar entries' : '',
            prefs.reminders.length ? prefs.reminders.length + ' reminders' : ''].filter(Boolean).join(' · ') || 'Add weather, calendar or reminders'
        };
        var stale = current && (!online || Date.now() - current.at > 30 * 60000);
        var state = stale ? 'stale' : current || agenda || prefs.reminders.length ? 'ready' : location ?
          (online ? 'error' : 'offline') : 'unavailable';
        return response(state, sections, rows, stale ? 'Saved weather reading · ' + localTime(current.at) :
          'Weather, calendar and reminders stay optional. Imported events are a snapshot.', current ? current.updatedAt : agenda && agenda.at);
      });
    }
    function readSports(prefs) {
      if (!fixtures) return response('unavailable', {}, {}, 'Import a licensed or household-owned schedule. No live feed is configured.');
      var team = prefs.sportTeam.toLowerCase();
      var rows = {Teams: [], Golf: []};
      fixtures.events.forEach(function (event) {
        if (event.kind === 'golf' && !prefs.showGolf || event.kind === 'team' && team &&
          event.team.toLowerCase().split(/[,;]/).map(function (name) { return name.trim(); }).indexOf(team) < 0) return;
        rows[event.kind === 'golf' ? 'Golf' : 'Teams'].push({title: event.title,
          detail: [localTime(event.at), event.status, event.score].filter(Boolean).join(' · ')});
      });
      rows.Teams = rows.Teams.slice(0, 15);
      rows.Golf = rows.Golf.slice(0, 15);
      var stale = Date.now() - Date.parse(fixtures.updatedAt) > 86400000;
      return response(stale ? 'stale' : 'ready', {Teams: rows.Teams.length + ' fixtures', Golf: prefs.showGolf ? rows.Golf.length + ' events' : 'Golf hidden'},
        rows, fixtures.source + ' · imported snapshot · updated ' + localTime(Date.parse(fixtures.updatedAt)), fixtures.updatedAt);
    }
    function memories(prefs, filter) {
      var selected = filter && /^(\d{4})-(\d{2})-(\d{2})$/.exec(filter);
      var now = selected ? new Date(+selected[1], +selected[2] - 1, +selected[3]) : new Date();
      var matching = photos.filter(function (photo) {
        var date = new Date(photo.at);
        return date.getDate() === now.getDate() && date.getMonth() === now.getMonth() && (!selected || date.getFullYear() === now.getFullYear());
      });
      return response(photos.length ? 'ready' : 'unavailable',
        {Albums: photos.length ? photos.length + ' photos · ' + (prefs.redact ? 'Private album' : photos[0].album) : 'Choose an authorised album',
          'On this day': matching.length + ' photos · ' + (selected ? filter : 'file dates')},
        {}, prefs.redact ? 'Photo names are hidden and previews appear only after you open the album.' :
          'Photos remain in this session and appear only after you open the album.', null, {Albums: photos, 'On this day': matching});
    }
    function home() {
      if (!bridge.paired()) return Promise.resolve(response('unavailable', {}, {}, 'Pair the optional bridge to discover allowlisted Home Assistant entities.'));
      return bridge.read('home').then(function (data) {
        var rows = {Lighting: [], Heating: [], Cameras: []};
        (data.entities || []).forEach(function (entity) {
          var section = {light: 'Lighting', climate: 'Heating', camera: 'Cameras'}[entity.kind];
          if (section) rows[section].push({title: label(entity.name, 80), detail: entity.kind === 'camera' ? 'Discovered · preview disabled' : label(entity.state, 40)});
        });
        return response(data.configured ? 'ready' : 'unavailable', {}, rows,
          data.configured ? 'Read-only discovery · Home Assistant' : 'The bridge has no allowlisted Home Assistant entities.',
          data.updatedAt);
      });
    }
    return {
      today: today, sports: readSports, memories: memories, home: home,
      calendar: function (text) { agenda = {events: calendar(text), at: new Date().toISOString()}; return agenda.events.length; },
      fixtures: function (text) { fixtures = sports(text); return fixtures.events.length; },
      photos: importPhotos, disconnect: function (id) {
        if (id === 'today') { agenda = weather = pending = null; generation += 1; }
        if (id === 'sports') fixtures = null;
        if (id === 'memories') release();
      },
      clear: function () { weather = pending = null; generation += 1; }
    };
  }
  Stevie.lifestyle = {create: create, coords: coords, calendar: calendar, sports: sports, datetime: datetime};
}());
