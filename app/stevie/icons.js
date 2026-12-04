(function () {
  'use strict';
  var paths = {
    home: 'M3 10l9-7 9 7v10h-6v-6H9v6H3z',
    watch: 'M3 5h18v13H3z M8 21h8 M12 18v3',
    gallery: 'M3 4h18v16H3z M3 16l5-5 4 4 3-3 6 6 M16 8h.1',
    today: 'M4 6h16v15H4z M4 10h16 M8 3v5 M16 3v5 M8 14h3 M8 17h7',
    sports: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M5 6l14 12 M6 19L18 5',
    homeControl: 'M3 7h18 M3 17h18 M8 4v6 M16 14v6',
    ambient: 'M2 8c4-6 6 6 10 0s6 6 10 0 M2 15c4-6 6 6 10 0s6 6 10 0',
    memories: 'M5 8h4l2-3h4l2 3h3v12H4V8z M12 11a3 3 0 1 0 .01 0z',
    connect: 'M8 3h8v18H8z M11 17h2 M4 8l-2 4 2 4 M20 8l2 4-2 4',
    settings: 'M4 7h16 M4 12h16 M4 17h16',
    apps: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z',
    hdmi: 'M4 7h16v7l-3 3H7l-3-3z M8 11h8',
    console: 'M8 8h8l4 4 1 5-3 1-4-4h-4l-4 4-3-1 1-5z M7 11v4 M5 13h4 M16 12h.01 M18 14h.01',
    player: 'M3 6h18v12H3z M10 9l5 3-5 3z',
    sun: 'M12 8a4 4 0 1 0 .01 0z M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M19 5l-2 2 M7 17l-2 2',
    moon: 'M20 15A8 8 0 0 1 9 4a8 8 0 1 0 11 11z',
    cloud: 'M6 18a4 4 0 0 1 0-8 6 6 0 0 1 11-2 5 5 0 0 1 1 10z',
    rain: 'M5 14a4 4 0 0 1 1-8 5 5 0 0 1 10 0 4 4 0 0 1 2 8z M9 17l-2 4 M14 17l-2 4 M19 17l-2 4',
    snow: 'M12 3v18 M4 7l16 10 M4 17L20 7',
    thunder: 'M5 13a4 4 0 0 1 1-8 5 5 0 0 1 10 0 4 4 0 0 1 2 8h-4 M12 12l-3 5h4l-2 4',
    fog: 'M4 8h16 M2 12h15 M7 16h15'
  };
  function icon(name, className) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('class', className || 'symbol');
    path.setAttribute('d', paths[name] || paths.hdmi);
    svg.appendChild(path);
    return svg;
  }
  Stevie.icon = icon;
}());
