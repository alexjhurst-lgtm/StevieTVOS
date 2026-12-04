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
      if (bridge.paired()) {
        images.read(url).then(function (blob) {
          if (!document.documentElement.contains(image)) return;
          var local = window.URL.createObjectURL(blob);
          function release() { window.URL.revokeObjectURL(local); }
          image.addEventListener('load', release);
          image.addEventListener('error', release);
          image.src = local;
        }).catch(function () {
          if (online && document.documentElement.contains(image)) image.src = url;
          else image.alt = 'Artwork unavailable offline';
        });
      } else if (online) image.src = url;
      else image.alt = 'Artwork unavailable offline';
      image.referrerPolicy = 'no-referrer';
      if (full && url !== item.thumbnail) {
        image.addEventListener('error', function smaller() {
          image.removeEventListener('error', smaller);
          if (online) image.src = item.thumbnail;
        });
      }
    }
    return {bridge: bridge, life: life, images: images, museum: gallery, connect: connected, attach: attach};
  }
  Stevie.services = {create: create};
}());
