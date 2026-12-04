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
    homeControl: {title: 'Home Control', description: 'See what is available in your connected home.', sections: [['Lighting', 'Supported lights and rooms'], ['Heating', 'Supported climate devices'], ['Cameras', 'Opt-in camera availability']]},
    memories: {title: 'Memories', description: 'Make room for photos you choose to share.', sections: [['Albums', 'Authorised photo collections'], ['On this day', 'Photos from your library']]},
    connect: {title: 'Connect', description: 'Companion setup and pairing status.', sections: [['Pairing', 'Authenticated companion connection'], ['Permissions', 'Access granted to paired companions']]}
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
    if (id === 'sports') return actions(
      button('import-sports', 'Import sport schedule', function () { c.importFile('sports'); }),
      button('sport-team', c.prefs().sportTeam || 'Filter by team', function () {
        c.edit('Team name', c.prefs().sportTeam, 60, function (term) { c.save({sportTeam: term}); });
      }),
      c.bridge.paired() ? button('sports-live', c.prefs().sportsLive ? 'Disable football feed' : 'Enable football feed', function () {
        c.save({sportsLive: !c.prefs().sportsLive});
      }) : null,
      button('sport-golf', c.prefs().showGolf ? 'Hide golf' : 'Show golf', function () {
        c.save({showGolf: !c.prefs().showGolf});
      }));
    if (id === 'homeControl') return actions(button('refresh-home', 'Refresh discovery', function () { c.loadProvider(id); }),
      button('home-pair', 'Connection settings', function () { c.go('connect', '0'); }));
    if (id === 'memories') return actions(button('import-photos', 'Import photos', function () { c.importFile('memories'); }),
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
  function integration(c, id, view) {
    var definition = connected[id], response = c.feed(id);
    var data = response.data || {};
    var entries = data.sections || {};
    var out = append(node('div', 'editorial-stage editorial-' + id), head(definition.title, definition.description));
    if (response.status !== 'ready' || id !== 'today') append(out, Stevie.gallery.providerState(c, id, response));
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
  Stevie.integrations = {render: integration, definitions: connected};
}());
