import {mkdir, readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const asset = name => new URL('../app/assets/' + name, import.meta.url);
await mkdir(asset('stevie/'), {recursive: true});
const ridge = 'data:image/jpeg;base64,' + (await readFile(asset('wallpapers/ridge.jpg'))).toString('base64');
const hero = 'linear-gradient(0deg, #141414 0%, rgba(20, 20, 20, .7) 12%, transparent 46%), linear-gradient(110deg, rgba(13, 13, 13, .94), rgba(13, 13, 13, .56) 48%, rgba(13, 13, 13, .29)), #424531 url(' + ridge + ') center 44%/cover';
const editorial = 'radial-gradient(ellipse at 85% 20%, #202d26, transparent 59%)';
const browser = await chromium.launch();
try {
  for (const [name, width, height, scale, background, type] of [
    ['home-ridge', 1920, 600, 1, hero, 'jpeg'],
    ['home-ridge-compact', 1920, 528, 1, hero, 'jpeg'],
    ['editorial-glow', 3370, 1632, .125, editorial + ' #111714', 'png'],
    ['editorial-glow-contrast', 3370, 1632, .125, editorial + ' #090e0a', 'png']
  ]) {
    const page = await browser.newPage({viewport: {width, height}, deviceScaleFactor: scale});
    await page.setContent('<style>html,body{margin:0;width:100%;height:100%;}div{width:100%;height:100%;background:' + background + '}</style><div></div>');
    const jpeg = type === 'jpeg';
    await page.screenshot({path: fileURLToPath(asset('stevie/' + name + (jpeg ? '.jpg' : '.png'))), ...(jpeg ? {quality: 93} : {})});
    await page.close();
  }
} finally {
  await browser.close();
}
