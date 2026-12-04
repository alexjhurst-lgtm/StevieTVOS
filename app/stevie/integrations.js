(function () {
  'use strict';
  var U = Stevie.ui;
  var node = U.node;
  var append = U.append;
  var button = U.button;
  var card = U.card;
  var actions = U.actions;
  var section = U.section;
  var head = U.head;
  var status = U.status;
  var grid = U.grid;
  var connected = {
    today: {title: 'Today', description: 'A glance at the day ahead.', sections: [['Weather', 'Local conditions and forecast'], ['Calendar', 'Opt-in household calendars'], ['Reminders', 'Household reminders'], ['Briefing', 'A summary from configured sources']]},
    sports: {title: 'Sports', description: 'Follow the teams and events you care about.', sections: [['Teams', 'Followed teams and fixtures'], ['Golf', 'Permitted tour schedules and leaderboards']]},
    homeControl: {title: 'Home Control', description: 'See what is available in your connected home.', sections: [['Lighting', 'Supported lights and rooms'], ['Heating', 'Supported climate devices'], ['Cameras', 'Opt-in camera availability']]},
    memories: {title: 'Memories', description: 'Make room for photos you choose to share.', sections: [['Albums', 'Authorised photo collections'], ['On this day', 'Photos from your library']]},
    connect: {title: 'Connect', description: 'Companion setup and pairing status.', sections: [['Pairing', 'Authenticated companion connection'], ['Permissions', 'Access granted to paired companions']]}
  };
  function integration(c, id, view) {
    var definition = connected[id], response = c.feed(id);
    var entries = response.data && response.data.sections || {};
    var out = append(node('div'), head(definition.title, definition.description), Stevie.gallery.providerState(c, id, response));
    if (view) {
      var chosen = definition.sections[Number(view)];
      if (chosen) append(out, section(chosen[0], status(chosen[1], entries[chosen[0]] || 'Waiting for an available provider.')));
      return append(out, actions(button('integration-back', 'Back', c.back)));
    }
    return append(out, grid(definition.sections.map(function (entry, index) {
      return card('integration-' + index, entry[0], entries[entry[0]] || entry[1],
        function () { c.go(id, String(index)); });
    })), actions(button('integration-settings', 'Integration settings', function () { c.go('settings', 'integrations'); })));
  }
  Stevie.integrations = {render: integration, definitions: connected};
}());
