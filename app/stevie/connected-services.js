(function () {
  'use strict';
  function create() {
    var request = Stevie.connectedCore.request;
    var bridge = Stevie.bridgeClient.create(request);
    var life = Stevie.lifestyle.create(request, bridge);
    var images = Stevie.imageCache.create(bridge.image);
    var gallery = {
      read: function (query) {
        return Stevie.catalogue.load().then(function (rows) {
          var page = Stevie.catalogue.search(rows, query);
          return {status: page.items.length ? 'ready' : 'empty', data: page,
            message: page.items.length ? '' : 'No museum works match this selection.', updatedAt: null};
        });
      }
    };
    function connected() {
      return {status: bridge.paired() ? 'ready' : 'unavailable',
        message: bridge.paired() ? 'Paired for this session · home discovery and display preferences' :
          'Use the optional same-origin bridge for household pairing.',
        data: {sections: {Pairing: bridge.paired() ? 'Session active' : 'Pair with a one-time code',
          Permissions: 'Read-only device discovery and reviewed display settings'}, rows: {}}};
    }
    function attach(image, item, full, online) {
      if (!item.remote) { image.src = full ? item.image : item.thumbnail; return; }
      image.referrerPolicy = 'no-referrer';
      var url = full ? item.image : item.thumbnail;
      function unavailable() {
        image.alt = online ? 'Artwork image unavailable' : 'Artwork unavailable offline';
        image.setAttribute('data-art-unavailable', '');
      }
      function direct(candidate, fallback) {
        if (!online) { unavailable(); return; }
        image.onerror = fallback;
        image.src = candidate;
      }
      function load(candidate, retry) {
        var fallback = retry && full && candidate !== item.thumbnail ?
          function () { load(item.thumbnail, false); } : unavailable;
        if (!bridge.paired()) {
          direct(candidate, fallback);
          return;
        }
        images.read(candidate, online).then(function (blob) {
          if (!document.documentElement.contains(image)) return;
          var local = window.URL.createObjectURL(blob);
          function release() { window.URL.revokeObjectURL(local); }
          image.onload = release;
          image.onerror = function () { release(); direct(candidate, fallback); };
          image.src = local;
        }).catch(function () {
          if (document.documentElement.contains(image)) direct(candidate, fallback);
        });
      }
      load(url, true);
    }
    return {bridge: bridge, life: life, images: images, museum: gallery, connect: connected, attach: attach};
  }
  Stevie.services = {create: create};
}());
