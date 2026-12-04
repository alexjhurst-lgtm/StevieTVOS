import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {openPreview, root} from './browser.mjs';

const preview = await openPreview({publicFonts: true});
const base = preview.baseURL + '/home/stevie.html';
const traces = [];
const pageErrors = [];
const screenshotFolder = process.env.STEVIE_SCREENSHOTS;
let context;

async function session(options = {}) {
  if (context) await context.close();
  context = await preview.browser.newContext({viewport: {width: 1920, height: 1080}, ...options});
  await context.route('**/*', route => {
    if (route.request().url().startsWith(preview.baseURL + '/')) return route.continue();
    traces.push(route.request().url());
    return route.abort();
  });
  const page = await context.newPage();
  page.on('pageerror', error => pageErrors.push(error.message));
  return page;
}

async function open(page, suffix = '') {
  await page.goto(base + suffix);
  await page.evaluate(() => document.fonts.ready);
}
async function press(page, key) { await page.keyboard.press(key); }
async function focus(page, id) {
  await page.waitForFunction(expected => document.activeElement.id === expected, id);
}
async function click(page, id) { await page.locator('[id="' + id + '"]').click(); }
async function text(page, selector, expected) {
  await page.waitForFunction(({selector, expected}) => {
    const element = document.querySelector(selector);
    return element && element.textContent.includes(expected);
  }, {selector, expected});
}
async function shot(page, name) {
  if (!screenshotFolder) return;
  await mkdir(screenshotFolder, {recursive: true});
  await page.screenshot({path: resolve(screenshotFolder, name + '.jpg'), type: 'jpeg', quality: 88, animations: 'disabled'});
}
const routeTitles = {
  home: 'Home', watch: 'Entertainment', gallery: 'Gallery', today: 'Today', sports: 'Sports',
  homeControl: 'Home Control', ambient: 'Ambient', memories: 'Memories', connect: 'Connect', settings: 'Settings'
};
let count = 0;
async function check(label, body) {
  await body();
  count += 1;
  console.log('PASS ' + label);
}

