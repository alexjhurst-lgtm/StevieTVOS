(function () {
  'use strict';
  var token = '';
  var expiry = 0;
  var expiryTimer = null;
  var pairing = document.getElementById('pair');
  var preferences = document.getElementById('preferences');
  var code = document.getElementById('code');
  var result = document.getElementById('result');

  function post(resource, body) {
    return new Promise(function (resolve, reject) {
      var xhr = new window.XMLHttpRequest();
      xhr.open('POST', '/api/stevie/' + resource, true);
      xhr.responseType = 'json';
      xhr.timeout = 8000;
      xhr.setRequestHeader('Content-Type', 'application/json');
      if (token) xhr.setRequestHeader('Authorization', 'Bearer ' + token);
      xhr.onload = function () {
        if (xhr.status === 200) resolve(xhr.response);
        else reject(new Error('Request rejected'));
      };
      xhr.onerror = xhr.ontimeout = reject;
      xhr.send(JSON.stringify(body));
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
    post('pair', {role: 'companion', code: value}).then(function (session) {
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
    post('preferences', {
      layout: document.getElementById('layout').value,
      motion: document.getElementById('motion').value,
      clock: document.getElementById('clock').checked,
      contrast: document.getElementById('contrast').checked,
      matte: document.getElementById('matte').checked
    }).then(function () { result.textContent = 'Ready for review in Connect on the screen.'; })
      .catch(function () { result.textContent = 'Preferences could not be staged.'; });
  });

  document.getElementById('disconnect').addEventListener('click', function () {
    post('disconnect', {}).then(function () { revoke('Disconnected.'); }, function () {
      revoke('Disconnected locally. The bridge session expires automatically.');
    });
  });
}());
