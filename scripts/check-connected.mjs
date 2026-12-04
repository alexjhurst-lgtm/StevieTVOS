import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {access, mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {openPreview, root} from './browser.mjs';

const preview = await openPreview({publicFonts: true});
const screenshots = process.env.STEVIE_CONNECTED_SCREENSHOTS;
const museumImages = process.env.STEVIE_CMA_PREVIEW_IMAGES;
const context = await preview.browser.newContext({viewport: {width: 1920, height: 1080}});
const errors = [];
const museum = 'https://openaccess-cdn.clevelandart.org/';
const base = preview.baseURL + '/home/stevie.html';
const hold = {};
let bridge;

function id(page, identifier) { return page.locator('[id="' + identifier + '"]'); }
async function shot(page, name) {
  if (!screenshots) return;
  await mkdir(screenshots, {recursive: true});
  await page.screenshot({path: resolve(screenshots, name + '.jpg'), type: 'jpeg', quality: 88, animations: 'disabled'});
}

async function text(page, selector, fragment) {
  try {
    await page.waitForFunction(({selector, fragment}) =>
      document.querySelector(selector)?.textContent.includes(fragment), {selector, fragment}, {timeout: 10000});
  } catch (error) {
    console.error('Missing expected text:', selector, fragment, '\n', await page.locator('main').first().innerText());
    throw error;
  }
}
async function edit(page, control, input) {
  await id(page, control).click();
  await id(page, 'key-clear').click();
  await page.keyboard.type(input);
  await id(page, 'key-done').click();
}

async function startBridge() {
  bridge = spawn('python3', ['-B', 'scripts/stevie-bridge.py', '--port', '0'], {
    cwd: root,
    env: {...process.env, STEVIE_HA_ORIGIN: '', STEVIE_HA_TOKEN: '', STEVIE_HA_ALLOWLIST: ''},
    stdio: ['ignore', 'pipe', 'pipe']
  });
  return new Promise((resolveStart, reject) => {
    let output = '', credentials = '';
    const timeout = setTimeout(() => reject(Error('Bridge startup timed out')), 10000);
    const check = () => {
      const address = output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
      const screen = credentials.match(/Screen pairing code[^:]*:\s+(\d{8})/)?.[1];
      const companion = credentials.match(/Companion pairing code[^:]*:\s+(\d{8})/)?.[1];
      if (address && screen && companion) {
        clearTimeout(timeout);
        resolveStart({address, screen, companion});
      }
    };
    bridge.stdout.on('data', chunk => { output += chunk; check(); });
    bridge.stderr.on('data', chunk => { credentials += chunk; check(); });
    bridge.once('exit', code => { clearTimeout(timeout); reject(Error('Bridge exited: ' + code)); });
  });
}

try {
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.route('https://api.open-meteo.com/**', async route => {
    if (hold.failWeather) return route.abort();
    assert.match(route.request().url(), /latitude=51\.5&longitude=-0\.2/);
    return route.fulfill({json: {current: {temperature_2m: 12, weather_code: 2},
      daily: {time: ['2026-12-04'], temperature_2m_min: [5], temperature_2m_max: [13], weather_code: [0]}},
      headers: {'Access-Control-Allow-Origin': '*'}});
  });
  await page.route(museum + '**', async route => {
    if (!museumImages) return route.abort();
    const filename = new URL(route.request().url()).pathname.split('/').at(-1);
    const path = resolve(museumImages, filename);
    try { await access(path); } catch { return route.abort(); }
    return route.fulfill({path, contentType: 'image/jpeg'});
  });
  await page.route('https://api.nga.gov/iiif/**', async route => {
    if (!museumImages) return route.abort();
    const pathname = new URL(route.request().url()).pathname.split('/');
    const path = resolve(museumImages, pathname[2] + (pathname[4].includes('3840') ? '_print.jpg' : '_web.jpg'));
    try { await access(path); } catch { return route.abort(); }
    return route.fulfill({path, contentType: 'image/jpeg'});
  });
  await page.goto(base);
  await id(page, 'nav-settings').click();
  await id(page, 'settings-gallery').click();
  await id(page, 'option-museum').click();
  await text(page, '#option-museum', 'Enabled');
  await id(page, 'option-cacheQuota').click();
  await text(page, '#option-cacheQuota', '32 MiB');
  await id(page, 'nav-gallery').click();
  let releaseCatalogue;
  const catalogueGate = new Promise(resolveLoad => { releaseCatalogue = resolveLoad; });
  await page.route('**/assets/collections/*.js', async route => {
    await catalogueGate;
    await route.continue();
  });
  try {
    await id(page, 'museum-switch').click();
    await text(page, '.status h2', 'Loading');
  } finally {
    releaseCatalogue();
  }
  await text(page, '.picture-caption', '12000 works');
  if (museumImages) await page.waitForFunction(() => {
    const photo = document.querySelector('.picture img');
    return photo && photo.naturalWidth > 0;
  });
  await shot(page, 'museum');
  await id(page, 'museum-next').click();
  await text(page, '.picture-caption', 'Page 2');
  await id(page, 'museum-prev').click();
  await text(page, '.picture-caption', 'Page 1');
  await id(page, 'museum-category').click();
  await text(page, '#museum-category', 'Paintings');
  await page.waitForFunction(() => {
    const caption = document.querySelector('.picture-caption');
    return caption && Number.parseInt(caption.textContent, 10) > 1000 && Number.parseInt(caption.textContent, 10) < 12000;
  });
  await edit(page, 'gallery-search', 'Fishmarket');
  await text(page, '.picture-caption', '1 works');
  await id(page, 'picture-cma-74228').click();
  await text(page, 'main', 'CC0 1.0');
  await text(page, 'main', 'Camille Pissarro');
  await id(page, 'favourite-picture').click();
  if (museumImages) await page.waitForFunction(() => document.querySelector('.detail img')?.naturalWidth > 0);
  await shot(page, 'museum-record');
  await page.keyboard.press('Escape');
  await id(page, 'gallery-favourites').click();
  await id(page, 'picture-cma-74228').waitFor();
  await id(page, 'picture-cma-74228').click();
  await id(page, 'view-picture').click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await id(page, 'gallery-favourites').click();
  await id(page, 'gallery-history').click();
  await id(page, 'picture-cma-74228').waitFor();
  await shot(page, 'museum-history');
  console.log('PASS museum opt-in, rights, pagination, filters, search, cache quota and favourites');

  await id(page, 'nav-today').click();
  await text(page, '.status h2', 'Unavailable');
  await edit(page, 'set-weather', '51.52,-0.16');
  await text(page, '#integration-0', '12 °C');
  await id(page, 'integration-0').click();
  await text(page, '.data-list', '5–13 °C');
  await shot(page, 'weather-forecast');
  await page.keyboard.press('Escape');
  const now = new Date();
  const tomorrow = new Date(now.getTime() + 2 * 86400000).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const calendar = page.waitForEvent('filechooser');
  await id(page, 'import-calendar').click();
  await (await calendar).setFiles({name: 'sample.ics', mimeType: 'text/calendar', buffer: Buffer.from(
    'BEGIN:VCALENDAR\nBEGIN:VEVENT\nDTSTART:' + tomorrow + '\nSUMMARY:Synthetic calendar event\nEND:VEVENT\nEND:VCALENDAR'
  )});
  await text(page, '#integration-1', '1 upcoming');
  await edit(page, 'add-reminder', 'SAMPLE REMINDER');
  await id(page, 'integration-2').click();
  await text(page, '.data-list', 'Private reminder');
  assert.doesNotMatch(await page.locator('.data-list').innerText(), /SAMPLE REMINDER/);
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', {configurable: true, value: false});
    window.dispatchEvent(new Event('offline'));
  });
  await text(page, '.status h2', 'Previously loaded');
  await text(page, '.status', 'Saved weather reading');
  await shot(page, 'today-stale');
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', {configurable: true, value: true});
    window.dispatchEvent(new Event('online'));
  });
  console.log('PASS Today opt-in weather, stale offline reading, calendar import and reminder redaction');

  await id(page, 'nav-sports').click();
  const fixture = page.waitForEvent('filechooser');
  await id(page, 'import-sports').click();
  await (await fixture).setFiles({name: 'sports.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({
    version: 1, source: 'Synthetic test schedule', updatedAt: new Date().toISOString(),
    events: [
      {id: 'fixture', kind: 'team', startsAt: '2027-02-04T18:00:00+09:00', team: 'Sample FC', title: 'Sample FC vs Example', status: 'Final', score: '2–0'},
      {id: 'round', kind: 'golf', startsAt: '2027-02-05T11:00:00Z', title: 'Example Open', score: '−3'}
    ]
  }))});
  await text(page, '#integration-0', '1 fixtures');
  await edit(page, 'sport-team', 'Sample FC');
  await id(page, 'integration-0').click();
  await text(page, '.data-list', '2–0');
  await shot(page, 'sports-import');
  await page.keyboard.press('Escape');
  await id(page, 'sport-golf').click();
  await text(page, '#integration-1', 'Golf hidden');
  console.log('PASS Sports licensed-import contract, team filter, scores, timezone and golf visibility');

  await id(page, 'nav-ambient').click();
  await id(page, 'picture-misty').click();
  await id(page, 'rotate-preview').click();
  await id(page, 'viewer-audio').click();
  await text(page, '#viewer-audio', 'Mute');
  await id(page, 'viewer-volume').click();
  await text(page, '#viewer-volume', '30%');
  await id(page, 'viewer-pause').click();
  await text(page, '#viewer-pause', 'Resume rotation');
  await shot(page, 'ambient-controls');
  await page.keyboard.press('Escape');
  await text(page, '#rotate-preview', 'Start four-hour');
  await id(page, 'nav-memories').click();
  const photos = page.waitForEvent('filechooser');
  await id(page, 'import-photos').click();
  await (await photos).setFiles(resolve(root, 'app/assets/wallpapers/forest-thumb.jpg'));
  await text(page, '#integration-0', '1 photos');
  assert.equal(await page.locator('.picture img').count(), 0);
  await id(page, 'integration-0').click();
  await text(page, '#memory-photo-0', 'Photo 1');
  await shot(page, 'memories-local');
  await id(page, 'memory-photo-0').click();
  await page.waitForFunction(() => document.querySelector('.viewer img')?.naturalWidth > 0);
  await page.keyboard.press('Escape');
  await id(page, 'remove-photos').click();
  await text(page, '.status h2', 'Unavailable');
  await id(page, 'nav-settings').click();
  await id(page, 'settings-privacy').click();
  await id(page, 'option-retainPhotos').click();
  await text(page, '#option-retainPhotos', 'On');
  await id(page, 'nav-memories').click();
  await edit(page, 'name-album', 'Sample album');
  const retained = page.waitForEvent('filechooser');
  await id(page, 'import-photos').click();
  await (await retained).setFiles([
    resolve(root, 'app/assets/wallpapers/forest-thumb.jpg'),
    resolve(root, 'app/assets/wallpapers/misty-thumb.jpg')
  ]);
  await text(page, '#integration-0', '2 photos');
  await page.reload();
  await id(page, 'nav-memories').click();
  await text(page, '#integration-0', '2 photos');
  await id(page, 'integration-0').click();
  await id(page, 'memory-slideshow').click();
  await text(page, '#viewer-pause', 'Pause rotation');
  await page.keyboard.press('Escape');
  await id(page, 'remove-photos').click();
  await text(page, '.status h2', 'Unavailable');
  console.log('PASS Ambient rotation and audio, private local photo import, opt-in persistence, slideshow and deletion');

  const {address, screen, companion} = await startBridge();
  const screenPage = await context.newPage();
  screenPage.on('pageerror', error => errors.push(error.message));
  await screenPage.goto(address + '/home/stevie.html');
  const noToken = await context.request.get(address + '/api/stevie/preferences');
  assert.equal(noToken.status(), 401);
  const badOrigin = await context.request.post(address + '/api/stevie/pair', {headers: {Origin: 'https://example.invalid'},
    data: {role: 'screen', code: screen}});
  assert.equal(badOrigin.status(), 403);
  await id(screenPage, 'nav-connect').click();
  await edit(screenPage, 'bridge-pair', screen);
  await text(screenPage, '.status', 'Paired for this session');
  const companionContext = await preview.browser.newContext({viewport: {width: 430, height: 900}});
  try {
    const mobile = await companionContext.newPage();
    await mobile.goto(address + '/home/companion.html');
    await id(mobile, 'code').fill(companion);
    await mobile.getByRole('button', {name: 'Pair', exact: true}).click();
    await mobile.getByRole('button', {name: 'Stage preferences'}).waitFor();
    await id(mobile, 'layout').selectOption('compact');
    await id(mobile, 'contrast').check();
    await mobile.getByText('Gallery and artwork', {exact: true}).click();
    await id(mobile, 'museum').check();
    await id(mobile, 'art-query').fill('Fishmarket');
    await id(mobile, 'search-art').click();
    await mobile.getByRole('button', {name: 'Fishmarket · The Cleveland Museum of Art', exact: true}).click();
    await text(mobile, '#art-choice', 'Fishmarket');
    await mobile.getByRole('button', {name: 'Stage preferences'}).click();
    await text(mobile, '#result', 'Ready for review');
    await shot(mobile, 'companion-mobile');
    await id(screenPage, 'bridge-sync').click();
    await text(screenPage, '[role=dialog]', 'Apply companion preferences');
    await id(screenPage, 'confirm-dialog').click();
    assert.equal(await screenPage.locator('.layout-compact').count(), 1);
    await id(screenPage, 'nav-gallery').click();
    await id(screenPage, 'gallery-favourites').click();
    await id(screenPage, 'picture-cma-74228').waitFor();
    await id(screenPage, 'nav-homeControl').click();
    await text(screenPage, '.status', 'no allowlisted');
    await screenPage.route(address + '/api/stevie/home', route => route.fulfill({json: {
      configured: true, entities: [{kind: 'light', name: 'Synthetic fixture lamp', state: 'off',
        id: 'light.fixture_lamp', actions: ['on']}]
    }}));
    let commands = 0;
    await screenPage.route(address + '/api/stevie/home-command', route => {
      const body = route.request().postDataJSON();
      assert.equal(body.entity, 'light.fixture_lamp');
      assert.equal(body.confirmed, true);
      commands += 1;
      return route.fulfill({json: {confirmed: true}});
    });
    await id(screenPage, 'refresh-home').click();
    await id(screenPage, 'integration-0').click();
    await id(screenPage, 'control-light.fixture_lamp-on').click();
    assert.equal(commands, 0);
    await shot(screenPage, 'home-control-confirmation');
    await id(screenPage, 'confirm-dialog').click();
    await text(screenPage, '.notice', 'Home Assistant confirmed');
    assert.equal(commands, 1);
    await screenPage.keyboard.press('Escape');
    await id(screenPage, 'home-pair').click();
    await shot(screenPage, 'connect');
    await id(screenPage, 'bridge-disconnect').click();
    await text(screenPage, '.status h2', 'Unavailable');
  } finally {
    await companionContext.close();
  }
  assert.deepEqual(errors, []);
  console.log('PASS authenticated bridge, origin denial, reviewed companion settings, Home Control unavailable and disconnect');
} finally {
  if (bridge && bridge.exitCode === null) {
    bridge.kill();
    await once(bridge, 'exit');
  }
  await context.close();
  await preview.close();
}
