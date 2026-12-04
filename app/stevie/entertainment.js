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
  var toggle = U.toggle;
  function appCard(c, app) {
    var tile = card('app-' + app.appId, app.name, '', function () { c.launch(app); });
    if (app.brand) {
      var mark = node('img', 'tile-icon');
      mark.src = 'assets/icons/' + app.brand + '.svg';
      mark.alt = '';
      tile.insertBefore(mark, tile.firstChild);
    } else {
      tile.insertBefore(node('span', 'tile-letter', app.glyph || app.name.charAt(0)), tile.firstChild);
    }
    return tile;
  }
  function loadState(c, name, label) {
    var data = c.device[name];
    if (data.status === 'loading') return status('Loading ' + label, 'Waiting for the platform.');
    if (data.status === 'error') return status(label + ' unavailable', data.message, button('retry-' + name, 'Retry', function () { c.loadDevice(name); }));
    return status('No ' + label, name === 'apps' ? 'No launchable apps were found.' : 'No HDMI sources were reported.');
  }
  function home(c) {
    var prefs = c.prefs(), target = prefs.resumeInput && prefs.lastInput !== null ? prefs.lastInput : 1;
    var selection = c.dock();
    var hero = append(node('div', 'hero'), append(node('div', 'hero-content'),
      node('h1', '', 'A place to unwind.'),
      actions(button('home-hdmi', 'Watch ' + (prefs.aliases[target] || 'HDMI ' + target), function () { c.input(target); }, 'primary', true),
        button('home-gallery', 'Open Gallery', function () { c.go('gallery'); }, 'secondary'))),
      node('span', 'hero-credit', 'Sunlit ridges · Cristina Gottardi'));
    var tiles = selection.map(function (app) { return appCard(c, app); });
    var dock = section('Your apps', tiles.length ? grid(tiles, 'dock') :
      c.device.apps.status === 'ready' && c.device.apps.data.length ?
        status('Dock is empty', 'Choose installed apps to pin here.') : loadState(c, 'apps', 'installed apps'),
    button('edit-dock', 'Edit dock', function () { c.go('watch', 'dock'); }));
    dock.className += ' home-dock';
    var today = c.feed('today'), brief = today.data && today.data.sections && today.data.sections.Briefing;
    var summary = prefs.briefing && (today.status === 'ready' || today.status === 'stale') ? brief : '';
    return append(node('div', 'home-stage'), hero, append(node('div', 'home-console'), dock,
      append(node('div', 'home-links'),
        button('shortcut-today', 'Today', function () { c.go('today'); }, 'quiet-link'),
        button('shortcut-home', 'Home Control', function () { c.go('homeControl'); }, 'quiet-link'),
        button('shortcut-sports', 'Sports', function () { c.go('sports'); }, 'quiet-link'),
        summary ? node('span', 'home-summary', summary) : null)));
  }
  function watch(c, view) {
    var prefs = c.prefs(), apps = c.device.apps.data, inputs = c.device.sources.data.slice();
    var out = node('div', 'watch-stage');
    if (view === 'dock') {
      append(out, head('Edit dock', 'Choose up to eight installed apps. Apps appear in the order you pin them.'),
        actions(button('dock-default', 'Use automatic dock', function () { c.save({dock: [], dockConfigured: false}); }),
          button('watch-back', 'Back', c.back)));
      return append(out, apps.length ? grid(apps.map(function (app) {
        var selected = c.dock().some(function (entry) { return entry.appId === app.appId; });
        var control = card('pin-' + app.appId, app.name, selected ? 'Pinned' : 'Pin to dock', function () {
          var ids = c.dock().map(function (entry) { return entry.appId; });
          if (!selected && ids.length >= 8) { c.note('The dock is full. Unpin an app first.'); return; }
          c.save({dock: toggle(prefs.dockConfigured ? prefs.dock : ids, app.appId), dockConfigured: true});
        });
        control.setAttribute('aria-pressed', String(selected));
        return control;
      })) : loadState(c, 'apps', 'installed apps'));
    }
    if (view && view.indexOf('input:') === 0) {
      var port = Number(view.split(':')[1]), key = String(port);
      var input = inputs.filter(function (entry) { return entry.number === port; })[0];
      var pinned = prefs.inputPins.indexOf(key) >= 0;
      append(out, head(prefs.aliases[key] || 'HDMI ' + port, input ?
        (input.active ? 'Active input' : (input.connected ? 'Connected input' : 'No signal reported')) : 'Source status unavailable'),
      actions(button('open-input', 'Open HDMI ' + port, function () { c.input(port); }, 'primary', true),
        button('alias-input', 'Edit name', function () {
          c.edit('Input name', prefs.aliases[key] || '', 24, function (value) {
            var aliases = c.prefs().aliases;
            if (value.trim()) aliases[key] = value.trim();
            else delete aliases[key];
            c.save({aliases: aliases});
          });
        }),
        button('pin-input', pinned ? 'Remove favourite' : 'Favourite input', function () {
          c.save({inputPins: toggle(prefs.inputPins, key)});
        }), button('input-back', 'Back', c.back)));
      return out;
    }
    inputs.sort(function (a, b) {
      return Number(prefs.inputPins.indexOf(String(b.number)) >= 0) -
        Number(prefs.inputPins.indexOf(String(a.number)) >= 0) || a.number - b.number;
    });
    return append(out, head('Watch', 'Open a connected source or an installed TV app.'),
      section('HDMI inputs', inputs.length ? grid(inputs.map(function (entry) {
        var detail = entry.active ? 'Active' : (entry.connected ? 'Connected' : 'No signal');
        if (prefs.lastInput === entry.number) detail += ' · Last opened';
        if (prefs.inputPins.indexOf(String(entry.number)) >= 0) detail += ' · Favourite';
        return card('source-' + entry.number, prefs.aliases[entry.number] || entry.name, detail,
          function () { c.go('watch', 'input:' + entry.number); }, '↗');
      }), 'source-shelf') : loadState(c, 'sources', 'HDMI inputs'),
      button('refresh-inputs', 'Refresh inputs', function () { c.loadDevice('sources'); })),
      section('Installed apps', apps.length ? grid(apps.map(function (app) { return appCard(c, app); }), 'dock') : loadState(c, 'apps', 'installed apps'),
        actions(button('refresh-apps', 'Refresh apps', function () { c.loadDevice('apps'); }),
          button('watch-edit-dock', 'Edit dock', function () { c.go('watch', 'dock'); }))),
      actions(button('watch-settings', 'Input preferences', function () { c.go('settings', 'inputs'); })));
  }
  Stevie.entertainment = {home: home, watch: watch};
}());
