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
      if (line === 'BEGIN:VEVENT') current = {title: '', at: null, allDay: false, recurring: false, depth: 0};
      else if (line === 'END:VEVENT') {
        if (current && current.at !== null && current.title && entries.length < 200) entries.push(current);
        current = null;
      } else if (current) {
        if (line.indexOf('BEGIN:') === 0) { current.depth += 1; return; }
        if (line.indexOf('END:') === 0) { current.depth = Math.max(0, current.depth - 1); return; }
        if (current.depth) return;
        var match = /^([^:]+):(.*)$/.exec(line);
        if (!match) return;
        if (/^(RRULE|RDATE|RECURRENCE-ID)(?:;|$)/.test(match[1])) current.recurring = true;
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
  function number(value) { return typeof value === 'number' && isFinite(value) ? Math.round(value) : null; }
  function weatherModel(payload) {
    var current = payload.current || {}, daily = payload.daily || {}, hourly = payload.hourly || {};
    function field(series, key, index) { return number((series[key] || [])[index]); }
    function tick(time) { return typeof time === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(time); }
    function day(time) { return typeof time === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(time); }
    var hour = tick(current.time) ? current.time.slice(0, 13) + ':00' : '';
    var times = Array.isArray(hourly.time) ? hourly.time : [];
    var dayTimes = Array.isArray(daily.time) ? daily.time : [];
    var forecast = dayTimes.slice(0, 5).map(function (date, index) {
      return {date: date, code: field(daily, 'weather_code', index),
        low: field(daily, 'temperature_2m_min', index), high: field(daily, 'temperature_2m_max', index),
        rain: field(daily, 'precipitation_probability_max', index)};
    }).filter(function (entry) { return day(entry.date) && entry.code !== null && entry.low !== null && entry.high !== null; });
    var next = times.slice(0, 120).map(function (time, index) {
      return {time: time, temp: field(hourly, 'temperature_2m', index), code: field(hourly, 'weather_code', index),
        rain: field(hourly, 'precipitation_probability', index), night: field(hourly, 'is_day', index) === 0};
    }).filter(function (entry) { return tick(entry.time) && entry.time >= hour && entry.temp !== null && entry.code !== null; }).slice(0, 6);
    var today = forecast.find(function (entry) { return entry.date === hour.slice(0, 10); }) || forecast[0] || {};
    return {temp: number(current.temperature_2m), feels: number(current.apparent_temperature),
      wind: number(current.wind_speed_10m), code: number(current.weather_code), night: current.is_day === 0,
      rain: next.length && next[0].rain !== null ? next[0].rain : null, high: today.high, low: today.low,
      hours: next, days: forecast};
  }
  function demoWeather() {
    var current = {temperature_2m: 12, apparent_temperature: 9, wind_speed_10m: 16, weather_code: 2, is_day: 1, time: '2026-12-04T15:00'};
    var hourly = {time: ['15:00','16:00','17:00','18:00','19:00','20:00'].map(function (time) { return '2026-12-04T' + time; }),
      temperature_2m: [12, 11, 10, 9, 9, 8], weather_code: [2, 2, 3, 61, 61, 3],
      precipitation_probability: [20, 25, 35, 65, 55, 30], is_day: [1, 1, 0, 0, 0, 0]};
    var daily = {time: ['2026-12-04','2026-12-05','2026-12-06','2026-12-07','2026-12-08'],
      weather_code: [2,61,3,0,2], temperature_2m_min: [6,8,7,5,4], temperature_2m_max: [13,12,11,10,11],
      precipitation_probability_max: [65,80,35,10,25]};
    var data = weatherModel({current: current, hourly: hourly, daily: daily});
    data.demo = true;
    return {model: data, description: '12 °C · Cloud cover', at: Date.now(), updatedAt: null, days: []};
  }
  function create(request, bridge) {
    var agenda = null, fixtures = null, remoteCalendar = null, remoteSports = null, photos = [], weather = null, pending = null, generation = 0;
    var vault = Stevie.photoVault && Stevie.photoVault.create(window.indexedDB), restored = null;
    var photoEpoch = 0, writes = Promise.resolve();
    function release() {
      photos.forEach(function (photo) { window.URL.revokeObjectURL(photo.image); });
      photos = [];
    }
    function photoModel(record) {
      var url = window.URL.createObjectURL(record.blob);
      return {id: record.id, title: record.title, image: url, thumbnail: url, album: record.album,
        at: record.at, dateSource: record.dateSource || 'File date', rights: 'Your local photo', blob: record.blob};
    }
    function records(items) {
      return items.map(function (photo) {
        return {id: photo.id, title: photo.title, album: photo.album, at: photo.at, dateSource: photo.dateSource, blob: photo.blob};
      });
    }
    function restore(persist) {
      if (!persist || !vault) return Promise.resolve();
      if (!restored) {
        var stamp = photoEpoch;
        restored = vault.read().then(function (saved) {
          if (stamp !== photoEpoch || photos.length || !Array.isArray(saved)) return;
          var total = 0;
          photos = saved.slice(0, 48).filter(function (record) {
            if (!record.blob || !/^image\/(?:jpeg|png|webp)$/.test(record.blob.type)) return false;
            total += record.blob.size;
            return total <= 48 * 1048576;
          }).map(photoModel);
        }).catch(function () {});
      }
      return restored;
    }
    function importPhotos(files, album, persist) {
      return restore(persist).then(function () {
        var name = label(album, 32) || 'Local import';
        var kept = photos.filter(function (photo) { return photo.album !== name; });
        var albumNames = kept.map(function (photo) { return photo.album; }).filter(function (value, index, array) {
          return array.indexOf(value) === index;
        });
        if (albumNames.length >= 4) throw new Error('The four-album limit is reached. Remove an album first.');
        var bytes = kept.reduce(function (sum, photo) { return sum + photo.blob.size; }, 0);
        var accepted = [];
        Array.prototype.slice.call(files, 0, 48 - kept.length).forEach(function (file, index) {
          if (!/^image\/(?:jpeg|png|webp)$/.test(file.type) || file.size > 8 * 1048576 ||
            file.size <= 0 || bytes + file.size > 48 * 1048576) return;
          bytes += file.size;
          accepted.push(photoModel({id: 'memory-' + Date.now() + '-' + index, title: label(file.name.replace(/\.[^.]+$/, ''), 65),
            blob: file, album: name, at: file.lastModified}));
        });
        if (!accepted.length) throw new Error('Choose JPEG, PNG or WebP photos within the local storage limits.');
        var epoch = ++photoEpoch;
        return Promise.all(accepted.map(function (photo) {
          return Stevie.photoDate.read(photo.blob).then(function (capture) {
            if (capture !== null) { photo.at = capture; photo.dateSource = 'Capture date'; }
          });
        })).then(function () {
          if (epoch !== photoEpoch) {
            accepted.forEach(function (photo) { window.URL.revokeObjectURL(photo.image); });
            throw new Error('Album was cleared before the import completed.');
          }
          photos.filter(function (photo) { return photo.album === name; }).forEach(function (photo) {
            window.URL.revokeObjectURL(photo.image);
          });
          photos = kept.concat(accepted);
          return persist && vault ? saveVault(records(photos)).catch(function () {
            throw new Error('Photos opened in this session, but this browser could not persist the album.');
          }) : null;
        }).then(function () { return accepted.length; });
      });
    }
    function saveVault(current) {
      if (!vault) return Promise.resolve();
      var task = writes.then(function () { return vault.write(current); });
      writes = task.catch(function () {});
      return task;
    }
    function removeAlbum(name, persist) {
      photoEpoch += 1;
      var removed = photos.filter(function (photo) { return photo.album === name; });
      removed.forEach(function (photo) { window.URL.revokeObjectURL(photo.image); });
      photos = photos.filter(function (photo) { return photo.album !== name; });
      return persist ? saveVault(records(photos)) : Promise.resolve();
    }
    function clearPhotos() {
      photoEpoch += 1;
      restored = Promise.resolve();
      release();
      if (!vault) return Promise.resolve();
      var task = writes.then(vault.clear);
      writes = task.catch(function () {});
      return task;
    }
    function forecast(location, online) {
      var key = location.lat + ',' + location.lon, now = Date.now();
      function snapshot() { return weather && weather.key === key && now - weather.at < 86400000 ? weather : null; }
      if (!online || (snapshot() && now - weather.at <= 30 * 60000)) return Promise.resolve(snapshot());
      if (pending && pending.key === key) return pending.promise;
      var stamp = generation;
      var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + location.lat + '&longitude=' + location.lon +
        '&current=temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m' +
        '&hourly=temperature_2m,weather_code,precipitation_probability,is_day' +
        '&daily=temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max&forecast_days=5&timezone=auto';
      var promise = request(url, 'json', {maximum: 100000}).then(function (payload) {
        var current = payload && payload.current;
        if (!current || typeof current.temperature_2m !== 'number' || typeof current.weather_code !== 'number') throw new Error('Invalid forecast');
        if (stamp !== generation) return null;
        var daily = payload.daily || {};
        var days = Array.isArray(daily.time) && Array.isArray(daily.temperature_2m_min) &&
          Array.isArray(daily.temperature_2m_max) && Array.isArray(daily.weather_code) ?
          daily.time.slice(0, 5).map(function (time, index) {
            return {title: label(time, 12), detail: weatherDescription(daily.weather_code[index]) + ' · ' +
              Math.round(daily.temperature_2m_min[index]) + '–' + Math.round(daily.temperature_2m_max[index]) + ' °C'};
          }).filter(function (entry) { return entry.title && entry.detail.indexOf('NaN') < 0; }) : [];
        weather = {key: key, at: now, updatedAt: new Date(now).toISOString(), days: days, model: weatherModel(payload),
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
    function today(prefs, online, configuredDemo) {
      var location = coords(prefs.weatherLocation);
      var fetch = location ? forecast(location, online) : Promise.resolve(configuredDemo ? demoWeather() : null);
      var calendarRead = prefs.calendarFeeds && bridge.paired() && online ?
        bridge.read('calendar').then(function (data) {
          if (data.calendar) remoteCalendar = {events: calendar(data.calendar), at: data.updatedAt, stale: data.stale};
        }).catch(function () {}) : Promise.resolve();
      return Promise.all([fetch, calendarRead]).then(function (results) {
        var current = results[0];
        var feed = prefs.calendarFeeds && bridge.paired() ? remoteCalendar : null;
        var active = feed || agenda;
        var dayStart = new Date();
        dayStart.setHours(0, 0, 0, 0);
        var recurring = active && active.events.some(function (event) { return event.recurring; });
        var events = active && active.events.filter(function (event) { return event.at >= dayStart.getTime(); });
        var rows = {Weather: current ? current.days : [], Calendar: (events || []).slice(0, 12).map(function (event) {
          return {title: prefs.redact ? 'Busy' : event.title, detail: event.allDay ? new Date(event.at).toLocaleDateString() + ' · All day' : localTime(event.at)};
        }), Reminders: prefs.reminders.map(function (reminder) { return {title: prefs.redact ? 'Private reminder' : reminder, detail: 'Local reminder'}; })};
        if (configuredDemo && current && current.model.demo) {
          if (!active) rows.Calendar = [{title: 'Household dinner', detail: '18:30'}, {title: 'Film night', detail: '20:00'}];
          if (!prefs.reminders.length) rows.Reminders = [{title: 'Put the recycling out', detail: 'This evening'}];
        }
        var sections = {
          Weather: current ? current.description + (current.model.demo ? ' · Simulated forecast' : ' · Open-Meteo (CC BY 4.0)') :
            location ? (online ? 'Forecast unavailable. Refresh to retry.' : 'Offline · no saved forecast for this location.') : 'Opt in with approximate coordinates',
          Calendar: active ? rows.Calendar.length + ' upcoming · ' + (feed ? 'paired calendar' : 'imported calendar') +
            (recurring ? ' · recurring series are not expanded' : '') :
            prefs.calendarFeeds ? 'Paired calendar unavailable' : 'Import an authorised calendar export',
          Reminders: rows.Reminders.length + ' local reminders',
          Briefing: !prefs.briefing ? 'Daily briefing hidden in Settings' : [current ? current.description : '', events && events.length ? events.length + ' upcoming calendar entries' : '',
            prefs.reminders.length ? prefs.reminders.length + ' reminders' : ''].filter(Boolean).join(' · ') || 'Add weather, calendar or reminders'
        };
        var stale = current && (!online || Date.now() - current.at > 30 * 60000);
        var staleCalendar = feed && (feed.stale || !online);
        var state = stale || staleCalendar ? 'stale' : current || active || prefs.reminders.length ? 'ready' : location ?
          (online ? 'error' : 'offline') : 'unavailable';
        var report = response(state, sections, rows, stale ? 'Saved weather reading · ' + localTime(current.at) :
          staleCalendar ? 'Previously fetched calendar entries' : 'Weather, calendar and reminders stay optional.',
          current ? current.updatedAt : active && active.at);
        report.data.weather = current && current.model;
        return report;
      });
    }
    function readSports(prefs, online) {
      var read = prefs.sportsLive && bridge.paired() && online ?
        bridge.read('football').then(function (result) {
          if (result.events) {
            remoteSports = sports(JSON.stringify(result));
            remoteSports.stale = result.stale === true;
          } else if (remoteSports) remoteSports.stale = true;
        }).catch(function () { if (remoteSports) remoteSports.stale = true; }) : Promise.resolve();
      return read.then(function () {
        var live = prefs.sportsLive && bridge.paired() && remoteSports;
        if (!fixtures && !live) return response('unavailable', {}, {},
          prefs.sportsLive ? 'Pair and configure football-data.org or import a permitted snapshot.' :
            'Import a licensed or household-owned schedule. No live feed is configured.');
        var team = prefs.sportTeam.toLowerCase();
        var rows = {Teams: [], Golf: []};
        var events = (live ? live.events : []).concat(fixtures ? fixtures.events.filter(function (item) {
          return !live || item.kind === 'golf';
        }) : []);
        events.forEach(function (event) {
          if (event.kind === 'golf' && !prefs.showGolf || event.kind === 'team' && team &&
            event.team.toLowerCase().split(/[,;]/).map(function (name) { return name.trim(); }).indexOf(team) < 0) return;
          rows[event.kind === 'golf' ? 'Golf' : 'Teams'].push({title: event.title,
            detail: [localTime(event.at), event.status, event.score].filter(Boolean).join(' · ')});
        });
        rows.Teams = rows.Teams.slice(0, 15);
        rows.Golf = rows.Golf.slice(0, 15);
        var active = live || fixtures;
        var stale = live ? !online || live.stale || Date.now() - Date.parse(active.updatedAt) > 15 * 60000 :
          Date.now() - Date.parse(active.updatedAt) > 86400000;
        return response(stale ? 'stale' : 'ready', {Teams: rows.Teams.length + ' fixtures', Golf: prefs.showGolf ? rows.Golf.length + ' events' : 'Golf hidden'},
          rows, active.source + (live ? ' · provider feed' : ' · imported snapshot') + ' · updated ' +
          localTime(Date.parse(active.updatedAt)) + (live && rows.Golf.length ? ' · golf from imported snapshot' : ''), active.updatedAt);
      });
    }
    function memories(prefs, filter, album) {
      return restore(prefs.retainPhotos).then(function () {
      var selected = filter && /^(\d{4})-(\d{2})-(\d{2})$/.exec(filter);
      var now = selected ? new Date(+selected[1], +selected[2] - 1, +selected[3]) : new Date();
      var available = photos.filter(function (photo) { return !album || photo.album === album; });
      var matching = available.filter(function (photo) {
        var date = new Date(photo.at);
        return date.getDate() === now.getDate() && date.getMonth() === now.getMonth() && (!selected || date.getFullYear() === now.getFullYear());
      });
      return response(photos.length ? 'ready' : 'unavailable',
        {Albums: photos.length ? photos.length + ' photos · ' + (prefs.redact ? 'Private album' : photos[0].album) : 'Choose an authorised album',
          'On this day': matching.length + ' photos · ' + (selected ? filter : 'capture and file dates')},
        {}, prefs.redact ? 'Photo names are hidden and previews appear only after you open the album.' :
          'Albums appear only after you open them.', null, {Albums: available, 'On this day': matching});
      });
    }
    function home() {
      if (!bridge.paired()) return Promise.resolve(response('unavailable', {}, {}, 'Pair the optional bridge to discover allowlisted Home Assistant entities.'));
      return bridge.read('home').then(function (data) {
        var rows = {Lighting: [], Heating: [], Cameras: []};
        (data.entities || []).forEach(function (entity) {
          var section = {light: 'Lighting', climate: 'Heating', camera: 'Cameras'}[entity.kind];
          if (section) rows[section].push({title: label(entity.name, 80), detail: entity.kind === 'camera' ? 'Discovered · preview disabled' : label(entity.state, 40),
            control: entity.id, actions: entity.actions});
        });
        return response(data.configured ? 'ready' : 'unavailable', {}, rows,
          data.configured ? 'Home Assistant · allowlisted devices and controls' : 'The bridge has no allowlisted Home Assistant entities.',
          data.updatedAt);
      });
    }
    return {
      today: today, sports: readSports, memories: memories, home: home,
      calendar: function (text) { agenda = {events: calendar(text), at: new Date().toISOString()}; return agenda.events.length; },
      fixtures: function (text) { fixtures = sports(text); return fixtures.events.length; },
      photos: importPhotos, removeAlbum: removeAlbum, clearPhotos: clearPhotos,
      albums: function () {
        return photos.map(function (photo) { return photo.album; }).filter(function (value, index, array) {
          return array.indexOf(value) === index;
        });
      },
      disconnect: function (id) {
        if (id === 'today') { agenda = remoteCalendar = weather = pending = null; generation += 1; }
        if (id === 'sports') fixtures = remoteSports = null;
        if (id === 'memories') return clearPhotos();
      },
      clear: function () { weather = pending = null; generation += 1; }
    };
  }
  Stevie.lifestyle = {create: create, coords: coords, calendar: calendar, sports: sports, datetime: datetime, weatherDescription: weatherDescription};
}());
