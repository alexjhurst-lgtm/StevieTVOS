(function () {
  'use strict';
  var U = Stevie.ui;
  var node = U.node, append = U.append, button = U.button, card = U.card;
  var actions = U.actions, section = U.section, head = U.head, status = U.status, grid = U.grid;
  var marks = ['netflix', 'hbomax', 'disneyplus', 'primevideo', 'appletv', 'youtube', 'abciview',
    'applemusic', 'sbs', 'spotify', 'stremio', 'tubi'];
  function mark(app) {
    var brand = app.brand || app.name.toLowerCase().replace(/[^a-z]/g, '');
    if (brand === 'bbciplayer') return append(node('span', 'service-wordmark bbc-lockup'),
      node('i', '', 'B'), node('i', '', 'B'), node('i', '', 'C'));
    if (brand === 'itvx') return node('span', 'service-wordmark itvx', 'ITVX');
    if (marks.indexOf(brand) >= 0) {
      var image = node('img', 'service-mark');
      image.src = 'assets/icons/' + brand + '.svg';
      image.alt = '';
      return image;
    }
    return Stevie.icon('apps', 'service-mark symbol');
  }
  function appCard(c, app, pin) {
    var prefs = c.prefs();
    var selected = pin && c.dock().some(function (entry) { return entry.appId === app.appId; });
    var tile = button((pin ? 'pin-' : 'app-') + app.appId, '', function () {
      if (!pin) { c.launch(app); return; }
      var ids = prefs.dockConfigured ? prefs.dock : c.dock().map(function (entry) { return entry.appId; });
      if (!selected && ids.length >= 8) { c.note('The dock is full. Unpin an app first.'); return; }
      c.save({dock: U.toggle(ids, app.appId), dockConfigured: true});
    }, 'service-tile');
    if (pin) tile.setAttribute('aria-pressed', String(selected));
    var logo = mark(app);
    logo.setAttribute('aria-hidden', 'true');
    return append(tile, logo, node('strong', '', app.name), pin ? node('small', '', selected ? 'Pinned' : 'Pin to Home') : null);
  }
  function inputName(prefs, port, entry) { return prefs.aliases[port] || (port === 1 ? 'Sky' : entry && entry.demoName || 'HDMI ' + port); }
  function inputMark(prefs, port, entry) {
    if (port === 1 && inputName(prefs, port).toLowerCase() === 'sky') return node('span', 'sky-mark', 'sky');
    return Stevie.icon(prefs.inputIcons[port] || entry && entry.demoIcon || 'hdmi', 'source-icon symbol');
  }
  function empty(c, kind) {
    var data = c.device[kind], label = kind === 'apps' ? 'apps' : 'HDMI inputs';
    if (data.status === 'loading') return status('Loading ' + label, 'Waiting for the TV.');
    if (data.status === 'error') return status(label + ' unavailable', data.message,
      button('retry-' + kind, 'Open Entertainment settings', function () { c.go('settings', 'inputs'); }));
    return status('No ' + label, kind === 'apps' ? 'The TV has reported no launchable apps.' : 'The TV has reported no available inputs.');
  }
  function home(c) {
    var prefs = c.prefs(), port = prefs.resumeInput && prefs.lastInput !== null ? prefs.lastInput : 1;
    var title = inputName(prefs, port);
    var source = c.device.sources.data.filter(function (entry) { return entry.number === port; })[0];
    var hero = append(node('div', 'hero'), append(node('div', 'hero-content'),
      node('h1', '', 'Home'),
      append(node('div', 'home-source'), inputMark(prefs, port), node('span', '', 'HDMI ' + port + (source && source.active ? ' · Active' : ''))),
      actions(button('home-hdmi', 'Watch ' + title, function () { c.input(port); }, 'primary', true),
        button('home-gallery', 'Gallery', function () { c.go('gallery'); }, 'secondary'))),
      node('span', 'hero-credit', 'Seceda at dusk · Alessandro Sacchi'));
    var tiles = c.dock().map(function (app) { return appCard(c, app); });
    var dock = section('Streaming apps', tiles.length ? grid(tiles, 'service-grid dock') :
      c.device.apps.status === 'ready' && c.device.apps.data.length ?
        status('Home dock is empty', 'Pin apps in Entertainment settings.') : empty(c, 'apps'),
      button('all-apps', 'All apps', function () { c.go('watch'); }));
    dock.className += ' home-dock';
    var today = c.feed('today'), brief = today.data && today.data.sections && today.data.sections.Briefing;
    return append(node('div', 'home-stage'), hero, append(node('div', 'home-console'), dock,
      prefs.briefing && brief && (today.status === 'ready' || today.status === 'stale') ?
        button('shortcut-today', brief, function () { c.go('today'); }, 'quiet-link') : null));
  }
  function watch(c) {
    var prefs = c.prefs(), apps = c.device.apps.data, inputs = c.device.sources.data.slice();
    inputs.sort(function (a, b) {
      return Number(b.number === 1) - Number(a.number === 1) ||
        Number(prefs.inputPins.indexOf(String(b.number)) >= 0) -
        Number(prefs.inputPins.indexOf(String(a.number)) >= 0) || a.number - b.number;
    });
    return append(node('div', 'watch-stage'), head('Entertainment', ''),
      section('TV inputs', inputs.length ? grid(inputs.map(function (entry) {
        var detail = 'HDMI ' + entry.number + ' · ' + (entry.active ? 'Active' : entry.connected ? 'Connected' : 'No signal');
        if (prefs.lastInput === entry.number && !entry.active) detail += ' · Last opened';
        if (prefs.inputPins.indexOf(String(entry.number)) >= 0) detail += ' · Favourite';
        var tile = card('source-' + entry.number, inputName(prefs, entry.number, entry), detail, function () { c.input(entry.number); });
        tile.insertBefore(inputMark(prefs, entry.number, entry), tile.firstChild);
        return tile;
      }), 'source-shelf') : empty(c, 'sources')),
      section(c.platform.mode === 'simulator' ? 'Simulated installed apps' : 'Installed apps',
        apps.length ? grid(apps.map(function (app) { return appCard(c, app); }), 'service-grid') : empty(c, 'apps')));
  }
  function configuration(c, view) {
    var prefs = c.prefs();
    if (view === 'dock') {
      var apps = c.device.apps.data;
      return append(node('div'), head('Home dock', 'Pin up to eight installed apps. They appear in pin order.'),
        apps.length ? grid(apps.map(function (app) { return appCard(c, app, true); }), 'service-grid') : empty(c, 'apps'),
        actions(button('dock-default', 'Use automatic dock', function () { c.save({dock: [], dockConfigured: false}); }),
          button('watch-back', 'Back', c.back)));
    }
    var port = Number(view.split(':')[1]), key = String(port);
    var icons = ['hdmi', 'console', 'player'], labels = ['HDMI connector', 'Game console', 'Media player'];
    var icon = prefs.inputIcons[key] || 'hdmi', pinned = prefs.inputPins.indexOf(key) >= 0;
    return append(node('div'), head(inputName(prefs, port), 'HDMI ' + port),
      grid([
        card('alias-input', 'Input name', inputName(prefs, port), function () {
          c.edit('Input name', prefs.aliases[key] || '', 24, function (value) {
            var aliases = c.prefs().aliases;
            if (value.trim()) aliases[key] = value.trim();
            else delete aliases[key];
            c.save({aliases: aliases});
          });
        }),
        append(card('icon-input', 'Device icon', labels[icons.indexOf(icon)], function () {
          var assigned = c.prefs().inputIcons;
          assigned[key] = icons[(icons.indexOf(icon) + 1) % icons.length];
          c.save({inputIcons: assigned});
        }), Stevie.icon(icon)),
        card('pin-input', 'Favourite input', pinned ? 'On' : 'Off', function () {
          c.save({inputPins: U.toggle(prefs.inputPins, key)});
        })
      ], 'setting-list'),
      actions(button('input-back', 'Back', c.back)));
  }
  Stevie.entertainment = {home: home, watch: watch, configuration: configuration, inputName: inputName};
}());
