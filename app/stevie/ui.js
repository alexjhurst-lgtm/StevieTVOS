(function () {
  'use strict';
  function node(tag, className, text) {
    var item = document.createElement(tag);
    if (className) item.className = className;
    if (text) item.textContent = text;
    return item;
  }
  function append(parent) {
    Array.prototype.slice.call(arguments, 1).forEach(function (item) { if (item) parent.appendChild(item); });
    return parent;
  }
  function button(id, label, action, className, primary) {
    var item = node('button', className, label);
    item.type = 'button';
    item.id = id;
    item.setAttribute('data-focus', '');
    item.setAttribute('data-group', 'content');
    if (primary) item.setAttribute('data-primary', '');
    item.addEventListener('click', action);
    return item;
  }
  function card(id, title, description, action, glyph) {
    var item = button(id, '', action, 'card');
    return append(item, glyph && node('span', 'tile-letter', glyph), node('strong', '', title),
      description && node('span', '', description));
  }
  function actions() {
    var row = node('div', 'actions');
    return append.apply(null, [row].concat(Array.prototype.slice.call(arguments)));
  }
  function section(title, body, control) {
    return append(node('section', 'section'), append(node('div', 'section-head'), node('h2', '', title), control), body);
  }
  function head(title, description) {
    return append(node('header', 'page-head'), node('h1', '', title), node('p', '', description));
  }
  function status(title, message, control) {
    return append(node('div', 'status'), node('h2', '', title), node('p', '', message), control && actions(control));
  }
  function grid(items, modifier) {
    var panel = node('div', 'grid ' + (modifier || ''));
    items.forEach(function (item) { panel.appendChild(item); });
    return panel;
  }
  function toggle(list, id) {
    return list.indexOf(id) < 0 ? list.concat(id) : list.filter(function (item) { return item !== id; });
  }
  Stevie.ui = {
    node: node,
    append: append,
    button: button,
    card: card,
    actions: actions,
    section: section,
    head: head,
    status: status,
    grid: grid,
    toggle: toggle
  };
}());
