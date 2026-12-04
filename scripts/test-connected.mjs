import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {test} from 'node:test';

const win = {Intl, URL};
const context = vm.createContext({window: win, Stevie: {}, Promise, setTimeout, clearTimeout, Date});
for (const module of ['connected-core', 'image-cache', 'catalogue', 'photo-date', 'lifestyle', 'bridge-client']) {
  const code = fs.readFileSync(new URL('../app/stevie/' + module + '.js', import.meta.url), 'utf8');
  vm.runInContext(code, context);
}
const {connectedCore: core, catalogue, lifestyle, imageCache, photoDate, bridgeClient} = context.Stevie;
const artRecords = [
  [11, '1.1', 'The Fields', 'Test Artist', '1890', 'Paintings', 1],
  [12, '1.2', 'Evening', '', '1880', 'Prints', 0],
  [13, '1.3', 'Fields by the lake', '', '', 'Prints', 1]
];

test('catalogue paginates, filters, credits and generates trusted high-resolution and web URLs', () => {
  const page = catalogue.search(artRecords, {search: 'fields', limit: 1});
  assert.equal(page.total, 2);
  assert.equal(page.nextCursor, '1');
  assert.equal(page.items[0].rights, 'CC0 1.0');
  assert.match(page.items[0].image, /1\.1_print\.jpg$/);
  assert.equal(catalogue.search(artRecords, {cursor: page.nextCursor, search: 'fields', limit: 1}).items[0].id, 'cma-13');
  const filtered = catalogue.search(artRecords, {category: 'Prints', ids: ['cma-12']});
  assert.equal(filtered.items[0].image, filtered.items[0].thumbnail);
  const shipped = vm.runInNewContext(fs.readFileSync(new URL('../app/assets/collections/cleveland.js', import.meta.url), 'utf8') + ';window.StevieCleveland', {window: {}});
  const national = vm.runInNewContext(fs.readFileSync(new URL('../app/assets/collections/national-gallery.js', import.meta.url), 'utf8') + ';window.StevieNationalGallery', {window: {}});
  assert.equal(shipped.length, 4500);
  assert.equal(national.length, 7500);
  assert.equal(new Set(national.map(row => row[0])).size, national.length);
  assert.equal(catalogue.search(national, {limit: 1}).items[0].collection, 'National Gallery of Art');
  assert.equal(new Set(shipped.map(row => row[0])).size, shipped.length);
  assert.equal(new Set(shipped.map(row => row[1])).size, shipped.length);
});

test('LRU tracks bytes, access order, eviction and shrink', () => {
  const released = [];
  const cache = core.lru(10, item => released.push(item));
  assert.equal(cache.put('a', 'A', 4), true);
  assert.equal(cache.put('b', 'B', 4), true);
  assert.equal(cache.get('a'), 'A');
  assert.equal(cache.put('c', 'C', 4), true);
  assert.equal(cache.get('b'), null);
  assert.equal(cache.put('d', 'D', 11), false);
  cache.resize(4);
  assert.equal(cache.get('c'), 'C');
  assert.equal(cache.size(), 4);
  cache.clear();
  assert.deepEqual(released, ['B', 'A', 'C']);
});

test('image cache deduplicates concurrent downloads and rejects oversized or invalid content', async () => {
  let loads = 0;
  const cache = imageCache.create(async url => {
    loads += 1;
    return {size: url === 'huge' ? 100000000 : 123, type: url === 'invalid' ? 'text/html' : 'image/jpeg'};
  });
  const a = cache.read('a');
  assert.equal(cache.read('a'), a);
  await a;
  assert.equal(cache.size(), 123);
  await cache.read('a');
  assert.equal(loads, 1);
  await assert.rejects(cache.read('huge'), /quota/);
  await assert.rejects(cache.read('invalid'), /quota/);
  cache.clear();
  assert.equal(cache.size(), 0);
});

