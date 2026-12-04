(function () {
  'use strict';
  var R = Stevie.ui;
  var root = document.getElementById('stevie');
  var platform = Stevie.platform.create(window, FrameDevice);
  var store = Stevie.state.create(function () { return localStorage; });
  var providers = Stevie.providers.create(window.CleanFrameWallpapers || [], window.StevieArtworkCredits);
  var services = Stevie.services.create();
  var museumView = false, category = '', pages = [''], museumIndex = 0;
  var memoryDate = '', memoryAlbum = '', selectedAlbum = '';
  var nativeArt = Stevie.connectedCore.art(null, function () { return 'unknown'; }, Date.now);
  providers.museum = services.museum;
  function privateGallery(key, chronological) {
    return {read: function () {
      var prefs = store.get(), ids = prefs[key];
      return providers.gallery.read({limit: 24}).then(function (local) {
        var museum = prefs.museum && ids.some(function (id) { return /^(cma|nga)-/.test(id); });
        var remote = museum ? services.museum.read({ids: ids, limit: 100}) : Promise.resolve({data: {items: []}});
        return remote.then(function (response) {
          local.data.items = local.data.items.concat(response.data.items).filter(function (item) {
            return ids.indexOf(item.id) >= 0;
          });
          if (chronological) local.data.items.sort(function (a, b) { return ids.indexOf(a.id) - ids.indexOf(b.id); });
          return local;
        });
      });
    }};
  }
  providers.galleryFavourites = privateGallery('favourites', false);
  providers.galleryHistory = privateGallery('artHistory', true);
  providers.today = {read: function () { return services.life.today(store.get(), c.online(), platform.configured); }};
  providers.sports = {read: function () { return services.life.sports(store.get(), false); }};
  providers.memories = {read: function () { return services.life.memories(store.get(), memoryDate, selectedAlbum); }};
  providers.homeControl = {read: services.life.home};
  providers.connect = {read: services.connect};
  var feeds = {}, feedTokens = {}, deviceTokens = {};
  var device = {apps: {status: 'loading', data: []}, sources: {status: 'loading', data: []}};
  var current = {id: 'home', view: '', focus: '', scroll: 0};
  var history = [];
  var overlay = null, search = '', notice = store.problem(), operation = 0, pending = false;
  var focusMemory = {};
  var shell, main, atmosphere, topline, modeLabel, time, banner, routeBody, selectedRoute;
  var clockMinute, displayedMode;
  var c = {
    platform: platform, device: device, prefs: store.get, go: go, back: back,
    save: save, note: note, dock: dock, launch: launch, input: input,
    loadDevice: loadDevice, loadProvider: loadProvider, feed: feed, search: search,
    searchGallery: searchGallery, edit: edit, display: display, reset: reset, rollback: rollback,
    collectionName: function () { return category || 'Discover'; },
    museum: function () { return museumView; },
    category: function () { return category; },
    museumPage: function () { return museumIndex; },
    chooseMuseum: chooseMuseum, changeCategory: changeCategory, movePage: movePage,
    attach: function (image, artwork, full) { services.attach(image, artwork, full, c.online()); },
    importFile: importFile, disconnect: disconnect, setWeather: setWeather,
    memoryDate: function () { return memoryDate; },
    setMemoryDate: function (date) {
      if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) { note('Use YYYY-MM-DD.'); return; }
      memoryDate = date;
      loadProvider('memories');
    },
    albums: services.life.albums,
    selectedAlbum: function () { return selectedAlbum; },
    nextAlbum: function () {
      var albums = [''].concat(services.life.albums());
      selectedAlbum = albums[(albums.indexOf(selectedAlbum) + 1) % albums.length];
      loadProvider('memories');
    },
    removeAlbum: function () {
      services.life.removeAlbum(selectedAlbum, store.get().retainPhotos).then(function () {
        selectedAlbum = '';
        loadProvider('memories');
      }).catch(function () { note('The album could not be removed from browser storage.'); });
    },
    setMemoryAlbum: function (album) { memoryAlbum = album.trim(); note('Album name will be used for the next import.'); },
    clearCaches: clearCaches, bridge: services.bridge, pair: pair, sync: sync,
    confirm: function (title, description, apply) {
      show({type: 'confirm', title: title, description: description, apply: apply, confirm: 'Confirm'});
    },
    homeCommand: function (entity, action) {
      services.bridge.homeCommand(entity, action).then(function (result) {
        note(result.confirmed ? 'Home Assistant confirmed the new state.' : 'Command sent. The new state was not confirmed.');
        loadProvider('homeControl');
      }).catch(function () { note('Command unavailable or rejected. Refresh device state before retrying.'); });
    },
    nativeArt: nativeArt.capability, imageBytes: services.images.size,
    online: function () { return window.navigator.onLine !== false; }
  };
  function activeId() { return document.activeElement && document.activeElement.id || ''; }
  function isInScope(element, scope) { return element && scope.contains(element); }
  function clock() {
    if (!store.get().clock) return;
    var now = new Date(), minute = Math.floor(now.getTime() / 60000);
    if (minute === clockMinute) return;
    clockMinute = minute;
    time.dateTime = now.toISOString();
    time.textContent = now.toLocaleDateString(undefined, {weekday: 'short', month: 'short', day: 'numeric'}) +
      '  ·  ' + now.toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'});
  }
  function buildShell() {
    shell = R.node('div', 'shell');
    var nav = R.node('nav', 'rail');
    nav.setAttribute('aria-label', 'Main navigation');
    nav.appendChild(R.append(R.node('div', 'wordmark'), R.node('span', 'monogram', 'S'),
      R.node('strong', 'nav-label', 'StevieTVOS')));
    Stevie.routes.list.forEach(function (route) {
      var navButton = R.button('nav-' + route[0], '', function (event) { select(route[0], event.detail === 0); });
      navButton.setAttribute('data-group', 'rail');
      navButton.setAttribute('aria-label', route[1]);
      var glyph = Stevie.icon(route[0], 'glyph symbol');
      nav.appendChild(R.append(navButton, glyph, R.node('span', 'nav-label', route[1])));
    });
    nav.appendChild(R.node('div', 'rail-footer nav-label', '↑ ↓ Browse · OK Select'));

    main = R.node('main', 'content');
    main.tabIndex = -1;
    modeLabel = R.node('span', 'simulator-label');
    time = R.node('time');
    banner = R.node('div', 'notice', notice);
    banner.setAttribute('role', 'status');
    atmosphere = R.node('div', 'route-atmosphere');
    atmosphere.setAttribute('aria-hidden', 'true');
    topline = R.append(R.node('div', 'topline'),
      R.append(R.node('div', 'header-identity'), R.node('span', 'header-brand', 'StevieTVOS'), modeLabel), time);
    R.append(main, topline, banner);
    root.appendChild(R.append(shell, atmosphere, nav, main));
  }
  function render(preferred, previousScroll) {
    var active = activeId(), top = previousScroll === undefined ? main.scrollTop : current.scroll;
    var prefs = store.get();
    var contrast = String(prefs.contrast);
    if (root.getAttribute('data-contrast') !== contrast) root.setAttribute('data-contrast', contrast);
    if (root.getAttribute('data-motion') !== prefs.motion) root.setAttribute('data-motion', prefs.motion);
    var className = 'shell route-' + current.id + ' layout-' + prefs.layout;
    if (shell.className !== className) shell.className = className;
    var scene = current.id;
    var personal = '';
    if (scene === 'today') {
      var forecast = feed('today').data;
      var weather = forecast && forecast.weather;
      var condition = weather && weather.code;
      var group = condition < 2 ? 'clear' : condition < 4 ? 'cloud' :
        condition < 50 || condition >= 70 && condition < 80 || condition === 85 || condition === 86 ? 'mist' : 'storm';
      // For missing data, use an unlabelled cloud plate without claiming local conditions.
      scene += '-' + (typeof condition === 'number' ? group + (weather.night ? '-night' : '') : 'cloud');
    } else if (scene === 'memories' && prefs.memoryBackdrop) {
      var album = feed('memories').data;
      var photos = album && album.photos && album.photos.Albums;
      var cover = photos && photos[0];
      if (cover && /^blob:/.test(cover.image)) personal = 'url("' + cover.image + '")';
    }
    if (atmosphere.getAttribute('data-scene') !== scene) atmosphere.setAttribute('data-scene', scene);
    if (atmosphere.style.backgroundImage !== personal) atmosphere.style.backgroundImage = personal;
    if (atmosphere.classList.contains('personal-scene') !== Boolean(personal)) {
      atmosphere.classList.toggle('personal-scene', Boolean(personal));
    }

    var sportButton = document.getElementById('nav-sports');
    var showSports = prefs.sportsEnabled && (prefs.sportTeam);
    if (sportButton.hidden === Boolean(showSports)) sportButton.hidden = !showSports;
    var routeButton = document.getElementById('nav-' + current.id);
    if (selectedRoute !== routeButton) {
      if (selectedRoute) selectedRoute.removeAttribute('aria-current');
      selectedRoute = routeButton;
      selectedRoute.setAttribute('aria-current', 'page');
      main.setAttribute('aria-label', selectedRoute.getAttribute('aria-label'));
    }
    var mode = platform.mode === 'simulator' ? (c.online() ? 'Browser simulator' : 'Browser simulator · Offline') :
      (c.online() ? '' : 'Offline');
    if (displayedMode !== mode) {
      displayedMode = mode;
      modeLabel.hidden = !mode;
      modeLabel.textContent = mode;
    }
    if (prefs.clock && !time.parentNode) topline.appendChild(time);
    else if (!prefs.clock && time.parentNode) topline.removeChild(time);

    var previousOverlay = root.querySelector('.dialog, .viewer');
    if (previousOverlay) root.removeChild(previousOverlay);
    var body = Stevie.routes.render(c, current);
    if (routeBody) main.replaceChild(body, routeBody);
    else main.appendChild(body);
    routeBody = body;
    if (top || previousScroll) main.scrollTop = top;
    if (overlay) {
      shell.setAttribute('aria-hidden', 'true');
      shell.style.visibility = 'hidden';
      root.appendChild(drawOverlay());
    } else if (previousOverlay || shell.hasAttribute('aria-hidden')) {
      shell.removeAttribute('aria-hidden');
      shell.style.visibility = '';
    }
    clock();
    var scope = overlay ? root.lastChild : root;
    var target = document.getElementById(preferred || active);
    if (!isInScope(target, scope)) {
      target = scope.querySelector('[data-primary]') ||
        (overlay ? scope.querySelector('[data-focus]') : main.querySelector('[data-focus]')) ||
        main;
    }
    if (target !== document.activeElement) target.focus({preventScroll: true});
    if (overlay && overlay.type === 'viewer') wakeViewer();
    if ((preferred || active !== target.id) && target !== main && main.contains(target)) {
      target.scrollIntoView({block: 'nearest'});
    }
  }
  function note(message) {
    message = message || '';
    if (notice === message) return;
    notice = message;
    banner.textContent = notice;
  }
  function save(changes) {
    if (!store.update(changes)) { note(store.problem()); return; }
    note('Preferences saved.');
    services.images.resize(store.get().cacheQuota * 1048576);
    if ('museum' in changes) {
      delete feeds.galleryFavourites;
      delete feeds.galleryHistory;
      if (!changes.museum) { museumView = false; services.images.clear(); }
    }
    if (changes.weatherLocation === '') services.life.disconnect('today');
    if ('favourites' in changes) delete feeds.galleryFavourites;
    if ('redact' in changes || 'weatherLocation' in changes || 'reminders' in changes || 'briefing' in changes || 'calendarFeeds' in changes) loadProvider('today');
    if (changes.retainPhotos === false) services.life.clearPhotos().then(function () {
      loadProvider('memories');
    }).catch(function () { note('Could not clear retained photos. Try removing albums from Recovery.'); });
    if ('redact' in changes || changes.retainPhotos === true) loadProvider('memories');
    if ('sportTeam' in changes || 'showGolf' in changes || 'sportsLive' in changes) loadProvider('sports');
    render();
  }
  function remember() {
    current.focus = activeId();
    current.scroll = main.scrollTop;
    if (!current.view && current.focus.indexOf('nav-') !== 0) focusMemory[current.id] = current.focus;
  }
  function firstFocus() {
    return current.view ? '' : focusMemory[current.id];
  }
  function activate(id, view, preferred, push) {
    remember();
    var previousScroll = current.scroll;
    if (push) history.push(current);
    current = {id: id, view: view || '', focus: '', scroll: 0};
    leave();
    render(preferred || firstFocus() || 'route-entry', previousScroll);
    prepare(id);
  }
  function select(id, keepRailFocus) {
    if (current.id === id && !current.view) {
      var start = root.querySelector('main [data-primary], main [data-focus]');
      if (start) start.focus();
      return;
    }
    // Global navigation establishes a fresh branch rooted at Home.
    history = id === 'home' ? [] : [{id: 'home', view: '', focus: focusMemory.home || 'home-hdmi', scroll: 0}];
    activate(id, '', keepRailFocus ? 'nav-' + id : '', false);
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
      var previousScroll = main.scrollTop;
      leave();
      current = history.pop();
      render(current.focus || 'route-entry', previousScroll);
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
    if (device[name].status !== 'loading') {
      device[name] = {status: 'loading', data: device[name].data};
      if (!overlay) render();
    }
    platform[name](function (error, value) {
      if (deviceTokens[name] !== token) return;
      device[name] = error ? {status: 'error', data: [], message: error.message} : {status: 'ready', data: value || []};
      if (!overlay) render();
    });
  }
  function dock() {
    var prefs = store.get(), apps = device.apps.data;
    if (!prefs.dockConfigured) return apps.slice(0, 8);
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
    if (id === 'gallery' && current.view === 'favourites' && !feeds.galleryFavourites) loadProvider('galleryFavourites', true);
    if (id === 'gallery' && current.view === 'history') loadProvider('galleryHistory', true);
    if (id === 'gallery' && museumView && !feeds.museum) loadProvider('museum', true);
    var prefs = store.get();
    var briefing = prefs.briefing && (prefs.weatherLocation || prefs.reminders.length || prefs.calendarFeeds && services.bridge.paired());
    if (id === 'home' && briefing && !feeds.today) loadProvider('today', true);
    if (providers[id] && !feeds[id]) loadProvider(id, true);
    else if (id === 'today' && briefing || id === 'homeControl' && services.bridge.paired() ||
      id === 'connect' && services.bridge.paired() !== (feed(id).status === 'ready')) loadProvider(id, true);
    if (id === 'settings' && current.view === 'integrations') {
      Object.keys(providers).forEach(function (name) {
        if (name !== 'gallery' && name !== 'galleryFavourites' && name !== 'galleryHistory' && name !== 'ambient' && name !== 'museum' && !feeds[name]) loadProvider(name, true);
      });
    }
  }
  function feed(id) {
    return feeds[id] || {status: 'loading', data: null, message: 'Checking provider availability…'};
  }
  function loadProvider(id, enteringRoute) {
    var route = id === 'galleryFavourites' || id === 'galleryHistory' || id === 'museum' ? 'gallery' : id;
    var token = (feedTokens[id] || 0) + 1;
    feedTokens[id] = token;
    var prior = feeds[id];
    if (!prior || prior.status !== 'loading') {
      feeds[id] = {status: 'loading', data: null, message: 'Checking provider availability…'};
    }
    function visible() {
      return !overlay && (current.id === route || current.id === 'settings' && current.view === 'integrations' ||
        current.id === 'home' && id === 'today');
    }
    var showLoading = prior ? prior.status !== 'loading' : !enteringRoute;
    if (showLoading && visible()) render();
    var query = id === 'museum' ? {search: search, cursor: pages[museumIndex], category: category, limit: 12} :
      {search: id === 'gallery' ? search : '', cursor: null, limit: 24};
    Stevie.providers.read(providers[id], query, c.online()).then(function (result) {
      if (feedTokens[id] !== token) return;
      feeds[id] = result;
      if (visible()) render();
    });
  }
  function searchGallery(value) {
    search = value.trim();
    c.search = search;
    pages = [''];
    museumIndex = 0;
    loadProvider(museumView ? 'museum' : 'gallery');
  }
  function chooseMuseum() {
    museumView = !museumView;
    searchGallery('');
  }
  function changeCategory() {
    var options = [''].concat(Stevie.catalogue.categories);
    category = options[(options.indexOf(category) + 1) % options.length];
    searchGallery(search);
  }
  function movePage(direction) {
    var result = feed('museum');
    if (direction < 0 && museumIndex > 0) museumIndex -= 1;
    else if (direction > 0 && result.data && result.data.nextCursor) {
      museumIndex += 1;
      pages[museumIndex] = result.data.nextCursor;
    } else return;
    var main = root.querySelector('main');
    if (main) main.scrollTop = 0;
    loadProvider('museum');
  }
  function setWeather(value) {
    var point = Stevie.lifestyle.coords(value);
    if (!point) { note('Enter latitude and longitude separated by a comma.'); return; }
    save({weatherLocation: point.lat + ',' + point.lon});
  }
  function importFile(kind) {
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = kind === 'memories' ? 'image/jpeg,image/png,image/webp' : kind === 'today' ? '.ics,text/calendar' : '.json,application/json';
    input.multiple = kind === 'memories';
    input.addEventListener('change', function () {
      if (!input.files || !input.files.length) return;
      function imported(count) { note(count + ' items imported for this session.'); loadProvider(kind); }
      function failed(error) { note(error.message || 'The selected file could not be imported.'); }
      if (kind === 'memories') {
        services.life.photos(input.files, memoryAlbum, store.get().retainPhotos).then(imported).catch(function (error) {
          failed(error);
          loadProvider(kind);
        });
        return;
      }
      if (input.files[0].size > 512 * 1024) { note('Select an export under 512 KiB.'); return; }
      var reader = new window.FileReader();
      reader.onload = function () {
        try { imported(services.life[kind === 'today' ? 'calendar' : 'fixtures'](reader.result)); }
        catch (error) { failed(error); }
      };
      reader.onerror = function () { note('The selected file could not be read.'); };
      reader.readAsText(input.files[0]);
    });
    input.style.display = 'none';
    input.id = 'import-picker';
    var previous = document.getElementById('import-picker');
    if (previous) previous.parentNode.removeChild(previous);
    document.body.appendChild(input);
    try { input.click(); } catch (error) { note('Local file selection is unavailable on this platform.'); }
  }
  function disconnect(id) {
    if (id === 'connect') { services.bridge.disconnect(); services.images.clear(); loadProvider('homeControl'); }
    else if (id === 'memories') {
      selectedAlbum = '';
      services.life.clearPhotos().then(function () { loadProvider(id); }).catch(function () { note('Could not clear the retained albums.'); });
      return;
    } else services.life.disconnect(id);
    if (id === 'today') save({weatherLocation: '', calendarFeeds: false});
    if (id === 'sports') save({sportsLive: false});
    loadProvider(id);
  }
  function clearCaches() {
    services.images.clear();
    services.life.clear();
    note('Image and forecast caches cleared.');
    render();
  }
  function pair(code) {
    services.bridge.pair(code.trim()).then(function () {
      note('Paired for this session.');
      loadProvider('connect');
      loadProvider('homeControl');
    }).catch(function () { note('Pairing failed. Start the optional bridge and use an unused screen code.'); });
  }
  function sync() {
    services.bridge.read('preferences').then(function (payload) {
      if (!payload || !payload.preferences || !Object.keys(payload.preferences).length) {
        note('There are no companion changes to apply.');
        return;
      }
      var changes = {};
      if (payload.preferences.artworkId && /^(cma|nga)-[0-9]{1,12}$/.test(payload.preferences.artworkId) &&
        (store.get().museum || payload.preferences.museum === true)) {
        changes.favourites = Stevie.ui.toggle(store.get().favourites, payload.preferences.artworkId);
        if (store.get().favourites.indexOf(payload.preferences.artworkId) >= 0) delete changes.favourites;
      }
      ['layout', 'motion', 'clock', 'contrast', 'matte', 'artworkMode', 'crop', 'rotationMode', 'dock', 'dockConfigured', 'museum', 'briefing', 'sportsLive', 'calendarFeeds'].forEach(function (key) {
        if (Object.prototype.hasOwnProperty.call(payload.preferences, key)) changes[key] = payload.preferences[key];
      });
      show({type: 'confirm', title: 'Apply companion preferences?',
        description: 'Review the staged Gallery, display, dock and permission settings before applying. A selected artwork is saved to Favourites.', confirm: 'Apply',
        apply: function () { save(changes); }});
    }).catch(function () { note('Companion preferences are unavailable. Pair again if the session has expired.'); });
  }
  function show(details) {
    details.returnTo = activeId();
    overlay = details;
    render('overlay-entry');
  }
  function closeOverlay() {
    var focus = overlay.returnTo;
    overlay = null;
    clearTimeout(viewerTimer);
    stopAudio();
    render(focus);
  }
  function edit(title, value, limit, apply) {
    show({type: 'keyboard', title: title, value: value, limit: limit, apply: apply});
  }
  var audio;
  function stopAudio() { if (audio) { audio.pause(); audio = null; } }
  function toggleAudio() {
    if (audio) { stopAudio(); render('viewer-audio'); return; }
    var player = new window.Audio('assets/ambient/forest-air.wav');
    audio = player;
    player.loop = true;
    player.volume = store.get().ambientVolume / 100;
    var playing = player.play();
    if (playing && playing.catch) playing.catch(function () {
      if (audio === player) { stopAudio(); if (overlay) render('viewer-audio'); }
    });
    render('viewer-audio');
  }
  function rotationPool(options) {
    if (!options.rotation || store.get().rotationMode !== 'favourites') return options.rotation;
    var favourites = store.get().favourites;
    var filtered = options.rotation.filter(function (item) { return favourites.indexOf(item.id) >= 0; });
    return filtered.length ? filtered : options.rotation;
  }
  function prefetch(pool, item) {
    if (!pool || !c.online() || !services.bridge.paired()) return;
    var next = pool.filter(function (choice) { return choice.remote && choice.id !== item.id; })[0];
    if (next) services.images.read(next.image).catch(function () {});
  }
  var viewerTimer;
  function wakeViewer() {
    if (!overlay || overlay.type !== 'viewer') return;
    var viewer = root.querySelector('.viewer');
    if (!viewer) return;
    clearTimeout(viewerTimer);
    viewer.classList.remove('viewer-idle');
    viewerTimer = setTimeout(function () {
      if (root.contains(viewer)) viewer.classList.add('viewer-idle');
    }, 7000);
  }
  function display(item, options) {
    options = options || {};
    show({type: 'viewer', item: item, ambient: options.ambient, rotation: rotationPool(options) || null,
      paused: false, slideshow: options.slideshow, slideIndex: 0, nextSlide: Date.now() + 15000});
    if (options.track && item.id) {
      var history = store.get().artHistory.filter(function (id) { return id !== item.id; });
      store.update({artHistory: [item.id].concat(history).slice(0, 40)});
      if (current.view.indexOf('history:') !== 0) delete feeds.galleryHistory;
    }
    prefetch(rotationPool(options), item);
    if (options.rotation) {
      var existing = store.get().rotation;
      store.update({rotation: {at: Date.now(), slot: Stevie.connectedCore.slot(Date.now()), id: item.id,
        history: [item.id].concat(existing ? existing.history : []).slice(0, 24)}});
    }
  }
  function runRotation() {
    if (overlay && overlay.slideshow && !overlay.paused && !document.hidden && document.hasFocus() &&
      Date.now() >= overlay.nextSlide) {
      overlay.slideIndex = (overlay.slideIndex + 1) % overlay.slideshow.length;
      overlay.item = overlay.slideshow[overlay.slideIndex];
      overlay.nextSlide = Date.now() + 15000;
      render();
      return;
    }
    if (!overlay || !overlay.rotation || overlay.paused || document.hidden || !document.hasFocus()) return;
    var selection = Stevie.connectedCore.rotation(Date.now(), store.get().rotation, overlay.rotation, true);
    if (!selection) return;
    overlay.item = selection.item;
    prefetch(overlay.rotation, overlay.item);
    store.update({rotation: selection.state});
    render();
  }
  function reset() {
    show({type: 'confirm', title: 'Reset preferences?', description: 'This clears the StevieTVOS dock, favourites, aliases and settings.',
      confirm: 'Reset', apply: function () {
        disconnect('today');
        disconnect('sports');
        disconnect('memories');
        disconnect('connect');
        clearCaches();
        museumView = false;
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
      c.attach(image, overlay.item, true);
      var preferences = store.get();
      var crop = preferences.crop;
      if (preferences.artworkMode === 'matte' || preferences.artworkMode === 'automatic' &&
        (overlay.item.remote && (!overlay.item.width || overlay.item.width / overlay.item.height < 1.5))) {
        dialog.classList.add('viewer-matte');
        if (overlay.item.tone === 'dark') dialog.classList.add('viewer-matte-dark');
      }
      if (crop === 'fit' || overlay.item.personal) dialog.classList.add('viewer-contain');
      if (crop === 'top' || crop === 'bottom') image.style.objectPosition = 'center ' + crop;
      image.addEventListener('error', function () { image.alt = 'This image could not be loaded.'; });
      return R.append(dialog, image, R.append(R.node('div', 'viewer-actions'),
        R.button('viewer-close', 'Back to details', closeOverlay, '', true),
        overlay.ambient ? R.button('viewer-audio', audio ? 'Mute' : 'Play ambient audio', toggleAudio) : null,
        overlay.ambient ? R.button('viewer-volume', 'Volume · ' + preferences.ambientVolume + '%', function () {
          var level = preferences.ambientVolume === 45 ? 15 : preferences.ambientVolume + 15;
          if (store.update({ambientVolume: level}) && audio) audio.volume = level / 100;
          render('viewer-volume');
        }) : null,
        overlay.rotation || overlay.slideshow ? R.button('viewer-pause', overlay.paused ? 'Resume rotation' : 'Pause rotation', function () {
          overlay.paused = !overlay.paused;
          render('viewer-pause');
        }) : null));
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
    'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-.,'.split('').forEach(function (letter, index) {
      keys.appendChild(R.button('key-' + letter, letter, function () { update(overlay.value + letter); }, '', index === 0));
    });
    return R.append(dialog, R.append(panel, output, keys, R.actions(
      R.button('key-space', 'Space', function () { update(overlay.value + ' '); }),
      R.button('key-delete', 'Delete', function () { update(overlay.value.slice(0, -1)); }),
      R.button('key-clear', 'Clear', function () { update(''); }),
      R.button('key-done', 'Done', confirm, 'primary'), cancel)));
  }
  root.addEventListener('mousemove', wakeViewer);
  document.addEventListener('keydown', function (event) {
    var viewer = overlay && overlay.type === 'viewer' && root.querySelector('.viewer');
    var idle = viewer && viewer.classList.contains('viewer-idle');
    if (viewer) wakeViewer();
    if (idle && (event.key === 'Enter' || event.keyCode === 13)) { event.preventDefault(); return; }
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
      else if (event.key && /^[a-z0-9 .,\-]$/i.test(event.key) && !event.altKey && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        overlay.update(overlay.value + event.key);
      }
    }
  });
  function connectivityChanged() {
    Object.keys(feeds).forEach(function (id) {
      if (providers[id].network || id === 'today' || id === 'homeControl' || id === 'sports') loadProvider(id);
    });
    if (!overlay) render();
  }
  window.addEventListener('online', connectivityChanged);
  window.addEventListener('offline', connectivityChanged);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) {
      clock();
      runRotation();
      if (platform.mode === 'tizen' && !overlay && (current.id === 'watch' || current.id === 'home')) {
        loadDevice('apps');
        loadDevice('sources');
      }
    } else if (audio) { stopAudio(); render(); }
  });
  function tick() { clock(); runRotation(); setTimeout(tick, 15000); }
  services.images.resize(store.get().cacheQuota * 1048576);
  buildShell();
  render('home-hdmi');
  prepare('home');
  tick();
  loadDevice('apps');
  loadDevice('sources');
}());
