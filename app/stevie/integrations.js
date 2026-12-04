(function () {
  'use strict';
  var U = Stevie.ui;
  var node = U.node;
  var append = U.append;
  var button = U.button;
  var card = U.card;
  var actions = U.actions;
  var section = U.section;
  var head = U.head;
  var status = U.status;
  var grid = U.grid;
  var connected = {
    today: {title: 'Today', description: 'A glance at the day ahead.', sections: [['Weather', 'Local conditions and forecast'], ['Calendar', 'Opt-in household calendars'], ['Reminders', 'Household reminders'], ['Briefing', 'A summary from configured sources']]},
    sports: {title: 'Sports', description: 'Follow the teams and events you care about.', sections: [['Teams', 'Followed teams and fixtures'], ['Golf', 'Permitted tour schedules and leaderboards']]},
    homeControl: {title: 'Home Control', description: '', sections: [['Lighting', 'Supported lights and rooms'], ['Heating', 'Supported climate devices'], ['Cameras', 'Opt-in camera availability']]},
    memories: {title: 'Memories', description: '', sections: [['Albums', 'Authorised photo collections'], ['On this day', 'Photos from your library']]},
    connect: {title: 'Connect', description: '', sections: [['Pairing', 'Authenticated companion connection'], ['Permissions', 'Access granted to paired companions']]}
  };
  function list(items, c) {
    var ul = node('ul', 'data-list');
    (items || []).forEach(function (item) {
      var controls = (item.actions || []).map(function (action) {
        return button('control-' + item.control + '-' + action, action, function () {
          c.confirm('Change ' + item.title + '?', 'Send ' + action + ' to this Home Assistant device.', function () {
            c.homeCommand(item.control, action);
          });
        });
      });
      append(ul, append(node('li'), node('strong', '', item.title), node('span', '', item.detail),
        controls.length ? actions.apply(null, controls) : null));

    });
    return ul;
  }
  function controls(c, id, sectionName) {
    if (id === 'today') return actions(
      !sectionName || sectionName === 'Weather' ? button('set-weather', 'Set approximate weather location', function () {
        c.edit('Approximate latitude, longitude', c.prefs().weatherLocation, 24, c.setWeather);
      }) : null,
      !sectionName || sectionName === 'Calendar' ? button('import-calendar', 'Import calendar', function () { c.importFile('today'); }) : null,
      !sectionName || sectionName === 'Reminders' ? button('add-reminder', 'Add reminder', function () {
        c.edit('Reminder', '', 80, function (value) {
          if (value.trim()) c.save({reminders: c.prefs().reminders.concat(value.trim())});
        });
      }) : null,
      sectionName === 'Reminders' && c.prefs().reminders.length ? button('clear-reminders', 'Clear reminders', function () {
        c.confirm('Clear all reminders?', 'This removes the saved reminder text.', function () { c.save({reminders: []}); });
      }) : null,
      c.bridge.paired() ? button('calendar-live', c.prefs().calendarFeeds ? 'Disconnect calendar feed' : 'Enable paired calendar feed', function () {
        c.save({calendarFeeds: !c.prefs().calendarFeeds});
      }) : null,
      button('refresh-today', 'Refresh', function () { c.loadProvider(id); }));
    if (id === 'homeControl') return actions(button('refresh-home', 'Refresh discovery', function () { c.loadProvider(id); }),
      button('home-pair', 'Connection settings', function () { c.go('connect', '0'); }));
    if (id === 'memories') return actions(button('import-photos', 'Import photos', function () { c.importFile('memories'); }),
      c.albums().length || c.prefs().memoryBackdrop ? button('memory-backdrop',
        c.prefs().memoryBackdrop ? 'Use coastal background' : 'Use album photo as background',
        function () { c.save({memoryBackdrop: !c.prefs().memoryBackdrop}); }) : null,
      button('name-album', 'Name next album', function () { c.edit('Album name', '', 32, c.setMemoryAlbum); }),
      sectionName === 'On this day' ? button('memory-date', c.memoryDate() || 'Choose photo date', function () {
        c.edit('Photo date (YYYY-MM-DD)', c.memoryDate(), 10, c.setMemoryDate);
      }) : null,
      c.albums().length ? button('select-album', c.selectedAlbum() ? 'Next album' : 'Choose album', c.nextAlbum) : null,
      c.selectedAlbum() ? button('remove-album', 'Remove selected album', function () {
        c.confirm('Remove this album?', 'This clears the chosen album from local storage.', c.removeAlbum);
      }) : null,
      button('remove-photos', 'Clear local albums', function () { c.disconnect(id); }));
    if (id === 'connect' && c.bridge.available()) return actions(
      c.bridge.paired() ? button('bridge-sync', 'Review companion preferences', c.sync) :
        button('bridge-pair', 'Enter screen pairing code', function () { c.edit('Eight-digit screen code', '', 8, c.pair); }),
      c.bridge.paired() ? button('bridge-disconnect', 'Disconnect bridge', function () { c.disconnect(id); }) : null);
    return null;
  }
  function weatherIcon(code, night) {
    if (code < 2) return night ? 'moon' : 'sun';
    if (code < 4) return 'cloud';
    if (code < 50) return 'fog';
    if (code < 70 || code >= 80 && code < 85) return 'rain';
    if (code < 80 || code < 90) return 'snow';
    return 'thunder';
  }
  function unit(value, suffix) { return typeof value === 'number' ? value + suffix : '—'; }
  function forecastList(title, items, hourly) {
    if (!items.length) return null;
    var list = node('ul', 'forecast-strip');
    items.forEach(function (item) {
      var date = hourly ? item.time.slice(11) :
        new Date(item.date + 'T12:00:00').toLocaleDateString(undefined, {weekday: 'short'});
      append(list, append(node('li'), node('span', '', date), Stevie.icon(weatherIcon(item.code, item.night)),
        node('strong', '', hourly ? unit(item.temp, '°') : unit(item.high, '°') + ' / ' + unit(item.low, '°')),
        item.rain === null ? null : node('small', '', unit(item.rain, '% rain'))));
    });
    return section(title, list);
  }
  function dashboard(c, view) {
    var response = c.feed('today'), data = response.data || {}, weather = data.weather, rows = data.rows || {};
    var out = append(node('div', 'today-stage'), head('Today', ''));
    var agenda = rows.Calendar || [], reminders = rows.Reminders || [];
    if (view) {
      var parts = view.split(':'), isAgenda = parts[0] === 'agenda';
      var items = isAgenda ? agenda : reminders;
      var page = Math.max(0, Math.min(Number(parts[1]) || 0, Math.ceil(items.length / 6) - 1));
      var title = isAgenda ? 'Agenda' : 'Reminders';
      return append(out, section(title, items.length ? list(items.slice(page * 6, (page + 1) * 6), c) : node('p', '', 'No entries')),
        actions(page > 0 ? button('daily-prev', 'Previous', function () { c.go('today', parts[0] + ':' + (page - 1)); }) : null,
          (page + 1) * 6 < items.length ? button('daily-next', 'Next', function () { c.go('today', parts[0] + ':' + (page + 1)); }) : null,
          button('daily-back', 'Back', c.back)));
    }
    if (weather) {
      var condition = weatherIcon(weather.code, weather.night);
      var reading = append(node('div', 'weather-current weather-' + condition + (weather.night ? ' weather-night' : '')),
        append(node('div', 'weather-reading'), Stevie.icon(condition, 'weather-icon symbol'),
          append(node('div'), node('strong', '', unit(weather.temp, '°')),
            node('span', '', Stevie.lifestyle.weatherDescription(weather.code)))),
        append(node('div', 'weather-metrics'),
          node('span', '', 'Feels like ' + unit(weather.feels, '°')),
          node('span', '', 'High ' + unit(weather.high, '°') + ' · Low ' + unit(weather.low, '°')),
          node('span', '', 'Rain ' + unit(weather.rain, '%')),
          node('span', '', 'Wind ' + unit(weather.wind, ' km/h'))),
        node('p', 'weather-source', weather.demo ? 'Simulated forecast · Sample agenda' :
          'Open-Meteo · CC BY 4.0' + (response.updatedAt ? ' · ' + new Date(response.updatedAt).toLocaleTimeString(undefined, {hour: '2-digit', minute: '2-digit'}) : '')));
      append(out, reading);
    } else append(out, status(response.status === 'loading' ? 'Loading weather' : 'Weather unavailable',
      data.sections && data.sections.Weather || 'Set your approximate location in Today settings.'));
    if (response.status === 'stale') append(out, status('Previously loaded', response.message));
    var schedule = append(node('div', 'daily-schedule'),
      section('Agenda', agenda.length ? list(agenda.slice(0, 3), c) : node('p', 'muted', 'No upcoming entries'),
        agenda.length > 3 ? button('all-agenda', 'View all', function () { c.go('today', 'agenda:0'); }, 'quiet-link') : null),
      section('Reminders', reminders.length ? list(reminders.slice(0, 3), c) : node('p', 'muted', 'No reminders'),
        reminders.length > 3 ? button('all-reminders', 'View all', function () { c.go('today', 'reminders:0'); }, 'quiet-link') : null));
    if (data.sections && /recurring/.test(data.sections.Calendar || '')) append(schedule, node('p', 'muted', 'Recurring series are not expanded.'));
    return append(out, append(node('div', 'daily-columns'), weather ? append(node('div', 'forecast-column'),
      forecastList('Next six hours', weather.hours, true), forecastList('Five-day forecast', weather.days, false)) : null, schedule),
      actions(button('today-settings', 'Today settings', function () { c.go('settings', 'today'); }, 'quiet-link', true)));
  }
  function integration(c, id, view) {
    if (id === 'today') return dashboard(c, view);
    if (id === 'sports') return append(node('div', 'editorial-stage'), head('Sports', ''),
      status(c.prefs().sportTeam || 'No favourite team', 'Team preferences are saved. Fixtures, scores and listings are planned for a future release.'),
      actions(button('sports-settings', 'Sports settings', function () { c.go('settings', 'sports'); }, 'secondary', true)));
    var definition = connected[id], response = c.feed(id);
    var data = response.data || {};
    var entries = data.sections || {};
    var out = append(node('div', 'editorial-stage editorial-' + id), head(definition.title, definition.description));
    if (id === 'memories' && c.prefs().memoryBackdrop && data.photos && data.photos.Albums.length) {
      append(out, status('Album background enabled', 'The first available photo stays on this screen.'));
    } else append(out, Stevie.gallery.providerState(c, id, response));
    if (view) {
      var chosen = definition.sections[Number(view)];
      if (chosen) {
        var key = chosen[0];
        append(out, section(key, status(chosen[1], entries[key] || 'Waiting for an available provider.')));
        append(out, list(data.rows && data.rows[key], c));
        var photos = data.photos && data.photos[key] || [];
        append(out, photos.length ? grid(photos.map(function (photo, index) {
          var image = node('img');
          image.alt = '';
          image.src = photo.thumbnail;
          return append(button('memory-photo-' + index, '', function () {
            c.display({image: photo.image, personal: true, title: c.prefs().redact ? 'Private photo' : photo.title});
          }, 'picture'), image,
            node('strong', '', c.prefs().redact ? 'Photo ' + (index + 1) : photo.title),
            node('span', 'picture-caption', photo.dateSource));
        })) : null);
        if (photos.length > 1) append(out, actions(button('memory-slideshow', 'Play slideshow', function () {
          var slides = photos.map(function (photo) {
            return {image: photo.image, personal: true, title: c.prefs().redact ? 'Private photo' : photo.title};
          });
          c.display(slides[0], {slideshow: slides});
        })));
        append(out, controls(c, id, key));
      }
      return append(out, actions(button('integration-back', 'Back', c.back)));
    }
    var moduleRows = definition.sections.map(function (entry, index) {
      if (response.status === 'unavailable' && index > 0) return null;
      if (id === 'today' && index === 1 && !(data.rows && data.rows.Calendar && data.rows.Calendar.length) && /^Import/.test(entries.Calendar || '')) return null;
      if (id === 'today' && index === 3 && !c.prefs().briefing) return null;
      var title = response.status === 'unavailable' && id !== 'connect' ? entry[0] + ' setup' : entry[0];
      var detail = response.status === 'unavailable' ? '' : entries[entry[0]] || entry[1];
      if (id === 'today' && index === 0) detail = detail.split(' · Open-Meteo')[0];
      return card('integration-' + index, title, detail, function () { c.go(id, String(index)); });
    }).filter(Boolean);
    return append(out, grid(moduleRows, 'editorial-rows'), controls(c, id),
      actions(button('integration-settings', 'Integration settings', function () { c.go('settings', 'integrations'); })));
  }
  Stevie.integrations = {render: integration, definitions: connected, controls: controls};
}());
