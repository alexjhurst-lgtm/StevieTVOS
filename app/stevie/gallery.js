(function () {
  'use strict';
  var U = Stevie.ui;
  var node = U.node;
  var append = U.append;
  var button = U.button;
  var actions = U.actions;
  var head = U.head;
  var status = U.status;
  var grid = U.grid;
  var toggle = U.toggle;
  function picture(c, item, route, prefix, featured) {
    var control = button('picture-' + item.id, '', function () { c.go(route, (prefix || 'picture:') + item.id); }, 'picture');
    var image = node('img');
    image.alt = '';
    image.loading = 'lazy';
    c.attach(image, item, featured && !item.remote);
    if (item.remote) control.classList.add('museum-picture');
    return append(control, image, append(node('span', 'art-caption'), node('strong', '', item.title),
      item.remote && item.credit ? node('small', '', item.credit.split(' (')[0]) : null));
  }
  function providerState(c, id, response) {
    var headings = {loading: 'Loading', empty: 'Nothing to show', offline: 'Offline', unavailable: 'Unavailable', error: 'Something went wrong', stale: 'Previously loaded'};
    return status(headings[response.status] || 'Available', response.message || 'There are no items here yet.',
      response.status === 'error' || response.status === 'offline' || response.status === 'stale' ?
        button('retry-provider', 'Retry', function () { c.loadProvider(id); }) : null);
  }
  function gallery(c, view, ambient) {
    var id = ambient ? 'ambient' : 'gallery';
    var favouriteDetail = view && view.indexOf('favourite:') === 0;
    var favourites = view === 'favourites' || favouriteDetail;
    var historyDetail = view && view.indexOf('history:') === 0;
    var viewed = view === 'history' || historyDetail;
    var museum = !ambient && !favourites && !viewed && c.museum();
    var provider = favourites ? 'galleryFavourites' : viewed ? 'galleryHistory' : museum ? 'museum' : id;
    var response = c.feed(provider);
    var items = response.data ? (ambient ? response.data : response.data.items) : [];
    var prefs = c.prefs();
    var out = node('div', ambient ? 'gallery-stage ambient-stage' : 'gallery-stage');
    if (view && (view.indexOf('picture:') === 0 || favouriteDetail || historyDetail)) {
      var selected = items.filter(function (item) { return item.id === view.split(':')[1]; })[0];
      if (!selected) return append(out, head(ambient ? 'Ambient' : 'Gallery', 'Bundled photography'), providerState(c, provider, response),
        actions(button('picture-back', 'Back', c.back)));
      var image = node('img');
      c.attach(image, selected, true);
      image.alt = selected.title;
      var favourite = prefs.favourites.indexOf(selected.id) >= 0;
      var panel = actions(button('view-picture', ambient ? 'Start scene' : 'View full screen', function () { c.display(selected, {ambient: ambient, track: !ambient}); }, 'primary', true),
        (items.length > 1 || ambient) ? button('rotate-preview', 'Start four-hour rotation', function () {
          c.display(selected, {ambient: ambient, rotation: items, track: !ambient});
        }) : null,
        ambient ? null : button('favourite-picture', favourite ? 'Remove favourite' : 'Add favourite', function () {
          c.save({favourites: toggle(prefs.favourites, selected.id)});
        }), button('picture-back', 'Back', c.back));
      return append(out, head(selected.title, [selected.credit, selected.date, selected.collection, selected.rights, 'In-app display'].filter(Boolean).join(' · ')),
        append(node('div', 'detail art-detail'), image, append(node('div', 'art-detail-actions'), panel)),
        selected.remote ? node('p', 'muted', [selected.width ? selected.width + ' × ' + selected.height + ' source pixels' : 'Source dimensions unavailable',
          selected.source].join(' · ')) : null);
    }
    if (favourites) items = items.filter(function (item) { return prefs.favourites.indexOf(item.id) >= 0; });
    append(out, head(ambient ? 'Ambient' : favourites ? 'Favourites' : viewed ? 'Recently viewed' : 'Gallery',
      ambient ? 'Full-screen scenes and optional audio while StevieTVOS is open.' :
        museum ? 'Cleveland Museum of Art & National Gallery of Art · CC0' : 'Photography selected for the screen.'),
      ambient ? null : actions(favourites || viewed ? null : button('gallery-search', c.search ? 'Search: ' + c.search : 'Search collection', function () {
        c.edit('Search collection', c.search, 32, c.searchGallery);
      }), !favourites && !viewed && c.search ? button('gallery-clear', 'Clear search', function () { c.searchGallery(''); }) : null,
      prefs.museum && !favourites && !viewed ? button('museum-switch', museum ? 'Bundled photography' : 'Museum collection', c.chooseMuseum) : null,
      museum ? button('museum-category', c.category() || 'All categories', c.changeCategory) : null,
      !viewed ? button('gallery-favourites', favourites ? 'Back to collection' : 'Favourites', function () {
        if (favourites) c.back();
        else c.go('gallery', 'favourites');
      }) : null,
      !favourites ? button('gallery-history', viewed ? 'Back to collection' : 'Recently viewed', function () {
        if (viewed) c.back();
        else c.go('gallery', 'history');
      }) : null));
    if (response.status === 'stale') append(out, providerState(c, provider, response));
    if (museum && response.data) append(out, node('p', 'picture-caption', response.data.total + ' works · Page ' + (c.museumPage() + 1)));
    append(out, items.length ? grid(items.map(function (item, index) { return picture(c, item, id, favourites ? 'favourite:' : viewed ? 'history:' : 'picture:', index === 0); }), 'gallery-grid') :
      response.status === 'ready' ? (viewed ? status('No recent views', 'Open a photograph full screen to add it here.') :
        status('No favourites here', 'Add favourites from a photograph’s detail screen.')) : providerState(c, provider, response));
    if (museum && response.data) append(out, actions(
      c.museumPage() > 0 ? button('museum-prev', 'Previous page', function () { c.movePage(-1); }) : null,
      response.data.nextCursor ? button('museum-next', 'Next page', function () { c.movePage(1); }) : null));
    return out;
  }
  Stevie.gallery = {render: gallery, providerState: providerState};
}());
