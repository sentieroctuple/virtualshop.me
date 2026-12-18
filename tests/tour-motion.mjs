import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const preview = process.env.TOUR_PREVIEW_URL || 'http://127.0.0.1:8788';
let browser;
before(async () => {
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE, args: ['--enable-unsafe-swiftshader'] });
});
after(async () => { await browser?.close(); });

async function openTour(width, reducedMotion) {
  const page = await browser.newPage({ viewport: { width, height: width < 500 ? 844 : 900 }, hasTouch: width < 500, reducedMotion });
  page.setDefaultTimeout(10_000);
  await page.goto(new URL('/fr/demo/', preview).href);
  await page.locator('[data-open]').click();
  await page.locator('[data-viewer] dialog[data-demo-intro][open] [data-enter-demo]').click();
  await page.locator('.shop-dock').waitFor({ timeout: 35_000 });
  await page.locator('[data-product-select]').waitFor({ timeout: 35_000 });
  await page.locator('[data-area]').evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
  return page;
}

const kr = page => page.locator('#virtualshop-krpano');
const products = page => page.locator('[data-product-select]');
const categories = page => page.locator('[data-category-select]');
const delta = (a, b) => Math.abs(((a - b + 540) % 360 + 360) % 360 - 180);

async function camera(page) {
  return kr(page).evaluate(k => ['hlookat', 'vlookat', 'fov'].map(key => k.get('view.' + key)));
}

