(function () {
  'use strict';
  var R = Stevie.ui;
  var root = document.getElementById('stevie');
  var platform = Stevie.platform.create(window, FrameDevice);
  var store = Stevie.state.create(function () { return localStorage; });
  var providers = Stevie.providers.create(window.CleanFrameWallpapers || [], window.StevieArtworkCredits);
  providers.galleryFavourites = providers.gallery;
  var feeds = {}, feedTokens = {}, deviceTokens = {};
  var device = {apps: {status: 'loading', data: []}, sources: {status: 'loading', data: []}};
  var current = {id: 'home', view: '', focus: '', scroll: 0};
  var history = [];
  var overlay = null, search = '', notice = store.problem(), operation = 0, pending = false;
  var focusMemory = {};
  var c = {
    platform: platform, device: device, prefs: store.get, go: go, back: back,
    save: save, note: note, dock: dock, launch: launch, input: input,
    loadDevice: loadDevice, loadProvider: loadProvider, feed: feed, search: search,
    searchGallery: searchGallery, favouritesView: function () { return current.view === 'favourites'; }, edit: edit, display: display, reset: reset, rollback: rollback,
    online: function () { return window.navigator.onLine !== false; }
  };
  function activeId() { return document.activeElement && document.activeElement.id || ''; }
  function isInScope(element, scope) { return element && scope.contains(element); }
  function clock() {
    var time = root.querySelector('time');
    if (!time) return;
    var now = new Date();
    time.dateTime = now.toISOString();
    time.textContent = now.toLocaleDateString(undefined, {weekday: 'short', month: 'short', day: 'numeric'}) +
      '  ·  ' + now.toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'});
  }
  function render(preferred) {
    var active = activeId(), old = root.querySelector('.content'), top = old ? old.scrollTop : 0;
    var prefs = store.get();
    root.setAttribute('data-contrast', String(prefs.contrast));
    root.setAttribute('data-motion', prefs.motion);
    root.textContent = '';
    var shell = R.node('div', 'shell layout-' + prefs.layout);
    var nav = R.node('nav', 'rail');
    nav.setAttribute('aria-label', 'Main navigation');
    var wordmark = R.append(R.node('div', 'wordmark'), R.node('span'), document.createTextNode('StevieTVOS'));
    nav.appendChild(wordmark);
    Stevie.routes.list.forEach(function (route) {
      var navButton = R.button('nav-' + route[0], '', function () { select(route[0]); });
      navButton.setAttribute('data-group', 'rail');
      if (route[0] === current.id) navButton.setAttribute('aria-current', 'page');
      var glyph = R.node('span', 'glyph', route[2]);
      glyph.setAttribute('aria-hidden', 'true');
      nav.appendChild(R.append(navButton, glyph, document.createTextNode(route[1])));
    });
    nav.appendChild(R.node('div', 'rail-footer', '↑ ↓ Navigate   ·   OK Select'));
    var main = R.node('main', 'content');
    main.setAttribute('aria-label', Stevie.routes.list.filter(function (route) { return route[0] === current.id; })[0][1]);
    R.append(main, R.append(R.node('div', 'topline'),
      R.node('span', 'kicker', platform.mode === 'simulator' ?
        (c.online() ? 'Browser simulator' : 'Browser simulator · Offline') : (c.online() ? '' : 'Offline')),
      prefs.clock ? R.node('time') : null));
    var banner = R.node('div', 'notice', notice);
    banner.setAttribute('role', 'status');
    R.append(main, banner, Stevie.routes.render(c, current));
    R.append(root, R.append(shell, nav, main));
    main.scrollTop = current.scroll || top;
    current.scroll = 0;
    if (overlay) {
      shell.setAttribute('aria-hidden', 'true');
      shell.style.visibility = 'hidden';
      root.appendChild(drawOverlay());
    }
    clock();
    var scope = overlay ? root.lastChild : root;
    var target = document.getElementById(preferred || active);
    if (!isInScope(target, scope)) {
      target = scope.querySelector('[data-primary]') ||
        (overlay ? scope.querySelector('[data-focus]') : main.querySelector('[data-focus]')) ||
        document.getElementById('nav-' + current.id);
    }
    if (target) target.focus({preventScroll: true});
    if (target && (preferred || active !== target.id) && main.contains(target)) {
      target.scrollIntoView({block: 'nearest'});
    }
  }
  function note(message) {
    notice = message || '';
    var banner = root.querySelector('.notice');
    if (banner) banner.textContent = notice;
  }
  function save(changes) {
    note(store.update(changes) ? 'Preferences saved.' : store.problem());
    render();
  }
  function remember() {
    current.focus = activeId();
    current.scroll = root.querySelector('.content').scrollTop;
    if (!current.view && current.focus.indexOf('nav-') !== 0) focusMemory[current.id] = current.focus;
  }
  function firstFocus() {
    return current.view ? '' : focusMemory[current.id];
  }
  function activate(id, view, preferred, push) {
    remember();
    if (push) history.push(current);
    current = {id: id, view: view || '', focus: '', scroll: 0};
    leave();
    root.querySelector('.content').scrollTop = 0;
    render(preferred || firstFocus() || 'route-entry');
    prepare(id);
  }
  function select(id) {
    if (current.id === id && !current.view) {
      var start = root.querySelector('main [data-primary], main [data-focus]');
      if (start) start.focus();
      return;
    }
    // Global navigation establishes a fresh branch rooted at Home.
    history = id === 'home' ? [] : [{id: 'home', view: '', focus: focusMemory.home || 'home-hdmi', scroll: 0}];
    activate(id, '', 'nav-' + id, false);
  }
  function go(id, view) {
    activate(id, view, '', true);
  }
  function leave() {
    operation += 1;
    pending = false;
    platform.cancelSource();
    note('');
  }
  function back() {
    if (overlay) { closeOverlay(); return; }
    if (pending) { leave(); note('Action cancelled.'); return; }
    if (history.length) {
      leave();
      current = history.pop();
      root.querySelector('.content').scrollTop = 0;
      render(current.focus || 'route-entry');
      prepare(current.id);
      return;
    }
    if (current.id !== 'home') activate('home', '', 'home-hdmi', false);
    else {
      var primary = document.getElementById('home-hdmi');
      if (primary) primary.focus();
    }
  }
  function loadDevice(name) {
    var token = (deviceTokens[name] || 0) + 1;
    deviceTokens[name] = token;
    device[name] = {status: 'loading', data: device[name].data};
    if (!overlay) render();
    platform[name](function (error, value) {
      if (deviceTokens[name] !== token) return;
      device[name] = error ? {status: 'error', data: [], message: error.message} : {status: 'ready', data: value || []};
      if (!overlay) render();
    });
  }
  function dock() {
    var prefs = store.get(), apps = device.apps.data;
    if (!prefs.dockConfigured) return apps.slice(0, 4);
    return prefs.dock.map(function (id) {
      return apps.filter(function (app) { return app.appId === id; })[0];
    }).filter(Boolean);
  }
  function perform(message, start, onSuccess) {
    if (pending) return;
    var token = ++operation;
    pending = true;
    note(message);
    start(function (error, value) {
      if (token !== operation) return;
      pending = false;
      if (error) note(error.message + (error.detail ? ' ' + error.detail : ''));
      else onSuccess(value);
    });
  }
  function launch(app) {
    perform('Opening ' + app.name + '…', function (done) {
      platform.launchApp(app.appId, done);
    }, function () {
      note(platform.mode === 'simulator' ? 'Simulated launch: ' + app.name + '.' : 'Launch requested for ' + app.name + '.');
    });
  }
  function input(number) {
    if (device.sources.status !== 'ready') {
      note('HDMI inputs are unavailable. Refresh them in Watch and try again.');
      return;
    }
    var entry = device.sources.data.filter(function (item) { return item.number === number; })[0];
    if (!entry) { note('HDMI ' + number + ' is not listed by the platform.'); return; }
    perform('Opening HDMI ' + number + '…', function (done) {
      platform.setSource(number, done);
    }, function () {
      var message = platform.mode === 'simulator' ? 'Simulated input: HDMI ' + number + '.' : 'HDMI ' + number + ' opened.';
      note(message + (store.update({lastInput: number}) ? '' : ' ' + store.problem()));
      loadDevice('sources');
    });
  }
  function prepare(id) {
    if (id === 'gallery' && current.view === 'favourites' && !feeds.galleryFavourites) loadProvider('galleryFavourites');
    if (providers[id] && !feeds[id]) loadProvider(id);
    if (id === 'settings') {
      Object.keys(providers).forEach(function (name) {
        if (name !== 'gallery' && name !== 'galleryFavourites' && name !== 'ambient' && !feeds[name]) loadProvider(name);
      });
    }
  }
  function feed(id) {
    return feeds[id] || {status: 'loading', data: null, message: 'Checking provider availability…'};
  }
  function loadProvider(id) {
    var route = id === 'galleryFavourites' ? 'gallery' : id;
    var token = (feedTokens[id] || 0) + 1;
    feedTokens[id] = token;
    feeds[id] = {status: 'loading', data: null, message: 'Checking provider availability…'};
    if (!overlay && (current.id === route || current.id === 'settings')) render();
    Stevie.providers.read(providers[id], {search: id === 'gallery' ? search : '', cursor: null, limit: 24}, c.online()).then(function (result) {
      if (feedTokens[id] !== token) return;
      feeds[id] = result;
      if (!overlay && (current.id === route || current.id === 'settings')) render();
    });
  }
  function searchGallery(value) {
    search = value.trim();
    c.search = search;
    loadProvider('gallery');
  }
  function show(details) {
    details.returnTo = activeId();
    overlay = details;
    render('overlay-entry');
  }
  function closeOverlay() {
    var focus = overlay.returnTo;
    overlay = null;
    render(focus);
  }
  function edit(title, value, limit, apply) {
    show({type: 'keyboard', title: title, value: value, limit: limit, apply: apply});
  }
  function display(item) { show({type: 'viewer', item: item}); }
  function reset() {
    show({type: 'confirm', title: 'Reset preferences?', description: 'This clears the StevieTVOS dock, favourites, aliases and settings.',
      confirm: 'Reset', apply: function () {
        searchGallery('');
        note(store.reset() ? 'Preferences reset.' : store.problem());
        render();
      }});
  }
  function rollback() {
    show({type: 'confirm', title: 'Open CleanFrame?', description: 'The original launcher opens for this session.',
      confirm: 'Open CleanFrame', apply: function () {
        window.location.href = window.location.protocol === 'file:' ? 'index.html' : './';
      }});
  }
  function drawOverlay() {
    var dialog = R.node('div', overlay.type === 'viewer' ? 'viewer' : 'dialog');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    if (overlay.type === 'viewer') {
      dialog.setAttribute('aria-label', overlay.item.title);
      var image = R.node('img');
      image.alt = overlay.item.title;
      image.src = overlay.item.image;
      image.addEventListener('error', function () { image.alt = 'This image could not be loaded.'; });
      return R.append(dialog, image, R.button('viewer-close', 'Back to details', closeOverlay, '', true));
    }
    dialog.setAttribute('aria-label', overlay.title);
    var panel = R.append(R.node('div', 'dialog-panel'), R.node('h2', '', overlay.title));
    var apply = overlay.apply;
    function confirm() {
      var value = overlay.value;
      closeOverlay();
      apply(value);
    }
    var cancel = R.button('cancel-dialog', 'Cancel', closeOverlay, '', overlay.type === 'confirm');
    if (overlay.type === 'confirm') return R.append(dialog, R.append(panel, R.node('p', '', overlay.description),
      R.actions(cancel, R.button('confirm-dialog', overlay.confirm, confirm, 'primary'))));
    var output = R.node('p', '', overlay.value || 'Enter text');
    output.setAttribute('aria-live', 'polite');
    function update(value) {
      overlay.value = value.slice(0, overlay.limit);
      output.textContent = overlay.value || 'Enter text';
    }
    overlay.update = update;
    var keys = R.node('div', 'keys');
    'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('').forEach(function (letter, index) {
      keys.appendChild(R.button('key-' + letter, letter, function () { update(overlay.value + letter); }, '', index === 0));
    });
    return R.append(dialog, R.append(panel, output, keys, R.actions(
      R.button('key-space', 'Space', function () { update(overlay.value + ' '); }),
      R.button('key-delete', 'Delete', function () { update(overlay.value.slice(0, -1)); }),
      R.button('key-clear', 'Clear', function () { update(''); }),
      R.button('key-done', 'Done', confirm, 'primary'), cancel)));
  }
  document.addEventListener('keydown', function (event) {
    var directions = {ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', 37: 'left', 38: 'up', 39: 'right', 40: 'down'};
    var direction = directions[event.key] || directions[event.keyCode];
    var scope = overlay ? root.lastChild : root;
    if (direction) {
      event.preventDefault();
      var next = Stevie.focus.move(scope, document.activeElement, direction);
      if (next) next.focus();
    } else if (event.key === 'Escape' || event.key === 'BrowserBack' || event.keyCode === 10009 || event.keyCode === 461 ||
      (event.key === 'Backspace' && (!overlay || overlay.type !== 'keyboard'))) {
      event.preventDefault();
      if (!event.repeat) back();
    } else if (event.key === 'Enter' || event.keyCode === 13) {
      var target = document.activeElement;
      if (target && target.tagName === 'BUTTON' && scope.contains(target)) {
        event.preventDefault();
        if (!event.repeat) target.click();
      }
    } else if (overlay && event.key === 'Tab') {
      var elements = Stevie.focus.items(scope), index = elements.indexOf(document.activeElement);
      event.preventDefault();
      elements[(index + (event.shiftKey ? -1 : 1) + elements.length) % elements.length].focus();
    } else if (overlay && overlay.type === 'keyboard') {
      if (event.key === 'Backspace') { event.preventDefault(); overlay.update(overlay.value.slice(0, -1)); }
      else if (event.key && /^[a-z0-9 -]$/i.test(event.key) && !event.altKey && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        overlay.update(overlay.value + event.key);
      }
    }
  });
  function connectivityChanged() {
    Object.keys(feeds).forEach(function (id) {
      if (providers[id].network) loadProvider(id);
    });
    if (!overlay) render();
  }
  window.addEventListener('online', connectivityChanged);
  window.addEventListener('offline', connectivityChanged);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) clock();
  });
  function tick() { clock(); setTimeout(tick, 15000); }
  render('home-hdmi');
  tick();
  loadDevice('apps');
  loadDevice('sources');
}());