try {
  let page = await session();
  await open(page);
  await text(page, 'main', 'Netflix');
  await check('D-pad and Enter enter routes, Back restores focus, and edge presses keep a focus target', async () => {
    await focus(page, 'home-hdmi');
    await press(page, 'ArrowLeft');
    await focus(page, 'nav-home');
    await press(page, 'ArrowUp');
    await focus(page, 'nav-home');
    await press(page, 'ArrowDown');
    await focus(page, 'nav-watch');
    await press(page, 'Enter');
    await text(page, 'main h1', 'Entertainment');
    await page.locator('#source-1').waitFor();
    await press(page, 'ArrowRight');
    await focus(page, 'source-1');
    await press(page, 'Escape');
    await focus(page, 'home-hdmi');
    await click(page, 'home-gallery');
    await text(page, 'main h1', 'Gallery');
    await press(page, 'Escape');
    await focus(page, 'home-gallery');
  });
  await check('All ten routes render at 1080p with labelled simulator data and valid visual focus', async () => {
    for (const [id, title] of Object.entries(routeTitles)) {
      if (id === 'sports') {
        assert.equal(await page.locator('#nav-sports').isVisible(), false);
        await click(page, 'nav-settings');
        await click(page, 'settings-sports');
        await click(page, 'sports-open');
      } else await click(page, 'nav-' + id);
      await text(page, 'main h1', title);
      await text(page, '.topline', 'Browser simulator');
      if (['homeControl', 'memories', 'connect'].includes(id)) await text(page, '.status h2', 'Unavailable');
      if (id === 'gallery' || id === 'ambient') await page.locator('#picture-misty').waitFor();
      if (id === 'watch') await page.locator('#source-1').waitFor();
      assert.equal(await page.locator('[aria-current="page"]').count(), 1);
      assert.equal(await page.evaluate(() => document.activeElement.matches('[data-focus]')), true);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1920);
      await shot(page, id);
    }
  });
  await check('Watch enumerates sources and saves successful HDMI choices, aliases and favourites', async () => {
    await click(page, 'nav-watch');
    await text(page, '#source-3', 'No signal');
    await click(page, 'nav-settings');
    await click(page, 'settings-inputs');
    await click(page, 'configure-source-2');
    await click(page, 'alias-input');
    await focus(page, 'key-A');
    await press(page, 'Enter');
    await press(page, 'ArrowRight');
    await focus(page, 'key-B');
    await press(page, 'Backspace');
    await page.keyboard.type('Console');
    await shot(page, 'input-keyboard');
    await click(page, 'key-done');
    await focus(page, 'alias-input');
    await text(page, 'main h1', 'Console');
    await click(page, 'pin-input');
    await click(page, 'icon-input');
    await click(page, 'nav-watch');
    await click(page, 'source-2');
    await text(page, '.notice', 'Simulated input: HDMI 2');
    await text(page, '#source-2', 'Active');
    assert.equal(await page.locator('#source-2 svg').count(), 1);
    await shot(page, 'watch-customised');
  });
  await check('Dock pinning, launch feedback and last-input intent persist across reload', async () => {
    await click(page, 'nav-settings');
    await click(page, 'settings-inputs');
    await click(page, 'edit-dock');
    await click(page, 'pin-demo.netflix');
    await shot(page, 'edit-dock');
    await press(page, 'Escape');
    await focus(page, 'edit-dock');
    await click(page, 'option-resumeInput');
    await click(page, 'option-startup');
    await text(page, '#option-startup', 'unsupported');
    await shot(page, 'settings-entertainment');
    await click(page, 'nav-home');
    await text(page, '#home-hdmi', 'Console');
    await click(page, 'app-demo.hbomax');
    await text(page, '.notice', 'Simulated launch: HBO Max');
    await open(page);
    await text(page, '#home-hdmi', 'Console');
    await text(page, 'main', 'HBO Max');
    assert.equal(await page.locator('[id="app-demo.netflix"]').count(), 0);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('stevietvos.preferences')).data.startup), true);
  });
  await check('Gallery search supports empty results, favourites remain independent and viewer Back restores focus', async () => {
    await click(page, 'nav-gallery');
    await click(page, 'picture-misty');
    await click(page, 'favourite-picture');
    await click(page, 'view-picture');
    await page.getByRole('dialog').waitFor();
    await focus(page, 'viewer-close');
    await shot(page, 'gallery-viewer');
    await press(page, 'Escape');
    await focus(page, 'view-picture');
    await press(page, 'Escape');
    await focus(page, 'picture-misty');
    await click(page, 'gallery-search');
    await page.keyboard.type('not found');
    await click(page, 'key-done');
    await text(page, '.status h2', 'Nothing to show');
    await click(page, 'gallery-favourites');
    await click(page, 'picture-misty');
    await text(page, '#favourite-picture', 'Remove favourite');
    await press(page, 'Escape');
    await press(page, 'Escape');
    await click(page, 'gallery-clear');
    await click(page, 'picture-forest');
    await shot(page, 'gallery-detail');
  });
  await check('Ambient and connected module controls open their details and return to the invoking tile', async () => {
    await click(page, 'nav-ambient');
    await click(page, 'picture-misty');
    await click(page, 'view-picture');
    await page.getByRole('dialog').waitFor();
    await press(page, 'Escape');
    await focus(page, 'view-picture');
    for (const id of ['homeControl', 'memories', 'connect']) {
      await click(page, 'nav-' + id);
      await click(page, 'integration-0');
      await text(page, ".status h2", "Unavailable");
      await press(page, 'Escape');
      await focus(page, 'integration-0');
    }
  });
  await check('Settings persist layout and accessibility and reset only after confirmation', async () => {
    await click(page, 'nav-settings');
    await click(page, 'settings-appearance');
    await click(page, 'option-layout');
    await click(page, 'option-clock');
    await shot(page, 'settings-layout');
    assert.equal(await page.locator('time').count(), 0);
    await press(page, 'Escape');
    await focus(page, 'settings-appearance');
    await click(page, 'settings-accessibility');
    await click(page, 'option-motion');
    await click(page, 'option-contrast');
    await shot(page, 'settings-accessibility');
    await open(page);
    assert.equal(await page.locator('.layout-compact').count(), 1);
    assert.equal(await page.locator('[data-contrast="true"][data-motion="reduced"]').count(), 1);
    await click(page, 'nav-settings');
    await click(page, 'settings-diagnostics');
    await text(page, 'main', 'Installed app discovery');
    await shot(page, 'settings-diagnostics');
    await press(page, 'Escape');
    for (const setting of ['privacy', 'integrations']) {
      await click(page, 'settings-' + setting);
      await shot(page, 'settings-' + setting);
      await press(page, 'Escape');
    }
    await click(page, 'settings-recovery');
    await shot(page, 'settings-recovery');
    await click(page, 'reset-preferences');
    await focus(page, 'cancel-dialog');
    await press(page, 'Tab');
    await focus(page, 'confirm-dialog');
    await press(page, 'Tab');
    await focus(page, 'cancel-dialog');
    await press(page, 'Escape');
    await focus(page, 'reset-preferences');
    await click(page, 'reset-preferences');
    await click(page, 'confirm-dialog');
    await text(page, '.notice', 'Preferences reset');
    assert.equal(await page.evaluate(() => localStorage.getItem('stevietvos.preferences')), null);
    await click(page, 'open-cleanframe');
    await click(page, 'confirm-dialog');
    await page.waitForURL(preview.baseURL + '/home/');
    assert.match(await page.title(), /CleanFrame/);
  });
  await check('Packaged file launcher and gallery stay usable with networking disabled', async () => {
    await context.close();
    context = await preview.browser.newContext({viewport: {width: 1920, height: 1080}, offline: true});
    page = await context.newPage();
    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('request', request => {
      if (!request.url().startsWith('file:')) traces.push(request.url());
    });
    await page.goto(pathToFileURL(resolve(root, 'app/stevie.html')).href);
    await text(page, '.topline', 'Offline');
    await text(page, 'main', 'Netflix');
    await click(page, 'home-gallery');
    await click(page, 'picture-misty');
    await click(page, 'view-picture');
    await page.waitForFunction(() => document.querySelector('.viewer img').naturalWidth > 0);
    await press(page, 'Escape');
    assert.deepEqual(traces, []);
  });
  await check('Packaged origin uses the upstream adapter with a synthetic Tizen API', async () => {
    await context.close();
    context = await preview.browser.newContext({viewport: {width: 1920, height: 1080}, offline: true});
    await context.addInitScript(() => {
      const calls = [];
      const hdmi = {type: 'HDMI', number: 1};
      window.nativeCalls = calls;
      window.tizen = {
        application: {
          getCurrentApplication: () => ({appInfo: {id: 'AbCdEf1234.Stevie'}}),
          getAppsInfo: done => done([{id: 'org.tizen.netflix-app', name: 'Netflix'}]),
          launch: (id, done) => { calls.push(id); done(); }
        },
        systeminfo: {getPropertyValue: (name, done) => done({connected: [hdmi], disconnected: []})},
        tvwindow: {getSource: () => hdmi, setSource: (src, done) => { calls.push(src.number); done(src); }}
      };
    });
    page = await context.newPage();
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.goto(pathToFileURL(resolve(root, 'app/stevie.html')).href);
    await text(page, 'main', 'Netflix');
    assert.equal(await page.locator('.topline').getByText(/simulator/i).count(), 0);
    await click(page, 'app-org.tizen.netflix-app');
    await click(page, 'home-hdmi');
    await text(page, '.notice', 'HDMI 1 opened');
    assert.deepEqual(await page.evaluate(() => window.nativeCalls), ['org.tizen.netflix-app', 1, 'org.tizen.tv-viewer']);
  });
  await check('App and source discovery, app launch and HDMI errors are actionable and never set last input', async () => {
    page = await session();
    await open(page, '?simulateFailure=apps,sources');
    await text(page, 'main', 'Simulated apps failure');
    await click(page, 'retry-apps');
    await click(page, 'refresh-apps');
    await text(page, '#refresh-apps', 'error');
    await click(page, 'nav-watch');
    await text(page, 'main', 'Simulated sources failure');
    await click(page, 'retry-sources');
    await click(page, 'refresh-inputs');
    await text(page, '#refresh-inputs', 'error');
    await shot(page, 'watch-failure');
    await open(page, '?simulateFailure=launch,input');
    await click(page, 'app-demo.hbomax');
    await text(page, '.notice', 'Simulated launch failure');
    await click(page, 'home-hdmi');
    await text(page, '.notice', 'Simulated input failure');
    assert.equal(await page.evaluate(() => localStorage.getItem('stevietvos.preferences')), null);
  });
  await check('4K scales proportionally and preserves focus and scroll boundaries', async () => {
    page = await session({viewport: {width: 3840, height: 2160}, reducedMotion: 'reduce'});
    await open(page);
    await text(page, 'main', 'Netflix');
    await focus(page, 'home-hdmi');
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize), '48px');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 3840);
    assert.equal(await page.evaluate(() => document.querySelector('main').scrollHeight <= document.querySelector('main').clientHeight + 1), true);
    assert.equal(await page.locator('#home-hdmi').evaluate(element => getComputedStyle(element).transitionDuration), '0s');
  });
  assert.deepEqual(pageErrors, []);
  console.log(count + ' StevieTVOS browser scenarios passed.');
} finally {
  if (context) await context.close();
  await preview.close();
}