async function look(page, h, v, fov) {
  await kr(page).evaluate(async (k, view) => {
    k.get('global').actions.lookat(...view);
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, [h, v, fov]);
}

async function recordFrames(page) {
  await kr(page).evaluate(k => {
    const trace = { frames: [], running: true };
    window.__tourMotionTrace = trace;
    function sample() {
      trace.frames.push([...['hlookat', 'vlookat', 'fov'].map(key => k.get('view.' + key)),
        k.get('hotspot[coat_card]').visible]);
      if (trace.running) requestAnimationFrame(sample);
    }
    sample();
  });
}

async function settledCard(page, selector) {
  await page.waitForFunction(id => {
    const dialog = document.querySelector('[data-viewer] ' + id);
    return dialog?.querySelector('[data-product-close]') === document.activeElement;
  }, selector);
  return page.locator('[data-viewer] ' + selector);
}

async function verifyPlacement(page, dialog, pin, width) {
  const bounds = await dialog.evaluate((sheet, name) => {
    const stage = document.querySelector('[data-area]').getBoundingClientRect();
    const button = document.querySelector('[data-product-marker="' + name + '"]');
    const b = button.getBoundingClientRect(), r = sheet.getBoundingClientRect();
    return { dx: b.left + b.width / 2 - stage.left - stage.width / 2,
      dy: b.top + b.height / 2 - stage.top - stage.height / 2,
      cardOffset: r.left + r.width / 2 - b.left - b.width / 2, gap: b.top - r.bottom,
      margins: [r.left - stage.left, stage.right - r.right, r.top - stage.top, stage.bottom - r.bottom] };
  }, pin);
  assert.ok(Math.abs(bounds.dx) < 2 && Math.abs(bounds.dy) < 2, 'the + is centered on both axes: ' + JSON.stringify(bounds));
  assert.ok(Math.abs(bounds.cardOffset) < 3 && bounds.gap >= 2, 'the card sits directly above the button with a gap');
  assert.ok(bounds.margins.every(n => n >= -1), 'the complete card fits the ' + width + 'px viewport: ' + JSON.stringify(bounds));
  const visibleLogo = await dialog.evaluate(async sheet => {
    const viewer = document.getElementById('virtualshop-krpano');
    const fixed = viewer.get('layer[store_brand]').sprite;
    if (!fixed.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    const img = sheet.querySelector('img[alt="Virtualshop.me"]');
    if (matchMedia('(max-width: 520px)').matches) return !img || getComputedStyle(img).visibility === 'hidden';
    await img.decode();
    const rect = img.getBoundingClientRect();
    const brand = fixed.getBoundingClientRect();
    const overlapsBrand = rect.left < brand.right && rect.right > brand.left &&
      rect.top < brand.bottom && rect.bottom > brand.top;
    return img.naturalWidth > 0 && rect.width > 0 && !overlapsBrand;
  });
  assert.ok(visibleLogo, 'the tour logo stays visible, with a separate card logo on larger screens');
}

for (const width of [320, 390, 1440]) for (const motion of ['reduce', 'no-preference']) {
  test(`product framing at ${width}px with reduced-motion=${motion}`, async () => {
    const page = await openTour(width, motion);
    try {
      const [h, v] = await kr(page).evaluate(k => {
        const pin = k.get('hotspot[coat_pin]'); return [pin.ath, pin.atv];
      });
      await look(page, h + 84, v + 16, 80);
      const start = await camera(page);
      await recordFrames(page);
      await products(page).selectOption('WCOAT030');
      const dialog = await settledCard(page, '#coat-dialog');
      const end = await camera(page);
      const frames = await page.evaluate(() => {
        window.__tourMotionTrace.running = false;
        return window.__tourMotionTrace.frames;
      });
      assert.ok(delta(end[0], h) < .15 && Math.abs(end[1] - v) < .15, 'final optical axis matches the native hotspot');
      assert.ok(end[2] <= (width < 500 ? 60.1 : 50.1) && end[2] < start[2] - 5);
      const between = frames.filter(([heading, , fov]) => delta(heading, h) > 2 && delta(heading, start[0]) > 2 &&
        fov < start[2] - .5 && fov > end[2] + .5);
      if (motion === 'reduce') {
        assert.ok(frames.every(([heading, , fov]) =>
          (delta(heading, h) < .5 || delta(heading, start[0]) < .5) &&
          (Math.abs(fov - end[2]) < .5 || Math.abs(fov - start[2]) < .5)), 'no visibly interpolated frames in reduced motion');
      } else {
        assert.ok(between.length > 0, 'the rendered camera pans and zooms together before reaching the product');
        const turn = frames.slice(1).reduce((sum, f, i) => sum + delta(f[0], frames[i][0]), 0);
        assert.ok(turn <= delta(start[0], h) + 2, 'the camera follows the short arc without reversing or snapping back');
      }
      assert.ok(frames.every(([heading, pitch, fov, visiblyOpen]) => !visiblyOpen ||
        (delta(heading, h) < .5 && Math.abs(pitch - v) < .5 && Math.abs(fov - end[2]) < .5)),
        'the card must not flash at an intermediate position');
      await verifyPlacement(page, dialog, 'coat_pin', width);
      await dialog.locator('[data-product-close]').click();
      await look(page, h + 8, v + 2, 32);
      await products(page).selectOption('WCOAT030');
      await settledCard(page, '#coat-dialog');
      assert.ok((await camera(page))[2] <= 32.1, 'a closer visitor view must not zoom back out');
    } finally { await page.close(); }
  });
}

test('a new product, manual turn or category cancels a framing animation', async () => {
  const page = await openTour(1440, 'no-preference');
  try {
    const other = await products(page).locator('option').evaluateAll(options =>
      options.map(o => o.value).find(value => value && value !== 'WCOAT030'));
    assert.ok(other);
    async function startMoving() {
      await look(page, 95, 15, 80);
      await products(page).selectOption('WCOAT030');
      await page.waitForFunction(() => {
        const fov = document.getElementById('virtualshop-krpano').get('view.fov');
        return fov > 52 && fov < 79;
      });
    }
    await startMoving();
    await products(page).selectOption(other);
    await products(page).selectOption(other);
    const dialog = await settledCard(page, '#catalog-dialog');
    assert.equal(await products(page).inputValue(), other);
    const expanded = page.locator('[data-viewer] [data-product-marker][aria-expanded="true"]');
    assert.equal(await expanded.count(), 1);
    await verifyPlacement(page, dialog, await expanded.getAttribute('data-product-marker'), 1440);
    const select = dialog.locator('[data-shop="heart"]');
    await select.click();
    assert.equal(await select.getAttribute('aria-pressed'), 'true');
    await dialog.locator('[data-product-close]').click();

    await startMoving();
    await page.locator('[data-area]').focus();
    await page.keyboard.press('ArrowLeft');
    const interrupted = await camera(page);
    // Wait past the interrupted native tween so a stale completion callback cannot pass unnoticed.
    await page.waitForTimeout(800);
    const later = await camera(page);
    assert.ok(delta(later[0], interrupted[0]) < .2 && Math.abs(later[2] - interrupted[2]) < .2);
    assert.ok(delta(later[0], -2.81) > 2, 'manual input retains control before the target is reached');

    await products(page).selectOption(other);
    await categories(page).selectOption('handbags');
    await page.waitForFunction(() => document.getElementById('virtualshop-krpano').get('xml.scene') === 'p06' &&
      !document.querySelector('[data-category-select]').disabled);
    await categories(page).selectOption('entrance');
    await products(page).locator('option[value="' + other + '"]').waitFor({ state: 'attached' });
    await products(page).selectOption(other);
    const returned = await settledCard(page, '#catalog-dialog');
    assert.equal(await returned.locator('[data-shop="heart"]').getAttribute('aria-pressed'), 'true', 'favorite persists across scenes');
    const active = await kr(page).evaluate(k => k.get('global').hotspot.getArray()
      .filter(s => !s.isblending && s.visible && (s.name === 'coat_card' || s.name.startsWith('product_card_')))
      .map(s => s.name));
    assert.deepEqual(active, ['product_card_p01']);
  } finally { await page.close(); }
});

for (const motion of ['reduce', 'no-preference']) {
  test(`walking through a floor chevron honors reduced-motion=${motion}`, async () => {
    const page = await openTour(1440, motion);
    try {
      const [h, v] = await kr(page).evaluate(k => {
        const spot = k.get('hotspot[walk_p03]');
        const native = k.get('global');
        window.__walkBlends = [];
        native.events.addListener('onblendstart', () => window.__walkBlends.push({
          scene: k.get('xml.scene'), duration: Number(k.get('blendtime')),
        }));
        return [spot.ath, spot.atv];
      });
      // Activate the actual projected arrow away from screen centre.
      await look(page, h + 12, v - 4, 58);
      await page.locator('[data-viewer] [data-walk="p03"]').click();
      await page.waitForFunction(() => document.getElementById('virtualshop-krpano').get('xml.scene') === 'p03' &&
        !document.querySelector('[data-category-select]').disabled);
      if (motion === 'no-preference') {
        await page.waitForFunction(() => window.__walkBlends.some(b => b.scene === 'p03' && b.duration > 0));
      }
      const timed = await page.evaluate(() => window.__walkBlends.filter(b => b.scene === 'p03' && b.duration > 0));
      assert.equal(timed.length > 0, motion === 'no-preference', 'the real engine blends the two panoramas only in normal motion');
    } finally { await page.close(); }
  });
}