test('rotation respects elapsed time, DST, a restored selection and foreground only', () => {
  const previousTZ = process.env.TZ;
  process.env.TZ = 'America/New_York';
  try {
    const items = [{id: 'forest', tone: 'dark'}, {id: 'peaks', tone: 'light'}, {id: 'sea', tone: 'light'}];
    const firstTime = Date.parse('2026-11-01T01:10:00-04:00');
    const first = core.rotation(firstTime, null, items, true);
    assert.equal(first.item.id, 'forest');
    const restored = JSON.parse(JSON.stringify(first.state));
    assert.equal(core.rotation(Date.parse('2026-11-01T01:10:00-05:00'), restored, items, true), null);
    assert.equal(core.rotation(Date.parse('2026-11-01T08:00:00-05:00'), restored, items, false), null);
    assert.equal(core.rotation(Date.parse('2026-11-01T08:00:00-05:00'), restored, items, true).item.id, 'peaks');
    assert.equal(core.rotation(firstTime + 40 * 86400000, restored, items, true).state.history.length, 1);
    const spring = core.rotation(Date.parse('2026-03-08T00:00:00-05:00'), null, items, true);
    assert.ok(core.rotation(Date.parse('2026-03-08T04:00:00-04:00'), spring.state, items, true));
    const ordinary = core.rotation(Date.parse('2026-12-01T00:55:00-05:00'), null, items, true);
    assert.equal(core.rotation(Date.parse('2026-12-01T04:00:00-05:00'), ordinary.state, items, true), null);
    assert.equal(core.rotation(Date.parse('2026-03-08T01:56:00-05:00'), restored, items, true).state.history.length, 1);
  } finally {
    if (previousTZ === undefined) delete process.env.TZ;
    else process.env.TZ = previousTZ;
  }
});

test('native Art Mode separates upload, select and verification and never calls while viewing', async () => {
  let viewing = 'watching';
  let selected = null;
  let uploads = 0;
  const transport = {
    upload: (_item, key) => { uploads += 1; assert.equal(key, 'a'); return 'native-a'; },
    select: id => { selected = id; }, readback: () => selected
  };
  const disabled = core.art(null, () => 'idle', Date.now);
  assert.equal((await disabled.publish({id: 'a'})).status, 'unsupported');
  const adapter = core.art(transport, () => viewing, Date.now);
  assert.equal((await adapter.publish({id: 'a'})).status, 'busy');
  assert.equal(uploads, 0);
  viewing = 'idle';
  const job = adapter.publish({id: 'a'});
  assert.equal(adapter.publish({id: 'a'}), job);
  assert.equal((await job).status, 'ready');
  assert.equal((await adapter.publish({id: 'a'})).status, 'ready');
  assert.equal(uploads, 1);
});

test('Art Mode start guards, timeout, storage limits and retry backoff', async () => {
  let time = 800;
  const blocked = core.art({upload: () => { throw {code: 'storage-full'}; }, select() {}, readback() {}}, () => 'idle', () => time, 10);
  assert.equal((await blocked.publish({id: 'b'})).status, 'storage-full');
  assert.equal((await blocked.publish({id: 'b'})).status, 'backoff');
  time += 31000;
  assert.equal((await blocked.publish({id: 'b'})).status, 'storage-full');
  const timed = core.art({upload: () => new Promise(() => {}), select() {}, readback() {}}, () => 'idle', Date.now, 5);
  assert.equal((await timed.publish({id: 'c'})).status, 'error');
  let state = 'idle';
  const changing = core.art({upload() { state = 'watching'; return 'n'; }, select() { assert.fail('must not select'); }, readback() {}}, () => state, Date.now);
  assert.equal((await changing.publish({id: 'd'})).status, 'busy');
});

test('calendar preserves all-day dates and resolves explicit IANA timezone Instants', () => {
  const entries = lifestyle.calendar([
    'BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'DTSTART;TZID=America/New_York:20261205T120000', 'SUMMARY:Fixture', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20261207', 'SUMMARY:All day', 'END:VEVENT', 'END:VCALENDAR'
  ].join('\r\n'));
  assert.equal(entries[0].at, Date.parse('2026-12-05T17:00Z'));
  assert.equal(entries[1].allDay, true);
  assert.equal(entries[1].title, 'All day');
  assert.equal(lifestyle.coords('51.52, -0.16').lon, -0.2);
  assert.equal(lifestyle.coords('91,0'), null);
});

test('weather is opt-in, caches a stale timestamp offline, and disconnect removes it', async () => {
  let calls = 0;
  const live = lifestyle.create(async () => {
    calls += 1;
    return {current: {temperature_2m: 19, weather_code: 0}};
  }, {paired: () => false});
  const prefs = {weatherLocation: '', reminders: [], redact: true};
  assert.equal((await live.today(prefs, true)).status, 'unavailable');
  assert.equal(calls, 0);
  prefs.weatherLocation = '51.5,-0.2';
  assert.equal((await live.today(prefs, true)).status, 'ready');
  const stale = await live.today(prefs, false);
  assert.equal(stale.status, 'stale');
  assert.ok(stale.updatedAt);
  assert.equal(calls, 1);
  live.disconnect('today');
  assert.equal((await live.today(prefs, false)).status, 'offline');
});

