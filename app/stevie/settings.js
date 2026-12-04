(function () {
  'use strict';
  var U = Stevie.ui;
  var node = U.node;
  var append = U.append;
  var button = U.button;
  var card = U.card;
  var actions = U.actions;
  var head = U.head;
  var status = U.status;
  var grid = U.grid;
  function settings(c, view) {
    var prefs = c.prefs(), connected = Stevie.integrations.definitions;
    var pages = [
      ['appearance', 'Layout', 'Home composition and clock'],
      ['accessibility', 'Accessibility', 'Motion and contrast'],
      ['inputs', 'Entertainment', 'Last input and startup intent'],
      ['privacy', 'Privacy', 'Local storage and permissions'],
      ['integrations', 'Integrations', 'Provider availability'],
      ['diagnostics', 'Diagnostics', 'Platform capabilities'],
      ['recovery', 'Recovery', 'Reset or open CleanFrame']
    ];
    var out = node('div');
    if (!view) return append(out, head('Settings', 'Make the interface work for your household.'), grid(pages.map(function (page) {
      return card('settings-' + page[0], page[1], page[2], function () { c.go('settings', page[0]); });
    }), 'setting-list'));
    var page = pages.filter(function (entry) { return entry[0] === view; })[0];
    if (!page) return out;
    append(out, head(page[1], page[2]));
    function setting(key, title, value, next) {
      return card('option-' + key, title, value, function () {
        var change = {};
        change[key] = next;
        c.save(change);
      });
    }
    if (view === 'appearance') append(out, grid([
      setting('layout', 'Home layout', prefs.layout === 'compact' ? 'Compact' : 'Gallery', prefs.layout === 'compact' ? 'gallery' : 'compact'),
      setting('clock', 'Show clock', prefs.clock ? 'On' : 'Off', !prefs.clock)
    ], 'setting-list'));
    if (view === 'accessibility') append(out, grid([
      setting('motion', 'Reduced motion', prefs.motion === 'reduced' ? 'Always reduce' : 'System preference', prefs.motion === 'reduced' ? 'system' : 'reduced'),
      setting('contrast', 'High contrast', prefs.contrast ? 'On' : 'Off', !prefs.contrast)
    ], 'setting-list'));
    if (view === 'inputs') append(out, grid([
      setting('resumeInput', 'Primary Home action', prefs.resumeInput ? 'Last successful HDMI input' : 'HDMI 1', !prefs.resumeInput),
      setting('startup', 'HDMI 1 on startup', prefs.startup ? 'Requested · unsupported' : 'Off · preference only', !prefs.startup)
    ], 'setting-list'), status('Startup support unavailable', 'The saved preference records your intent. It has no effect on Samsung startup settings.'));
    if (view === 'privacy') append(out, status('Preferences stay on this device', 'Layout, dock and favourites are saved locally. Connected permissions and credentials are currently unused.'),
      actions(button('privacy-recovery', 'Manage local preferences', function () { c.go('settings', 'recovery'); })));
    if (view === 'integrations') Object.keys(connected).forEach(function (id) {
      var response = c.feed(id);
      append(out, status(connected[id].title, response.status === 'loading' ? 'Checking availability…' : response.message || response.status));
    });
    if (view === 'diagnostics') {
      append(out, status('Platform', c.platform.mode === 'simulator' ? 'Browser simulator · labelled fixture data' : 'Samsung Tizen'));
      append(out, grid(Stevie.capabilities.list(c.platform.capabilities).map(function (item) {
        return status(item.label, item.description);
      })));
      append(out, status('Connectivity', c.online() ? 'Browser reports online' : 'Offline'));
    }
    if (view === 'recovery') append(out, status('Reset StevieTVOS preferences', 'Restores defaults for this app and leaves CleanFrame preferences intact.'),
      actions(button('reset-preferences', 'Reset preferences', c.reset), button('open-cleanframe', 'Open CleanFrame', c.rollback)));
    return append(out, actions(button('settings-back', 'Back', c.back)));
  }
  Stevie.settings = settings;
}());
