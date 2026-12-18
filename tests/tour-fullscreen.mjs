import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.TOUR_PREVIEW_URL || 'http://127.0.0.1:8788';
let browser;

before(async () => {
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    args: ['--enable-unsafe-swiftshader'],
  });
});
after(async () => { await browser?.close(); });

async function waitForDisplay(page, mode, initial) {
  await page.waitForFunction(({ mode, initial }) => {
    const frame = document.querySelector('.tour-frame');
    const viewer = frame.querySelector('[data-viewer]');
    const button = viewer.querySelector('[data-fullscreen]');
    const expanded = mode !== 'embedded';
    if (button?.getAttribute('aria-pressed') !== String(expanded)) return false;
    if (mode === 'native' && document.fullscreenElement !== frame) return false;
    if (mode !== 'native' && (document.fullscreenElement || frame.classList.contains('is-expanded') !== expanded)) return false;
    const bounds = viewer.getBoundingClientRect();
    const width = expanded ? innerWidth : initial.width;
    const height = expanded ? innerHeight : initial.height;
    return Math.abs(bounds.width - width) <= 1 && Math.abs(bounds.height - height) <= 1
      && (!expanded || (Math.abs(bounds.left) <= 1 && Math.abs(bounds.top) <= 1));
  }, { mode, initial });
}

for (const [lang, width, height, mode, name] of [
  ['fr', 1440, 930, 'native', /plein écran/i],
  ['ja', 390, 844, 'missing', /全画面|フルスクリーン/],
  ['en', 320, 740, 'denied', /full[ -]?screen/i],
]) {
  test(`${lang}: fullscreen (${mode}) keeps the map, panorama and camera at ${width}px`, async () => {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 600, reducedMotion: 'reduce' });
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      if (mode !== 'native') {
        await page.addInitScript(mode => {
          Object.defineProperty(Element.prototype, 'webkitRequestFullscreen', { value: undefined });
          Object.defineProperty(Element.prototype, 'requestFullscreen', {
            value: mode === 'missing' ? undefined : () => Promise.reject(new TypeError('Fullscreen denied')),
          });
        }, mode);
      }
      await page.goto(origin + '/' + lang + '/demo/');
      await page.click('[data-open]');
      await page.click('[data-enter-demo]');
      const viewer = page.locator('[data-viewer]');
      const toggle = viewer.locator('button[data-fullscreen]');
      const menu = viewer.locator('[data-store-menu]');
      const dock = viewer.locator('.shop-dock');
      const guide = viewer.locator('[data-guide-toggle]');
      const activate = () => width < 600 ? toggle.tap() : toggle.click();
      await toggle.waitFor();
      assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
      assert.match(await toggle.getAttribute('aria-label'), name);
      const initial = await viewer.boundingBox();
      const player = page.locator('#virtualshop-krpano');
      await player.evaluate(kr => {
        const { view } = kr.get('global');
        view.hlookat = 27;
        view.vlookat = 4;
        view.fov = 65;
      });
      const camera = () => player.evaluate(kr => [
        kr.get('xml.scene'), kr.get('view.hlookat'), kr.get('view.vlookat'), kr.get('view.fov'),
      ]);
      const before = await camera();
      await activate();
      await waitForDisplay(page, mode, initial);
      assert.deepEqual(await camera(), before);
      if (width <= 520) {
        assert.equal(await menu.getAttribute('aria-expanded'), 'false');
        assert.ok(await dock.isHidden() && await guide.isHidden());
        await menu.tap();
        assert.equal(await menu.getAttribute('aria-expanded'), 'true');
        await dock.waitFor();
        await guide.waitFor();
        await page.keyboard.press('Escape');
        await dock.waitFor({ state: 'hidden' });
        assert.ok(await guide.isHidden());
        assert.equal(await menu.getAttribute('aria-expanded'), 'false');
        await waitForDisplay(page, mode, initial);
      } else {
        assert.ok(await menu.isHidden());
        assert.ok(await dock.isVisible() && await guide.isVisible());
      }
      await viewer.locator('.shop-map').click();
      const plan = viewer.locator('.shop-sheet[open] .shop-floor');
      await plan.waitFor();
      assert.equal(await plan.locator('button[data-scene]').count(), 13);
      await viewer.locator('.shop-sheet[open] [data-shop="close"]').first().click();
      await waitForDisplay(page, mode, initial);
      await activate();
      await waitForDisplay(page, 'embedded', initial);
      assert.deepEqual(await camera(), before);

      // Exercise a browser-initiated exit independently from the in-store button.
      await activate();
      await waitForDisplay(page, mode, initial);
      if (mode === 'native') await page.evaluate(() => document.exitFullscreen());
      else await page.keyboard.press('Escape');
      await waitForDisplay(page, 'embedded', initial);
      assert.deepEqual(await camera(), before);
      if (width <= 520) {
        assert.equal(await menu.getAttribute('aria-expanded'), 'false');
        await menu.tap();
        await dock.waitFor();
      }
      assert.ok(await dock.isVisible());
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  });
}
