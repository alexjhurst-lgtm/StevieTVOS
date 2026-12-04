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
      ['gallery', 'Gallery settings', 'Museum opt-in, matte and image cache'],
      ['privacy', 'Privacy', 'Local storage and permissions'],
      ['today', 'Today', 'Weather, calendar and reminders'],
      ['sports', 'Sports', 'Navigation and team preference'],
      ['integrations', 'Integrations', 'Provider availability'],
      ['diagnostics', 'Diagnostics', 'Platform capabilities'],
      ['recovery', 'Recovery', 'Reset or open CleanFrame']
    ];
    var out = node('div', 'settings-stage');
    if (!view) return append(out, head('Settings', ''), grid(pages.map(function (page) {
      return card('settings-' + page[0], page[1], page[2], function () { c.go('settings', page[0]); });
    }), 'setting-list'));
    if (view === 'dock' || view.indexOf('input:') === 0) return Stevie.entertainment.configuration(c, view);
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
      setting('resumeInput', 'Primary Home action', prefs.resumeInput ? 'Last successful HDMI input' : Stevie.entertainment.inputName(prefs, 1), !prefs.resumeInput),
      card('edit-dock', 'Home dock', 'Pin installed apps', function () { c.go('settings', 'dock'); }),
      card('refresh-apps', 'Refresh installed apps', c.device.apps.status, function () { c.loadDevice('apps'); }),
      card('refresh-inputs', 'Refresh HDMI inputs', c.device.sources.status, function () { c.loadDevice('sources'); }),
      setting('startup', 'HDMI 1 on startup', prefs.startup ? 'Requested · unsupported' : 'Off · preference only', !prefs.startup)
    ].concat(c.device.sources.data.map(function (source) {
      return card('configure-source-' + source.number, Stevie.entertainment.inputName(prefs, source.number),
        'HDMI ' + source.number, function () { c.go('settings', 'input:' + source.number); });
    })), 'setting-list'), status('Startup support unavailable', 'The saved preference records your intent. It has no effect on Samsung startup settings.'));
    if (view === 'today') append(out, Stevie.integrations.controls(c, 'today'));
    if (view === 'sports') append(out, grid([
      setting('sportsEnabled', 'Show Sports in navigation', prefs.sportsEnabled ? 'Enabled' : 'Hidden', !prefs.sportsEnabled),
      card('sport-team', 'Favourite team', prefs.sportTeam || 'Choose a team to enable navigation', function () {
        c.edit('Team name', prefs.sportTeam, 60, function (term) { c.save({sportTeam: term}); });
      })
    ], 'setting-list'), actions(button('sports-open', 'Open Sports', function () { c.go('sports'); })));
    if (view === 'gallery') append(out, grid([
      setting('museum', 'Museum artwork images', prefs.museum ? 'Enabled' : 'Off · loads National Gallery and Cleveland museum images', !prefs.museum),
      setting('artworkMode', 'Artwork presentation', prefs.artworkMode,
        {automatic: 'matte', matte: 'fill', fill: 'automatic'}[prefs.artworkMode]),
      setting('crop', 'Crop alignment', prefs.crop, {center: 'top', top: 'bottom', bottom: 'fit', fit: 'center'}[prefs.crop]),
      setting('rotationMode', 'Rotation selection', prefs.rotationMode, prefs.rotationMode === 'collection' ? 'favourites' : 'collection'),
      setting('cacheQuota', 'Image cache quota', prefs.cacheQuota + ' MiB · paired bridge', prefs.cacheQuota === 64 ? 8 : prefs.cacheQuota * 2)
    ], 'setting-list'), status('Image cache', Math.round(c.imageBytes() / 1024) + ' KiB used this session'),
      actions(button('clear-gallery-cache', 'Clear image and forecast caches', c.clearCaches)));
    if (view === 'privacy') append(out, status('Local permissions', 'Weather sends only opt-in approximate coordinates. Photo retention is opt-in. Calendar imports stay in this session. Reminder text stays on this device.'),
      grid([setting('redact', 'Redact names and reminders', prefs.redact ? 'On' : 'Off', !prefs.redact),
        setting('retainPhotos', 'Keep photo albums after restart', prefs.retainPhotos ? 'On' : 'Off', !prefs.retainPhotos)]),
      actions(button('privacy-recovery', 'Manage local preferences', function () { c.go('settings', 'recovery'); })));
    if (view === 'integrations') {
      append(out, grid([setting('briefing', 'Daily briefing', prefs.briefing ? 'Shown' : 'Hidden', !prefs.briefing)]));
      append(out, actions(button('clear-integration-cache', 'Clear image and forecast caches', c.clearCaches)));
      Object.keys(connected).forEach(function (id) {
      var response = c.feed(id);
        append(out, status(connected[id].title, response.status === 'loading' ? 'Checking availability…' : response.message || response.status,
          id === 'homeControl' ? null : button('disconnect-' + id, 'Disconnect ' + connected[id].title, function () {
            c.confirm('Disconnect ' + connected[id].title + '?', 'Ephemeral provider data and permission for this connection will be cleared.', function () { c.disconnect(id); });
          })));
      });
    }
    if (view === 'diagnostics') {
      append(out, status('Platform', c.platform.mode === 'simulator' ? 'Browser simulator · labelled fixture data' : 'Samsung Tizen'));
      append(out, grid(Stevie.capabilities.list(c.platform.capabilities).map(function (item) {
        return status(item.label, item.description);
      })));
      append(out, status('Native artwork transport', c.nativeArt));
      append(out, status('Connectivity', c.online() ? 'Browser reports online' : 'Offline'));
    }
    if (view === 'recovery') append(out, status('Reset StevieTVOS preferences', 'Restores defaults for this app and leaves CleanFrame preferences intact.'),
      actions(button('reset-preferences', 'Reset preferences', c.reset), button('open-cleanframe', 'Open CleanFrame', c.rollback)));
    return append(out, actions(button('settings-back', 'Back', c.back)));
  }
  Stevie.settings = settings;
}());
