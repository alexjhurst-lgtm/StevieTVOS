import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {test} from 'node:test';

function runtime() {
  const win = {};
  const context = vm.createContext({window: win, Promise, setTimeout, Date});
  for (const file of ['state', 'focus', 'capabilities', 'platform', 'providers']) {
    const source = fs.readFileSync(new URL('../app/stevie/' + file + '.js', import.meta.url), 'utf8');
    vm.runInContext(source, context, {filename: file + '.js'});
    context.Stevie = win.Stevie;
  }
  return win.Stevie;
}

test('migrates old settings, filters invalid values and stores version 1', () => {
  const {state} = runtime();
  let raw = JSON.stringify({version: 0, data: {showClock: false, lastInput: -1, dock: ['a', 'a', 'b/'], aliases: {1: ' Console '}}});
  const store = state.create(() => ({
    getItem: () => raw, setItem: (key, value) => { assert.equal(key, state.key); raw = value; }
  }));
  assert.equal(store.get().clock, false);
  assert.equal(store.get().lastInput, null);
  assert.equal(store.get().dock.join(), 'a');
  assert.equal(store.get().aliases[1], 'Console');
  assert.equal(store.update({lastInput: 2}), true);
  assert.equal(JSON.parse(raw).version, 1);
  assert.equal(JSON.parse(raw).data.lastInput, 2);
});

test('denied writes leave committed preference state intact', () => {
  const {state} = runtime();
  const store = state.create(() => ({
    getItem: () => '{corrupt', setItem: () => { throw Error('denied'); }
  }));
  assert.match(store.problem(), /could not be read/);
  assert.equal(store.update({layout: 'compact'}), false);
  assert.equal(store.get().layout, 'gallery');
});

test('future schemas are preserved until explicit reset', () => {
  const {state} = runtime();
  let raw = '{"version":2,"data":{"extra":true}}';
  const store = state.create(() => ({getItem: () => raw, removeItem: () => { raw = null; }}));
  assert.match(store.problem(), /newer version/);
  assert.equal(store.update({clock: false}), false);
  assert.equal(JSON.parse(raw).version, 2);
  assert.equal(store.reset(), true);
  assert.equal(raw, null);
});

test('directional navigation favours alignment and respects boundaries', () => {
  const {focus} = runtime();
  const start = {x: 10, y: 10};
  const left = {x: 0, y: 10};
  const right = {x: 35, y: 10};
  const diagonal = {x: 14, y: 35};
  assert.equal(focus.choose(start, [start, left, right, diagonal], 'right'), right);
  assert.equal(focus.choose(start, [start, left, right, diagonal], 'down'), diagonal);
  assert.equal(focus.choose(start, [left, right, diagonal], 'up'), null);
});

test('simulator never invokes native APIs on a browser origin', async () => {
  const {platform} = runtime();
  const trap = new Proxy({}, {get() { throw Error('native API must not be accessed'); }});
  const adapter = platform.create({location: {protocol: 'http:', search: '?simulateFailure=input'}, tizen: trap}, trap);
  assert.equal(adapter.mode, 'simulator');
  assert.equal(adapter.capabilities.startup, 'unavailable');
  const sources = await new Promise((resolve, reject) => adapter.sources((err, data) => err ? reject(err) : resolve(data)));
  assert.equal(sources.map(source => source.number).join(), '1,2,3');
  assert.equal(sources[2].connected, false);
  const error = await new Promise(resolve => adapter.setSource(2, resolve));
  assert.match(error.message, /Simulated input failure/);
  assert.equal(sources.some(source => source.active), false);
});

test('native adapter exposes only available methods and preserves upstream function references', () => {
  const {platform} = runtime();
  const frame = {apps() {}, launchApp() {}, sources() {}, setSource() {}, cancelSource() {}};
  const adapter = platform.create({location: {protocol: 'file:'}, tizen: {application: {launch() {}}}}, frame);
  assert.equal(adapter.mode, 'tizen');
  assert.equal(adapter.capabilities.launch, 'api');
  assert.equal(adapter.capabilities.apps, 'unavailable');
  assert.equal(adapter.capabilities.inputs, 'unavailable');
  assert.equal(adapter.launchApp, frame.launchApp);
  assert.equal(adapter.setSource, frame.setSource);
  assert.equal(adapter.art, undefined);
});

test('providers return local gallery data, explicit unavailable states and bounded errors', async () => {
  const {providers} = runtime();
  const all = providers.create([{id: 'forest', name: 'Forest mist', src: 'local', thumb: 'thumb'}]);
  const local = await providers.read(all.gallery, {search: 'FOREST'}, false);
  assert.equal(local.status, 'ready');
  assert.equal(local.data.items[0].id, 'forest');
  assert.equal((await providers.read(all.gallery, {search: 'ocean'}, true)).status, 'empty');
  assert.equal((await providers.read(all.connect, {}, true)).status, 'unavailable');
  assert.equal((await providers.read({network: true, read() { throw Error('offline call'); }}, {}, false)).status, 'offline');
  assert.equal((await providers.read({read() { throw Error('provider failure'); }}, {}, true)).status, 'error');
  assert.equal((await providers.read({read() { return {}; }}, {}, true)).status, 'error');
});
