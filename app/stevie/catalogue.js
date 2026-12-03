(function () {
  'use strict';
  var cdn = 'https://openaccess-cdn.clevelandart.org/';
  var categories = ['Paintings', 'Drawings', 'Prints', 'Photography', 'Textiles', 'Objects'];
  var pending;
  function load() {
    if (window.StevieCleveland) return Promise.resolve(window.StevieCleveland);
    if (pending) return pending;
    pending = new Promise(function (resolve, reject) {
      var file = document.createElement('script');
      file.src = 'assets/collections/cleveland.js';
      file.onload = function () { resolve(window.StevieCleveland || []); };
      file.onerror = function () {
        file.parentNode.removeChild(file);
        pending = null;
        reject(new Error('Catalogue could not be loaded'));
      };
      document.head.appendChild(file);
    });
    return pending;
  }
  function artwork(row) {
    var accession = row[1], prefix = cdn + accession + '/' + accession;
    return {
      id: 'cma-' + row[0], title: row[2], credit: row[3] || 'Unknown maker', date: row[4],
      category: row[5], collection: 'The Cleveland Museum of Art', rights: 'CC0 1.0',
      source: 'https://www.clevelandart.org/art/' + accession, thumbnail: prefix + '_web.jpg',
      image: prefix + (row[6] ? '_print.jpg' : '_web.jpg'), remote: true
    };
  }
  function search(rows, query) {
    var terms = (query.search || '').toLowerCase().trim().split(/\s+/);
    var category = query.category;
    var ids = query.ids;
    var byId = Object.create(null);
    if (ids) ids.forEach(function (id) { byId[id] = true; });
    var offset = /^\d+$/.test(query.cursor || '') ? Number(query.cursor) : 0;
    var limit = Math.min(ids ? 100 : 24, Math.max(1, Math.floor(query.limit || 12)));
    var matched = rows.filter(function (row) {
      if (ids && !byId['cma-' + row[0]] || category && row[5] !== category) return false;
      var searchable = row.slice(2, 6).join(' ').toLowerCase();
      return terms.every(function (term) { return searchable.indexOf(term) >= 0; });
    });
    return {
      items: matched.slice(offset, offset + limit).map(artwork), total: matched.length,
      nextCursor: offset + limit < matched.length ? String(offset + limit) : null
    };
  }
  Stevie.catalogue = {load: load, search: search, categories: categories, cdn: cdn};
}());
