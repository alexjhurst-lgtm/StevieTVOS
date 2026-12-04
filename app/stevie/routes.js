(function () {
  'use strict';
  var routes = [
    ['home', 'Home', '⌂'], ['watch', 'Entertainment', '▣'], ['gallery', 'Gallery', '▧'],
    ['today', 'Today', '◷'], ['sports', 'Sports', '◎'], ['homeControl', 'Home Control', '◇'],
    ['ambient', 'Ambient', '≈'], ['memories', 'Memories', '▤'], ['connect', 'Connect', '↔'],
    ['settings', 'Settings', '≡']
  ];
  Stevie.routes = {
    list: routes,
    render: function (context, route) {
      switch (route.id) {
        case 'home': return Stevie.entertainment.home(context);
        case 'watch': return Stevie.entertainment.watch(context, route.view);
        case 'settings': return Stevie.settings(context, route.view);
        case 'gallery': return Stevie.gallery.render(context, route.view, false);
        case 'ambient': return Stevie.gallery.render(context, route.view, true);
        default: return Stevie.integrations.render(context, route.id, route.view);
      }
    }
  };
}());
