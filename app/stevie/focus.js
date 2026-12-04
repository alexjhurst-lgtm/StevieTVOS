(function () {
  'use strict';
  function choose(origin, candidates, direction) {
    var horizontal = direction === 'left' || direction === 'right';
    var sign = direction === 'left' || direction === 'up' ? -1 : 1;
    var best = null, score = Infinity;
    candidates.forEach(function (candidate) {
      if (candidate === origin) return;
      var along = sign * (horizontal ? candidate.x - origin.x : candidate.y - origin.y);
      var across = Math.abs(horizontal ? candidate.y - origin.y : candidate.x - origin.x);
      if (along <= 1) return;
      var distance = along + across * 3 + (across > along ? 120 : 0);
      if (distance < score) { best = candidate; score = distance; }
    });
    return best;
  }
  function items(root) {
    return Array.prototype.filter.call(root.querySelectorAll('[data-focus]'), function (element) {
      return !element.disabled && element.getClientRects().length > 0;
    });
  }
  function point(element) {
    var box = element.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2, element: element, height: box.height };
  }
  function move(root, current, direction) {
    var all = items(root);
    if (!current || all.indexOf(current) < 0) return all[0];
    var group = current.getAttribute('data-group');
    var peers = all.filter(function (element) {
      return element !== current && element.getAttribute('data-group') === group;
    }).map(point);
    var start = point(current);
    if (group !== 'rail' && (direction === 'left' || direction === 'right')) {
      peers = peers.filter(function (candidate) {
        return Math.abs(candidate.y - start.y) <= Math.max(start.height, candidate.height) * .57;
      });
    }
    var next;
    if (group === 'rail' && direction === 'right') {
      return root.querySelector('[data-primary]') || all.filter(function (element) {
        return element.getAttribute('data-group') !== 'rail';
      })[0];
    }
    if (group === 'rail' && direction === 'left') return current;
    next = choose(start, peers, direction);
    if (next) return next.element;
    if (group !== 'rail' && direction === 'left') return root.querySelector('[aria-current="page"]') || current;
    return current;
  }
  Stevie.focus = { choose: choose, move: move, items: items };
}());