test('sports preserves source timestamp, timezone and score, ignores invalid or duplicate rows', () => {
  const fixture = {id: 'f', kind: 'golf', startsAt: '2026-12-05T11:00:00+09:00', title: 'Fixture', score: '-3'};
  const payload = lifestyle.sports(JSON.stringify({version: 1, source: 'Test export', updatedAt: '2026-12-01T00:00:00.150Z',
    events: [fixture, fixture, {...fixture, id: 'other', startsAt: '2026-01-01T00:01'}]}));
  assert.equal(payload.events.length, 1);
  assert.equal(payload.events[0].at, Date.parse('2026-12-05T02:00:00Z'));
  assert.equal(payload.events[0].score, '-3');
});

test('local photo dates use valid EXIF capture timestamps and reject malformed metadata', () => {
  const tiff = Buffer.alloc(64);
  tiff.write('II');
  tiff.writeUInt16LE(42, 2);
  tiff.writeUInt32LE(8, 4);
  tiff.writeUInt16LE(1, 8);
  tiff.writeUInt16LE(34665, 10);
  tiff.writeUInt16LE(4, 12);
  tiff.writeUInt32LE(1, 14);
  tiff.writeUInt32LE(26, 18);
  tiff.writeUInt16LE(1, 26);
  tiff.writeUInt16LE(36867, 28);
  tiff.writeUInt16LE(2, 30);
  tiff.writeUInt32LE(20, 32);
  tiff.writeUInt32LE(44, 36);
  tiff.write('2016:10:09 13:45:22', 44);
  function jpeg() {
    return Buffer.concat([Buffer.from([255, 216, 255, 225, 0, 72]), Buffer.from([69, 120, 105, 102, 0, 0]), tiff]);
  }
  assert.equal(photoDate.captureDate(jpeg()), new Date(2016, 9, 9, 13, 45, 22).getTime());
  assert.equal(photoDate.captureDate(jpeg().subarray(0, 18)), null);
  tiff.write('2016:02:30 13:45:22', 44);
  assert.equal(photoDate.captureDate(jpeg()), null);
});

test('landscape discovery orders 4K near-TV aspects before portrait and unknown dimensions', () => {
  const works = [
    [1, '11.1', 'Landscape', 'One', '1890', 'Paintings', 1, 'Landscapes'],
    [2, 'image-a', 'Forest', 'Two', '1890', 'Paintings', 2060, 4400, 'Landscapes'],
    [3, 'image-b', 'Valley', 'Three', '1890', 'Paintings', 4096, 2304, 'Landscapes']
  ];
  assert.equal(catalogue.search(works, {category: 'Landscapes'}).items.map(item => item.id).join(','), 'nga-3,cma-1,nga-2');
});

test('revoked screen bearer clears local pairing without retrying', async () => {
  const old = win.location;
  win.location = {protocol: 'https:', hostname: 'bridge.example.test'};
  try {
    let requests = 0;
    const bridge = bridgeClient.create(async url => {
      requests++;
      if (url.endsWith('/pair')) return {token: 'a'.repeat(40), expires: Date.now() + 100000};
      throw Object.assign(Error('unauthorised'), {status: 401});
    });
    await bridge.pair('12345678');
    assert.equal(bridge.paired(), true);
    await assert.rejects(bridge.read('preferences'), /unauthorised/);
    assert.equal(bridge.paired(), false);
    await assert.rejects(bridge.read('preferences'), /Pair first/);
    assert.equal(requests, 2);
  } finally { win.location = old; }
});

test('calendar keeps the IANA timezone and flags, rather than silently expanding, recurrence', () => {
  const entries = lifestyle.calendar('BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART;TZID=Europe/Paris:20261205T120000\nRRULE:FREQ=DAILY\nSUMMARY:Example\nEND:VEVENT\nEND:VCALENDAR');
  assert.equal(entries[0].at, Date.parse('2026-12-05T11:00:00Z'));
  assert.equal(entries.length, 1);
  assert.equal(entries[0].recurring, true);
});
