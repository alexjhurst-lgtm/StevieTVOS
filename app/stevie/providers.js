(function () {
  'use strict';
  // A provider returns a Promise<Result<T>>. See docs/engineering/WP01-ARCHITECTURE.md.
  function result(status, data, message) {
    return {status: status, data: data, message: message || '', updatedAt: status === 'ready' ? new Date().toISOString() : null};
  }
  function unavailable(message) {
    return {read: function () { return Promise.resolve(result('unavailable', null, message)); }};
  }
  function create(wallpapers, credits) {
    credits = credits || {};
    var collection = wallpapers.map(function (item) {
      var attribution = credits[item.id] || [];
      return {
        id: item.id, title: item.name, image: item.src, thumbnail: item.thumb,
        tone: item.tone, collection: 'Bundled photography', rights: 'Unsplash License',
        credit: attribution[0] || '', source: attribution[1] || ''
      };
    });
    return {
      gallery: {read: function (query) {
        var term = (query.search || '').toLowerCase();
        var matches = collection.filter(function (item) {
          return item.title.toLowerCase().indexOf(term) >= 0;
        });
        var offset = typeof query.cursor === 'string' && /^\d+$/.test(query.cursor) ? Number(query.cursor) : 0;
        var limit = Math.min(50, Math.max(1, Math.floor(query.limit || 24)));
        var items = matches.slice(offset, offset + limit);
        var nextCursor = offset + limit < matches.length ? String(offset + limit) : null;
        return Promise.resolve(result(items.length ? 'ready' : 'empty', {items: items, nextCursor: nextCursor}));
      }},
      today: unavailable('Weather and calendar providers are awaiting configuration.'),
      sports: unavailable('A sports data provider is required for teams, fixtures and golf.'),
      homeControl: unavailable('Pair a supported home hub when the integration becomes available.'),
      ambient: {read: function () {
        return Promise.resolve(result('ready', collection.slice(0, 4)));
      }},
      memories: unavailable('An authorised photo source is required to browse albums.'),
      connect: unavailable('Companion pairing is unavailable in this build.')
    };
  }
  function read(provider, query, online) {
    if (provider.network && !online) return Promise.resolve(result('offline', null, 'Reconnect to try again.'));
    return Promise.resolve().then(function () { return provider.read(query); }).then(function (response) {
      if (!response || ['ready', 'empty', 'offline', 'unavailable', 'error', 'stale'].indexOf(response.status) < 0) {
        return result('error', null, 'The provider returned an invalid response.');
      }
      return response;
    }, function () { return result('error', null, 'The provider could not respond. Please retry.'); });
  }
  Stevie.providers = {create: create, read: read};
}());
