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
      assert.equal(await page.locator('.shop-map .map-position').textContent(), scene.toUpperCase());
      assert.equal(await page.locator('.map-point:has(.map-cone)').getAttribute('data-scene'), scene);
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

test('the shortest portrait layout keeps the map, product photo and menu operable across rotation', async () => {
  const portrait = { width: 320, height: 568 };
  const page = await browser.newPage({ viewport: portrait, hasTouch: true, reducedMotion: 'reduce' });
  try {
    await page.goto(origin + '/fr/demo/');
    await page.tap('[data-open]');
    await page.tap('[data-enter-demo]');
    const menu = page.locator('[data-store-menu]');
    await menu.tap();
    await page.locator('.shop-dock').waitFor();
    await page.setViewportSize({ width: 568, height: 320 });
    await page.waitForSelector('[data-store-menu][aria-expanded="false"]', { state: 'attached' });
    assert.ok(await menu.isHidden() && await page.locator('.shop-dock').isVisible());
    await page.setViewportSize(portrait);
    await menu.waitFor();
    assert.ok(await page.locator('.shop-dock').isHidden());
    await page.selectOption('[data-product-select]', 'WCOAT030');
    const preview = page.locator('.scene-coat:visible');
    await preview.waitFor();
    await page.locator('[data-viewer]').scrollIntoViewIfNeeded();
    assert.ok(await page.locator('.shop-map').isVisible());
    assert.ok(await preview.evaluate(card => {
      const scroller = card.querySelector('.coat-scroll').getBoundingClientRect();
      const image = card.querySelector('.gallery-photo.photo-0 img').getBoundingClientRect();
      const title = card.querySelector('h2').getBoundingClientRect();
      return image.height >= 44 && image.bottom <= scroller.bottom + 1 && title.bottom <= scroller.bottom + 1;
    }), 'the initial photo and title fit above the action row');
    await preview.locator('[data-product-close]').tap();
    await preview.waitFor({ state: 'hidden' });
    await menu.tap();
    await page.tap('.shop-dock [data-shop="favorites"]');
    await page.waitForSelector('.shop-sheet[open][data-view="favorites"]');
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
    const toggle = page.locator('[data-store-menu]');
    const shortcuts = width <= 520 ? toggle : page.locator('.shop-dock');
    async function openMenu() {
      if (width > 520) return;
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
      await toggle.tap();
      await dock('catalogue').waitFor();
      assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    }
    async function openFromDock(name) {
      await openMenu();
      await dock(name).click();
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    }
    const enter = async ({ sharedProduct = false } = {}) => {
      await page.click('[data-open]');
      await page.waitForSelector('[data-demo-intro][open]');
      await belongs('store_intro', '[data-demo-intro]');
      await page.click('[data-enter-demo]');
      if (sharedProduct) {
        await action('add').waitFor();
        assert.equal(await shortcuts.isVisible(), false);
      } else {
        await shortcuts.waitFor();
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
      await belongs('store_controls', '.shop-map');
      const mini = page.locator('.shop-map');
      const radar = mini.locator('.map-cone');
      const miniature = await mini.boundingBox();
      const viewport = await page.locator('[data-viewer]').boundingBox();
      assert.ok(miniature.y - viewport.y < 24 && viewport.x + viewport.width - miniature.x - miniature.width < 24);
      const miniDirection = () => radar.evaluate(node => [
        parseFloat(node.style.getPropertyValue('--heading')), parseFloat(node.style.getPropertyValue('--arc')),
      ]);
      const [startHeading, startArc] = await miniDirection();
      await rotate(20);
      assert.ok(Math.abs((await miniDirection())[0] - startHeading - 20) < .01);
      await rotate(-20);
      await page.locator('[data-command="in"]').click();
      await page.waitForFunction(arc => parseFloat(document.querySelector('.map-cone').style.getPropertyValue('--arc')) < arc, startArc);
      await page.locator('[data-command="out"]').click();
      await page.waitForFunction(arc => Math.abs(parseFloat(document.querySelector('.map-cone').style.getPropertyValue('--arc')) - arc) < .01, startArc);
      const box = await shortcuts.boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= width, 'dock fits the viewport');
      const controls = await page.locator('.store_controls > *, .shop-dock, [data-guide-toggle]').evaluateAll(nodes =>
        nodes.filter(node => node.getClientRects().length).map(node => node.getBoundingClientRect().toJSON()));
      for (const [i, a] of controls.entries()) {
        for (const b of controls.slice(i + 1)) {
          assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
            'controls do not overlap');
        }
      }
      if (width <= 520) {
        assert.equal(await page.locator('.shop-dock').isVisible(), false);
        assert.equal(await page.locator('[data-guide-toggle]').isVisible(), false);
        await openMenu();
        const choices = page.locator('#store-links button');
        assert.equal(await choices.count(), 4);
        assert.ok(await choices.evaluateAll(buttons => buttons.every(button => {
          const r = button.getBoundingClientRect();
          return r.height >= 44 && button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        })));
        await toggle.tap();
        await openMenu();
      }
      await page.click('.shop-map');
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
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
      assert.deepEqual(await miniDirection(), [north, arc]);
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
      await openFromDock('catalogue');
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
      await shortcuts.waitFor();
      if (width <= 520) {
        assert.ok(await toggle.evaluate(el => el === document.activeElement));
        // After dismissing by swipe, the restored focus should work immediately.
        await page.keyboard.press('Enter');
        assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
      }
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
      const closeProduct = page.locator('.scene-coat:visible [data-product-close]');
      assert.ok(await closeProduct.evaluate(button => {
        const { left, top, width, height } = button.getBoundingClientRect();
        return [[.2, .5], [.5, .2], [.5, .5], [.8, .5], [.5, .8]].every(([x, y]) =>
          button.contains(document.elementFromPoint(left + width * x, top + height * y)));
      }), 'the miniature leaves the product close button accessible');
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
      await openFromDock('catalogue');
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
      await openFromDock('cart');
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
      await openMenu();
      await page.click('[data-guide-toggle]');
      assert.equal(await page.getAttribute('[data-guide-toggle]', 'aria-pressed'), 'true');
      await page.click('[data-guide-toggle]');
      assert.equal(await page.getAttribute('[data-guide-toggle]', 'aria-pressed'), 'false');
      await page.locator('[data-area]').focus();
      await page.keyboard.press('Escape');
      await page.waitForSelector('[data-open]');
      await enter();
      assert.equal(await page.locator('.shop-map').count(), 1);
      await openFromDock('catalogue');
      await page.keyboard.press('Escape');
      await shortcuts.waitFor();
      await page.goto(origin + '/' + lang + '/demo/#product=HBAG007');
      await action('add').waitFor();
      assert.equal(await dialog.locator('.shop-main-photo img').getAttribute('src'), '/tour/products/hbag007.webp');
      await page.reload();
      await enter({ sharedProduct: true });
      assert.equal(await dialog.locator('.shop-main-photo img').getAttribute('src'), '/tour/products/hbag007.webp');
      await action('close').click();
      await shortcuts.waitFor();
      assert.equal(await dialog.locator('.shop-main-photo img').getAttribute('src'), '/tour/products/hbag007.webp');
      assert.deepEqual(errors, []);
      assert.deepEqual(requests.filter(url => url.startsWith('http')), []);
    } finally {
      await page.close();
    }
  });
}
