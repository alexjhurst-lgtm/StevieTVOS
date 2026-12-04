(function () {
  'use strict';
  var token = '';
  var expiry = 0;
  var expiryTimer = null;
  var pairing = document.getElementById('pair');
  var preferences = document.getElementById('preferences');
  var code = document.getElementById('code');
  var result = document.getElementById('result');
  var chosen = '', nextCursor = null, searchKey = '', lookup = 0;
  function field(id) { return document.getElementById(id); }

  function api(resource, body) {
    return new Promise(function (resolve, reject) {
      var xhr = new window.XMLHttpRequest();
      xhr.open(body ? 'POST' : 'GET', '/api/stevie/' + resource, true);
      xhr.responseType = 'json';
      xhr.timeout = 8000;
      if (body) xhr.setRequestHeader('Content-Type', 'application/json');
      if (token) xhr.setRequestHeader('Authorization', 'Bearer ' + token);
      xhr.onload = function () {
        if (xhr.status === 200) resolve(xhr.response);
        else reject(new Error('Request rejected'));
      };
      xhr.onerror = xhr.ontimeout = reject;
      xhr.send(body ? JSON.stringify(body) : null);
    });
  }

  function revoke(message) {
    token = '';
    expiry = 0;
    clearTimeout(expiryTimer);
    expiryTimer = null;
    preferences.hidden = true;
    pairing.hidden = false;
    result.textContent = message;
    code.focus();
  }

  pairing.addEventListener('submit', function (event) {
    event.preventDefault();
    var value = code.value;
    code.value = '';
    api('pair', {role: 'companion', code: value}).then(function (session) {
      token = session.token;
      expiry = session.expires;
      expiryTimer = setTimeout(function () { revoke('Session expired.'); }, Math.max(0, expiry - Date.now()));
      pairing.hidden = true;
      preferences.hidden = false;
      document.getElementById('layout').focus();
      result.textContent = 'Paired for this session.';
    }).catch(function () { result.textContent = 'Pairing failed. Use an unused companion code from the local bridge.'; });
  });

  preferences.addEventListener('submit', function (event) {
    event.preventDefault();
    if (!token || expiry <= Date.now()) { revoke('Session expired.'); return; }
    var changes = {
      layout: field('layout').value, motion: field('motion').value,
      clock: field('clock').checked, contrast: field('contrast').checked, matte: field('matte').checked,
      artworkMode: field('matte').checked ? 'matte' : field('artworkMode').value,
      crop: field('crop').value, rotationMode: field('rotationMode').value,
      museum: field('museum').checked, briefing: field('briefing').checked,
      sportsLive: field('sportsLive').checked, calendarFeeds: field('calendarFeeds').checked
    };
    if (field('dockConfigured').checked) {
      var dock = field('dock').value.split(/\s+/).filter(Boolean);
      if (dock.length > 8 || dock.some(function (id) { return !/^[a-z0-9_.-]{1,100}$/i.test(id); })) {
        result.textContent = 'Use up to eight installed app IDs.';
        return;
      }
      changes.dock = dock;
      changes.dockConfigured = true;
    }
    if (chosen) changes.artworkId = chosen;
    api('preferences', changes).then(function () { result.textContent = 'Ready for review in Connect on the screen.'; })
      .catch(function () { result.textContent = 'Preferences could not be staged.'; });
  });

  function browse(more) {
    if (!token || expiry <= Date.now()) { revoke('Session expired.'); return; }
    if (!more) searchKey = field('art-query').value.trim();
    var stamp = ++lookup;
    Stevie.catalogue.load().then(function (rows) {
      if (stamp !== lookup) return;
      var page = Stevie.catalogue.search(rows, {search: searchKey, cursor: more ? nextCursor : '', limit: 10});
      nextCursor = page.nextCursor;
      var list = field('art-results');
      list.textContent = '';
      page.items.forEach(function (item) {
        var button = document.createElement('button');
        button.type = 'button';
        if (field('museum').checked) {
          var image = document.createElement('img');
          image.src = item.thumbnail;
          image.alt = '';
          image.loading = 'lazy';
          image.referrerPolicy = 'no-referrer';
          button.appendChild(image);
        }
        button.appendChild(document.createTextNode(item.title + ' · ' + item.collection));
        button.addEventListener('click', function () {
          chosen = item.id;
          field('art-choice').textContent = 'Selected for screen review: ' + item.title;
        });
        list.appendChild(button);
      });
      field('next-art').hidden = !nextCursor;
      if (!page.items.length) list.textContent = 'No artwork matches.';
    }).catch(function () { field('art-results').textContent = 'Catalogue unavailable.'; });
  }
  field('search-art').addEventListener('click', function () { browse(false); });
  field('next-art').addEventListener('click', function () { browse(true); });
  field('diagnostics').addEventListener('click', function () {
    api('diagnostics').then(function (data) {
      field('diagnostics-status').textContent = [
        data.lan ? 'Paired over local HTTPS' : 'Paired on loopback',
        data.home ? 'Home Assistant configured' : 'Home Assistant unconfigured',
        data.calendar ? 'Calendar configured' : 'Calendar unconfigured',
        data.football ? 'Football configured' : 'Football unconfigured'
      ].join(' · ');
    }).catch(function () { field('diagnostics-status').textContent = 'Bridge unavailable. Pair again.'; });
  });

  document.getElementById('disconnect').addEventListener('click', function () {
    api('disconnect', {}).then(function () { revoke('Disconnected.'); }, function () {
      revoke('Disconnected locally. The bridge session expires automatically.');
    });
  });
}());
