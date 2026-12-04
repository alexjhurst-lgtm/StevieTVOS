import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {openPreview, root} from './browser.mjs';

const destination = process.argv[2] || '.local/qa/wp04-visual';
const folder = resolve(destination);
const preview = await openPreview({publicFonts: true});
const base = preview.baseURL + '/home/stevie.html';
const routes = ['home', 'watch', 'gallery', 'today', 'sports', 'homeControl', 'ambient', 'memories', 'connect', 'settings'];
const localDate = Date.parse('2026-12-04T15:00:00Z');
const byId = (page, id) => page.locator('[id="' + id + '"]');

async function capture(page, name) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const images = [...document.images].filter(image => image.getBoundingClientRect().top < innerHeight && image.src);
    await Promise.all(images.map(image => image.decode().catch(() => {})));
    const backdrop = document.querySelector('.route-atmosphere');
    const background = backdrop && getComputedStyle(backdrop).backgroundImage;
    const texture = background && /^url\("([^"]+)"\)$/.exec(background);
    if (texture) {
      const image = new Image();
      image.src = texture[1];
      await image.decode();
    }
  });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), page.viewportSize().width);
  assert.equal(await page.evaluate(() => {
    const active = document.activeElement;
    if (!active?.matches('button[data-focus]')) return false;
    const box = active.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight;
  }), true, name + ' visible focus');
  if (name.endsWith('-home') || name.endsWith('-gallery')) {
    const design = await page.evaluate(() => {
      if (!document.querySelector('link[href="stevie/experience.css"]')) return null;
      const section = document.querySelector('.hero, .gallery-grid');
      const lead = document.querySelector('.gallery-grid .picture');
      const width = section?.getBoundingClientRect().width || 0;
      return {width, rail: document.querySelector('.rail').getBoundingClientRect().width,
        artwork: lead?.getBoundingClientRect().width || 0};
    });
    if (design) {
      assert.ok(design.width > page.viewportSize().width * .83, name + ' retains a wide artwork surface');
      assert.ok(design.rail < page.viewportSize().width * .066, name + ' keeps the rail quiet');
      if (name.endsWith('-gallery')) assert.ok(design.artwork > design.width * .55, name + ' leads with large artwork');
    }
  }
  await page.screenshot({path: join(folder, name + '.jpg'), type: 'jpeg', quality: 83, animations: 'disabled'});
}

await mkdir(folder, {recursive: true});
try {
  for (const width of [1920, 3840]) {
    const context = await preview.browser.newContext({viewport: {width, height: width * 9 / 16},
      timezoneId: 'Europe/London', locale: 'en-GB', reducedMotion: 'reduce'});
    try {
      let afterDark = false;
      await context.route('**/*', route => {
        if (route.request().url().startsWith(preview.baseURL)) return route.continue();
        if (route.request().url().startsWith('https://api.open-meteo.com/')) {
          return route.fulfill({headers: {'Access-Control-Allow-Origin': '*'}, json: {
            current: {temperature_2m: afterDark ? 8 : 12, weather_code: afterDark ? 61 : 2, is_day: afterDark ? 0 : 1},
            daily: {time: ['2026-12-04', '2026-12-05'], temperature_2m_min: [7, 6],
              temperature_2m_max: [12, 14], weather_code: [2, 0]}
          }});
        }
        return route.abort();
      });
      const page = await context.newPage();
      await page.clock.setFixedTime(localDate);
      await page.goto(base);
      await page.locator('[id^="app-demo."]').first().waitFor();
      const rc3 = await byId(page, 'all-apps').count() > 0;
      for (const name of routes) {
        if (rc3 && name === 'sports') {
          await byId(page, 'nav-settings').click();
          await byId(page, 'settings-sports').click();
          await byId(page, 'sports-open').click();
        } else await byId(page, 'nav-' + name).click();
        if (name === 'gallery' || name === 'ambient') await byId(page, 'picture-misty').waitFor();
        if (name === 'watch') await byId(page, 'source-1').waitFor();
        if (name !== 'home') await page.keyboard.press('ArrowRight');
        await capture(page, width + '-' + name);
      }
      if (rc3) {
        await page.goto(base + '?demo=1');
        await byId(page, 'app-demo.itvx').waitFor();
        await capture(page, width + '-home-configured');
        await byId(page, 'nav-watch').click();
        await page.getByText('PlayStation 5', {exact: true}).waitFor();
        await capture(page, width + '-watch-configured');
        await byId(page, 'nav-today').click();
        await page.locator('.forecast-strip').first().waitFor();
        await capture(page, width + '-today-configured');
        const cinematic = await page.locator('.route-atmosphere[data-scene]').count();
        if (cinematic) {
          afterDark = true;
          await page.clock.setFixedTime(Date.parse('2026-12-04T20:10:00Z'));
          await page.evaluate(() => localStorage.setItem('stevietvos.preferences', JSON.stringify({
            version: 3, data: {weatherLocation: '51.5,-0.2', redact: true}
          })));
          await page.goto(base);
          await byId(page, 'nav-today').click();
          await page.locator('.route-atmosphere[data-scene="today-storm-night"]').waitFor({state: 'attached'});
          await capture(page, width + '-today-storm-night');
          await page.clock.setFixedTime(localDate);

          await byId(page, 'nav-memories').click();
          const photos = page.waitForEvent('filechooser');
          await byId(page, 'import-photos').click();
          await (await photos).setFiles(resolve(root, 'app/assets/wallpapers/forest-thumb.jpg'));
          await byId(page, 'memory-backdrop').click();
          await page.locator('.route-atmosphere.personal-scene').waitFor({state: 'attached'});
          await capture(page, width + '-memories-personal');
          await byId(page, 'memory-backdrop').click();
          assert.equal(await page.locator('.route-atmosphere.personal-scene').count(), 0);
        }
      } else {
      await page.evaluate(() => localStorage.setItem('stevietvos.preferences', JSON.stringify({
        version: 3, data: {weatherLocation: '51.5,-0.2', reminders: ['Synthetic reminder'], redact: true}
      })));
      await page.reload();
      await byId(page, 'nav-today').click();
      await page.waitForFunction(() => document.querySelector('main').innerText.includes('12 °C'));
      await page.keyboard.press('ArrowRight');
      await capture(page, width + '-today-configured');
      }
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'onLine', {get: () => false, configurable: true});
        window.dispatchEvent(new Event('offline'));
      });
      await byId(page, 'nav-gallery').click();
      await byId(page, 'picture-misty').waitFor();
      await page.keyboard.press('ArrowRight');
      await capture(page, width + '-gallery-offline');
      await page.goto(base + '?simulateFailure=apps,sources');
      await byId(page, 'nav-watch').click();
      await byId(page, 'retry-sources').waitFor();
      await page.keyboard.press('ArrowRight');
      await capture(page, width + '-watch-error');
      await page.goto(preview.baseURL + '/home/companion.html');
      await page.locator('h1').waitFor();
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({path: join(folder, width + '-companion.jpg'), type: 'jpeg', quality: 83, animations: 'disabled'});
    } finally {
      await context.close();
    }
  }
} finally {
  await preview.close();
}
