import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {openPreview} from './browser.mjs';

const preview = await openPreview({publicFonts: true});
const base = preview.baseURL + '/home/stevie.html';
const routes = ['watch', 'gallery', 'today', 'sports', 'homeControl', 'ambient', 'memories', 'connect', 'settings', 'home'];
const report = {browser: preview.browser.version(), method: 'Fresh context startup, then 80 D-pad route transitions and forced GC. Loopback public assets; external requests blocked.', cases: []};

function round(value) { return Math.round(value * 10) / 10; }
function percentile(values, ratio) { return values.slice().sort((a, b) => a - b)[Math.ceil(values.length * ratio) - 1]; }
async function snapshot(client) {
  await client.send('HeapProfiler.collectGarbage');
  const data = (await client.send('Performance.getMetrics')).metrics;
  const metric = name => data.find(item => item.name === name)?.value || 0;
  return {heapMiB: round(metric('JSHeapUsedSize') / 1048576), nodes: metric('Nodes')};
}
try {
  for (const width of [1920, 3840]) {
    for (const rate of [1, 4]) {
      const context = await preview.browser.newContext({viewport: {width, height: width * 9 / 16}});
      await context.route('**/*', route => route.request().url().startsWith(preview.baseURL) ? route.continue() : route.abort());
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const client = await context.newCDPSession(page);
      await client.send('Performance.enable');
      await client.send('Emulation.setCPUThrottlingRate', {rate});
      const start = performance.now();
      await page.goto(base);
      await page.locator('#home-hdmi:focus').waitFor();
      await page.waitForFunction(() => document.getElementById('app-demo.cinema') !== null);
      const readyMs = performance.now() - start;
      const first = await snapshot(client);
      const timings = [];
      for (let repeat = 0; repeat < 8; repeat += 1) {
        for (const route of routes) {
          const elapsed = await page.evaluate(async route => {
            const start = performance.now();
            document.getElementById('nav-' + route).focus();
            document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true, cancelable: true}));
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            if (!document.getElementById('nav-' + route).hasAttribute('aria-current')) throw Error('Route not selected');
            return performance.now() - start;
          }, route);
          timings.push(elapsed);
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
        }
      }
      const last = await snapshot(client);
      await page.locator('#nav-settings').click();
      await page.locator('#settings-gallery').click();
      await page.locator('#option-museum').click();
      await page.locator('#nav-gallery').click();
      const catalogueStart = performance.now();
      await page.locator('#museum-switch').click();
      await page.locator('.picture-caption').waitFor();
      const catalogueMs = performance.now() - catalogueStart;
      const catalogue = await snapshot(client);
      assert.deepEqual(errors, []);
      report.cases.push({width, height: width * 9 / 16, cpuThrottle: rate, readyMs: round(readyMs),
        routeMedianMs: round(percentile(timings, .5)), routeP95Ms: round(percentile(timings, .95)),
        measurements: timings.length, initial: first, after80Routes: last,
        catalogueReadyMs: round(catalogueMs), afterCatalogue: catalogue});
      await context.close();
    }
  }
  if (process.env.STEVIE_PERFORMANCE_REPORT) await writeFile(process.env.STEVIE_PERFORMANCE_REPORT, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
} finally {
  await preview.close();
}
