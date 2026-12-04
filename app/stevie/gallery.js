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
  function picture(c, item, route) {
    var control = button('picture-' + item.id, '', function () { c.go(route, (c.favouritesView() ? 'favourite:' : 'picture:') + item.id); }, 'picture');
    var image = node('img');
    image.src = item.thumbnail;
    image.alt = '';
    image.loading = 'lazy';
    return append(control, image, node('strong', '', item.title));
  }
  function providerState(c, id, response) {
    var headings = {loading: 'Loading', empty: 'Nothing to show', offline: 'Offline', unavailable: 'Unavailable', error: 'Something went wrong', stale: 'Previously loaded'};
    return status(headings[response.status] || 'Available', response.message || 'There are no items here yet.',
      response.status === 'error' || response.status === 'offline' ?
        button('retry-provider', 'Retry', function () { c.loadProvider(id); }) : null);
  }
  function gallery(c, view, ambient) {
    var id = ambient ? 'ambient' : 'gallery';
    var favouriteDetail = view && view.indexOf('favourite:') === 0;
    var favourites = view === 'favourites' || favouriteDetail;
    var provider = favourites ? 'galleryFavourites' : id;
    var response = c.feed(provider);
    var items = response.data ? (ambient ? response.data : response.data.items) : [];
    var prefs = c.prefs();
    var out = node('div');
    if (view && (view.indexOf('picture:') === 0 || favouriteDetail)) {
      var selected = items.filter(function (item) { return item.id === view.split(':')[1]; })[0];
      if (!selected) return append(out, head(ambient ? 'Ambient' : 'Gallery', 'Bundled photography'), providerState(c, provider, response),
        actions(button('picture-back', 'Back', c.back)));
      var image = node('img');
      image.src = selected.image;
      image.alt = selected.title;
      var favourite = prefs.favourites.indexOf(selected.id) >= 0;
      var panel = actions(button('view-picture', ambient ? 'Start scene' : 'View full screen', function () { c.display(selected); }, 'primary', true),
        ambient ? null : button('favourite-picture', favourite ? 'Remove favourite' : 'Add favourite', function () {
          c.save({favourites: toggle(prefs.favourites, selected.id)});
        }), button('picture-back', 'Back', c.back));
      return append(out, head(selected.title, [selected.credit, selected.rights, 'In-app display'].filter(Boolean).join(' · ')),
        append(node('div', 'detail'), image, panel));
    }
    if (favourites) items = items.filter(function (item) { return prefs.favourites.indexOf(item.id) >= 0; });
    append(out, head(ambient ? 'Ambient' : favourites ? 'Favourites' : 'Gallery',
      ambient ? 'Quiet full-screen scenes while StevieTVOS is open.' : 'Browse the offline photography collection.'),
      ambient ? null : actions(favourites ? null : button('gallery-search', c.search ? 'Search: ' + c.search : 'Search collection', function () {
        c.edit('Search collection', c.search, 32, c.searchGallery);
      }), !favourites && c.search ? button('gallery-clear', 'Clear search', function () { c.searchGallery(''); }) : null,
      button('gallery-favourites', favourites ? 'All photographs' : 'Favourites', function () {
        if (favourites) c.back();
        else c.go('gallery', 'favourites');
      })));
    if (response.status === 'stale') append(out, providerState(c, provider, response));
    return append(out, items.length ? grid(items.map(function (item) { return picture(c, item, id); })) :
      response.status === 'ready' ? status('No favourites here', 'Add favourites from a photograph’s detail screen.') : providerState(c, provider, response));
  }
  Stevie.gallery = {render: gallery, providerState: providerState};
}());
