(function () {
  'use strict';
  var cma = 'https://openaccess-cdn.clevelandart.org/';
  var nga = 'https://api.nga.gov/iiif/';
  var categories = ['Paintings', 'Landscapes', 'Abstract', 'Architecture', 'Photography',
    'Botanical', 'Modern & contemporary', 'Classical painting', 'Drawings', 'Prints'];
  var pending;
  function script(filename, property) {
    if (window[property]) return Promise.resolve(window[property]);
    return new Promise(function (resolve, reject) {
      var file = document.createElement('script');
      file.src = 'assets/collections/' + filename;
      file.onload = function () { resolve(window[property] || []); };
      file.onerror = function () {
        file.parentNode.removeChild(file);
        reject(new Error('Catalogue could not be loaded'));
      };
      document.head.appendChild(file);
    });
  }
  function load() {
    if (!pending) pending = Promise.all([script('cleveland.js', 'StevieCleveland'), script('national-gallery.js', 'StevieNationalGallery')])
      .then(function (sources) {
        // Interleave the two leading selections so discovery shows both museums.
        var rows = [];
        sources[1].forEach(function (row, index) {
          if (index < sources[0].length) rows.push(sources[0][index]);
          rows.push(row);
        });
        return rows;
      }).catch(function (error) { pending = null; throw error; });
    return pending;
  }
  function isNGA(row) { return row.length === 9; }
  function key(row) { return (isNGA(row) ? 'nga-' : 'cma-') + row[0]; }
  function theme(row) { return row[isNGA(row) ? 8 : 7] || row[5]; }
  function artwork(row) {
    var national = isNGA(row), accession = row[1];
    var prefix = national ? nga + accession + '/full/' : cma + accession + '/' + accession;
    var dark = /night|dusk|evening|moon|storm/i.test(row[2]);
    return {
      id: key(row), title: row[2], credit: row[3] || 'Unknown maker', date: row[4],
      category: row[5], theme: theme(row), tone: dark ? 'dark' : 'light',
      collection: national ? 'National Gallery of Art' : 'The Cleveland Museum of Art', rights: 'CC0 1.0',
      source: national ? 'https://www.nga.gov/artworks/' + row[0] : 'https://www.clevelandart.org/art/' + accession,
      thumbnail: prefix + (national ? '!640,420/0/default.jpg' : '_web.jpg'),
      image: prefix + (national ? '!3840,3840/0/default.jpg' : row[6] ? '_print.jpg' : '_web.jpg'),
      width: national ? row[6] : null, height: national ? row[7] : null, remote: true
    };
  }
  function landscapeRank(row) {
    if (!isNGA(row) || !row[6] || !row[7]) return 1;
    if (row[6] < row[7]) return 0;
    var ratio = row[6] / row[7];
    if (ratio >= 1.45 && ratio <= 2.15 && row[6] >= 3840 && row[7] >= 2160) return 4;
    return ratio >= 1.35 && ratio <= 2.4 ? 3 : 2;
  }
  function search(rows, query) {
    var terms = (query.search || '').toLowerCase().trim().split(/\s+/);
    var category = query.category, ids = query.ids, byId = Object.create(null);
    if (ids) ids.forEach(function (id) { byId[id] = true; });
    var offset = /^\d+$/.test(query.cursor || '') ? Number(query.cursor) : 0;
    var limit = Math.min(ids ? 100 : 24, Math.max(1, Math.floor(query.limit || 12)));
    var matched = rows.filter(function (row) {
      if (ids && !byId[key(row)] || category && row[5] !== category && theme(row) !== category) return false;
      var searchable = (row.slice(2, 6).join(' ') + ' ' + theme(row)).toLowerCase();
      return terms.every(function (term) { return searchable.indexOf(term) >= 0; });
    });
    if (category === 'Landscapes') {
      // Keep source order within each aspect/size class, including on older Tizen engines.
      var ranks = [[], [], [], [], []];
      matched.forEach(function (row) { ranks[landscapeRank(row)].push(row); });
      matched = ranks[4].concat(ranks[3], ranks[2], ranks[1], ranks[0]);
    }
    return {items: matched.slice(offset, offset + limit).map(artwork), total: matched.length,
      nextCursor: offset + limit < matched.length ? String(offset + limit) : null};
  }
  Stevie.catalogue = {load: load, search: search, categories: categories};
}());
