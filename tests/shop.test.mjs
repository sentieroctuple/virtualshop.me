import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.TOUR_PREVIEW_URL || 'http://127.0.0.1:8788';
let browser;

before(async () => {
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    args: ['--enable-unsafe-swiftshader'],
  });
});

after(async () => { await browser?.close(); });

test('all 13 map positions lead to the corresponding panorama and keep the same controls', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(origin + '/fr/demo/');
    await page.tap('[data-open]');
    await page.tap('[data-enter-demo]');
    await page.tap('.shop-map');
    const plan = page.locator('.shop-floor');
    const layer = await page.evaluateHandle(() => document.getElementById('virtualshop-krpano').get('layer[store_windows]'));
    for (const number of [3, 5, 6, 7, 4, 2, 9, 10, 11, 12, 13, 8, 1]) {
      const scene = 'p' + String(number).padStart(2, '0');
      await plan.locator('[data-scene="' + scene + '"]').tap();
      await page.waitForFunction(name => document.getElementById('virtualshop-krpano').get('xml.scene') === name
        && !document.querySelector('[data-category-select]').disabled, scene);
      await page.tap('.shop-map');
      assert.equal(await plan.locator('[aria-current="true"]').getAttribute('data-scene'), scene);
      assert.equal(await page.evaluate(original => original.htmlelement.contains(document.querySelector('.shop-floor')), layer), true);
      assert.equal(await page.locator('.shop-stops button').count(), 5);
    }
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
});

for (const [lang, width, height] of [['fr',1440,930], ['ja',390,844], ['en',320,740]]) {
  test(lang + ' · catalogue, panorama, wishlist, variants and simulated order at ' + width, async () => {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce', hasTouch: width < 600 });
    page.setDefaultTimeout(8000);
    const errors = [];
    const requests = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => {
      if (request.method() !== 'GET' || !request.url().startsWith(origin + '/')) requests.push(request.url());
    });
    const dialog = page.locator('dialog.shop-sheet');
    const zoom = page.locator('.shop-zoom[open] [data-photo-collapse]');
    const belongs = async (name, selector) => {
      assert.equal(await page.evaluate(({ name, selector }) => {
        const layer = document.getElementById('virtualshop-krpano').get('layer[' + name + ']');
        const element = document.querySelector(selector);
        return layer?.htmlelement?.contains(element) && !element.matches(':modal');
      }, { name, selector }), true, selector + ' inside krpano layer ' + name);
    };
    const rotate = async degrees => page.evaluate(async amount => {
      const viewer = document.getElementById('virtualshop-krpano').get('global');
      const before = viewer.view.hlookat;
      viewer.view.hlookat += amount;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return Math.abs(viewer.view.hlookat - before);
    }, degrees);
    const checkFixed = async element => {
      const before = await element.boundingBox();
      const frame = await page.locator('[data-viewer]').boundingBox();
      assert.ok(before.x >= frame.x - 1 && before.y >= frame.y - 1 &&
        before.x + before.width <= frame.x + frame.width + 1 &&
        before.y + before.height <= frame.y + frame.height + 1, 'window stays inside viewer');
      assert.ok(await rotate(6) > 5);
      assert.deepEqual(await element.boundingBox(), before, 'window fixed while rotating');
      await rotate(-6);
    };
    const swipe = async (x, y, dy) => {
      const session = await page.context().newCDPSession(page);
      try {
        await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        for (let i = 1; i <= 8; i++) {
          await session.send('Input.dispatchTouchEvent', {
            type: 'touchMove', touchPoints: [{ x, y: y + dy * i / 8 }],
          });
        }
        await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } finally {
        await session.detach();
      }
    };
    const action = name => dialog.locator('[data-shop="' + name + '"]').first();
    const dock = name => page.locator('.shop-dock [data-shop="' + name + '"]');
    const enter = async ({ sharedProduct = false } = {}) => {
      await page.click('[data-open]');
      await page.waitForSelector('[data-demo-intro][open]');
      await belongs('store_intro', '[data-demo-intro]');
      await page.click('[data-enter-demo]');
      if (sharedProduct) {
        await action('add').waitFor();
        assert.equal(await page.locator('.shop-dock').isVisible(), false);
      } else {
        await page.waitForSelector('.shop-dock');
      }
    };
    try {
      await page.goto(origin + '/' + lang + '/demo/');
      await page.click('[data-open]');
      await page.waitForSelector('[data-demo-intro][open]');
      await page.keyboard.press('Escape');
      await page.waitForSelector('[data-open]');
      await enter();
      await belongs('store_controls', '.shop-dock');
      await belongs('store_controls', '[data-guide-toggle]');
      await belongs('store_controls', '[data-tools]');
      const box = await page.locator('.shop-dock').boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= width, 'dock fits the viewport');
      const controls = await page.locator('.store_controls > *').evaluateAll(nodes =>
        nodes.map(node => node.getBoundingClientRect().toJSON()));
      for (const [i, a] of controls.entries()) {
        for (const b of controls.slice(i + 1)) {
          assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
            'controls do not overlap');
        }
      }
      await page.click('.shop-map');
      await belongs('store_windows', '.shop-sheet[open]');
      const plan = dialog.locator('.shop-floor');
      assert.deepEqual(await plan.locator('img').evaluate(async image => {
        await image.decode();
        return [image.naturalWidth, image.naturalHeight];
      }), [2400, 1440]);
      assert.ok(await plan.locator('button').evaluateAll(buttons => buttons.every(button => {
        const r = button.getBoundingClientRect();
        return button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      })), 'every projected camera centre is selectable');
      const direction = () => plan.locator('.shop-cone').evaluate(node => [
        parseFloat(node.style.getPropertyValue('--heading')),
        parseFloat(node.style.getPropertyValue('--arc')),
      ]);
      const [north, arc] = await direction();
      assert.ok(arc > 0 && arc < 180);
      await rotate(15);
      assert.ok(Math.abs((await direction())[0] - north - 15) < .01, 'cone follows horizontal bearing');
      await rotate(-15);
      await checkFixed(dialog);
      if (width > 1200) {
        await page.setViewportSize({ width: 1024, height: 768 });
        await page.waitForFunction(() => {
          const frame = document.querySelector('[data-viewer]').getBoundingClientRect();
          const box = document.querySelector('.shop-sheet').getBoundingClientRect();
          return frame.right <= innerWidth && box.right <= frame.right && box.bottom <= frame.bottom;
        });
        await page.setViewportSize({ width, height });
      }
      assert.equal(await dialog.locator('.shop-floor button').count(), 13);
      assert.equal(await dialog.locator('[data-scene="p01"][aria-current="true"]').count(), 1);
      await page.keyboard.press('Shift+Tab');
      assert.equal(await dialog.locator(':focus').count(), 1, 'tab stays inside the window');
      await page.keyboard.press('Tab');
      assert.equal(await dialog.locator(':focus').count(), 1);
      await dialog.locator('.shop-floor button[data-scene="p09"]').click();
      await page.waitForFunction(() => document.getElementById('virtualshop-krpano').get('xml.scene') === 'p09'
        && !document.querySelector('[data-category-select]').disabled);
      await page.click('.shop-map');
      assert.equal(await plan.locator('[aria-current="true"]').getAttribute('data-scene'), 'p09');
      const heading = await page.evaluate(() => document.getElementById('virtualshop-krpano').get('view.hlookat'));
      assert.ok(Math.abs((await direction())[0] - heading - 180) < .01, 'P09 zero faces the entrance');
      await action('close').click();
      await dock('catalogue').click();
      await checkFixed(dialog);
      assert.equal(await dialog.locator('.shop-card').count(), 45);
      const camera = () => page.evaluate(() => {
        const { hlookat, vlookat, fov } = document.getElementById('virtualshop-krpano').get('view');
        return [hlookat, vlookat, fov];
      });
      const cameraBeforeScroll = await camera();
      const body = await dialog.locator('.shop-body').boundingBox();
      if (width < 600) {
        await swipe(body.x + 100, body.y + body.height - 20, -145);
      } else {
        await page.mouse.move(body.x + 100, body.y + body.height - 20);
        await page.mouse.wheel(0, 180);
      }
      await page.waitForFunction(() => document.querySelector('.shop-body').scrollTop > 30);
      assert.deepEqual(await camera(), cameraBeforeScroll, 'scrolling the window leaves the camera still');
      if (width < 600) await swipe(body.x + 100, body.y - 28, 100);
      else await page.keyboard.press('Escape');
      await dock('catalogue').waitFor();
      await dock('catalogue').click();
      for (const [group,count] of Object.entries({ bags:10, coats:8, dresses:9, shoes:10, tops:5, trousers:3 })) {
        await dialog.locator('[data-group="' + group + '"]').click();
        assert.equal(await dialog.locator('.shop-card').count(), count);
      }
      await dialog.locator('[data-group="all"]').click();
      await dialog.locator('input').fill('hbag007');
      assert.equal(await dialog.locator('.shop-card').count(), 1);
      await action('heart').click();
      assert.equal(await dock('favorites').locator('[data-count]').textContent(), '1');
      await action('favorites').click();
      await action('product').click();
      await action('locate').click();
      const native = page.locator('.scene-coat .card-selection:visible');
      await native.waitFor();
      const cardPosition = await native.boundingBox();
      await rotate(6);
      assert.ok(Math.abs((await native.boundingBox()).x - cardPosition.x) > 5, 'small preview follows the product');
      await rotate(-6);
      assert.equal(await page.inputValue('[data-product-select]'), 'HBAG007');
      assert.equal(await native.locator('[data-shop="heart"]').getAttribute('aria-pressed'), 'true');
      await page.locator('.scene-coat [data-photo-expand]:visible').first().click();
      await zoom.waitFor();
      await belongs('store_windows', '.shop-zoom[open]');
      await checkFixed(zoom);
      await zoom.click();
      await native.locator('[data-shop="product"]').click();
      await action('zoom').click();
      await zoom.waitFor();
      await checkFixed(zoom);
      await page.keyboard.press('Escape');
      assert.equal(await action('zoom').getAttribute('aria-expanded'), 'false');
      await action('add').click();
      await action('plus').click();
      assert.match(await dialog.locator('.shop-summary').innerText(), /290/);
      await action('minus').click();
      await action('close').click();
      await dock('catalogue').click();
      await dialog.locator('input').fill('wcoat030');
      await action('product').click();
      await dialog.locator('[data-angle="side"]').click();
      assert.equal(await dialog.locator('.shop-main-photo img').getAttribute('src'), '/media/wcoat030-side.webp');
      await dialog.locator('[data-variant="size"]').selectOption('L');
      await action('add').click();
      assert.match(await dialog.locator('.shop-summary').innerText(), /435/);
      await dialog.locator('[data-variant="color"][data-line="1"]').selectOption('navy');
      await page.reload();
      await enter();
      await dock('cart').click();
      assert.equal(await dialog.locator('[data-variant="size"][data-line="1"]').inputValue(), 'L');
      assert.equal(await dialog.locator('[data-variant="color"][data-line="1"]').inputValue(), 'navy');
      await action('remove').click();
      await action('review').click();
      assert.match(await dialog.locator('.shop-summary').innerText(), /290/);
      await action('back').click();
      await action('review').click();
      await action('confirm').click();
      assert.equal(await dialog.getAttribute('data-view'),'success');
      assert.equal(await dock('cart').locator('[data-count]').textContent(), '0');
      assert.equal(await dock('favorites').locator('[data-count]').textContent(), '1');
      await action('close').click();
      await page.click('[data-guide-toggle]');
      assert.equal(await page.getAttribute('[data-guide-toggle]', 'aria-pressed'), 'true');
      await page.click('[data-guide-toggle]');
      assert.equal(await page.getAttribute('[data-guide-toggle]', 'aria-pressed'), 'false');
      await page.locator('[data-area]').focus();
      await page.keyboard.press('Escape');
      await page.waitForSelector('[data-open]');
      await enter();
      assert.equal(await page.locator('.shop-map').count(), 1);
      await dock('catalogue').click();
      await page.keyboard.press('Escape');
      await dock('catalogue').waitFor();
      await page.goto(origin + '/' + lang + '/demo/#product=HBAG007');
      await action('add').waitFor();
      assert.equal(await dialog.locator('.shop-main-photo img').getAttribute('src'), '/tour/products/hbag007.webp');
      await page.reload();
      await enter({ sharedProduct: true });
      assert.equal(await dialog.locator('.shop-main-photo img').getAttribute('src'), '/tour/products/hbag007.webp');
      await action('close').click();
      await dock('catalogue').waitFor();
      assert.equal(await dialog.locator('.shop-main-photo img').getAttribute('src'), '/tour/products/hbag007.webp');
      assert.deepEqual(errors, []);
      assert.deepEqual(requests.filter(url => url.startsWith('http')), []);
    } finally {
      await page.close();
    }
  });
}
