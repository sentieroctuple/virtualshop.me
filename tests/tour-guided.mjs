import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const preview = process.env.TOUR_PREVIEW_URL || 'http://127.0.0.1:8788';
const route = ['p01', 'p03', 'p05', 'p06', 'p04', 'p11', 'p12', 'p13', 'p08', 'p01'];
const stops = [['p06', 'HBAG007'], ['p04', 'WCOAT030'], ['p11', 'DRESS037'], ['p13', 'SHOES033']];
const guide = '[data-guide-toggle]';
const menu = '[data-viewer] [data-store-menu]';
let browser;

before(async () => {
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    args: ['--enable-unsafe-swiftshader'],
  });
});
after(async () => { await browser?.close(); });

async function openTour(page, lang) {
  await page.goto(new URL('/' + lang + '/demo/', preview).href);
  await page.locator('[data-open]').click();
  await page.locator('[data-viewer] dialog[data-demo-intro][open] [data-enter-demo]').click();
  await page.waitForFunction(() => {
    const kr = document.getElementById('virtualshop-krpano');
    return kr?.get?.('xml.scene') === 'p01' && !document.querySelector('[data-category-select]').disabled &&
      document.querySelector('[data-product-select]').options.length > 1;
  }, null, { timeout: 35_000 });
  const button = page.locator('[data-viewer] ' + guide);
  if (page.viewportSize().width <= 520) {
    const toggle = page.locator(menu);
    await toggle.waitFor();
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.ok(await button.isHidden());
    await toggle.tap();
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  }
  await button.waitFor({ state: 'visible' });
  await button.scrollIntoViewIfNeeded();
  assert.equal(await button.getAttribute('aria-pressed'), 'false');
  assert.ok(await button.evaluate(el => {
    const box = el.getBoundingClientRect();
    return el.tagName === 'BUTTON' && el.textContent.trim() === el.dataset.startLabel && el.dataset.startLabel &&
      box.left >= 0 && box.right <= window.innerWidth && box.height >= 44 &&
      el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
  }), 'the labelled start button is visible, within the viewport and directly operable');
  return button;
}

async function checkMobileStop(page, button) {
  await page.locator(menu).waitFor({ state: 'hidden' });
  assert.ok(await button.evaluate(el => {
    const r = el.getBoundingClientRect();
    return el === document.activeElement && r.width > 0 && r.height >= 44 &&
      el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
  }), 'the focused stop button is directly operable without reopening the menu');
}

async function checkMobileRestart(page, button) {
  await page.locator(menu + ':focus').waitFor();
  assert.equal(await page.locator(menu).getAttribute('aria-expanded'), 'false');
  assert.ok(await button.isHidden(), 'the guide returned to the mobile menu');
}

// Observe the actual krpano camera and the displayed cards, without controlling its timers.
async function observe(page) {
  await page.locator('#virtualshop-krpano').evaluate(kr => {
    const state = { scenes: [kr.get('xml.scene')], cards: [], animatedScenes: [] };
    window.guidedTourTrace = state;
    const select = document.querySelector('[data-product-select]');
    let lastView, lastScene, currentCard, moveFrames = 0;
    function frame(time) {
      const scene = kr.get('xml.scene');
      if (scene && state.scenes.at(-1) !== scene) state.scenes.push(scene);
      const view = ['hlookat', 'vlookat', 'fov'].map(key => kr.get('view.' + key));
      const moving = scene === lastScene && view.some((value, i) => Math.abs(value - lastView[i]) > .02);
      moveFrames = moving ? moveFrames + 1 : 0;
      if (moveFrames >= 3 && !state.animatedScenes.includes(scene)) state.animatedScenes.push(scene);
      lastView = view;
      lastScene = scene;
      const spot = kr.get('hotspot[product_card_' + scene + ']');
      const sheet = spot?.visible && spot.sprite?.querySelector('[role="dialog"]');
      const key = sheet && select.value ? scene + ':' + select.value : '';
      if (currentCard && currentCard.key !== key) {
        currentCard.closed = time;
        currentCard = undefined;
      }
      if (!currentCard && key && sheet.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) {
        const photo = sheet.querySelector('[data-product-image], .gallery-photos img');
        currentCard = { key, scene, ref: select.value, opened: time,
          sku: sheet.querySelector('[data-product-sku], .spec dd')?.textContent.trim(),
          title: sheet.querySelector('h2')?.textContent.trim(), photo: photo?.getAttribute('src') };
        state.cards.push(currentCard);
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}

async function waitForCard(page, index) {
  await page.waitForFunction(n => window.guidedTourTrace.cards.length > n, index, { timeout: 40_000 });
  return page.evaluate(n => window.guidedTourTrace.cards[n], index);
}

for (const [width, height, lang, reducedMotion] of [[1440, 900, 'fr', 'no-preference'], [320, 740, 'ja', 'reduce']]) {
  test(`four real guided stops and return to the entrance at ${width}px (${reducedMotion})`, async () => {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 500, reducedMotion });
    try {
      const button = await openTour(page, lang);
      const response = await page.request.get(new URL('/tour/products.json', preview).href);
      assert.ok(response.ok());
      const manifest = await response.json();
      await observe(page);
      await button.focus();
      await page.keyboard.press('Enter');
      assert.equal(await button.getAttribute('aria-pressed'), 'true');
      assert.ok(await button.evaluate(el => el.textContent.trim() === el.dataset.stopLabel));
      if (width <= 520) await checkMobileStop(page, button);
      for (const [index, [scene, ref]] of stops.entries()) {
        const card = await waitForCard(page, index);
        assert.equal(card.scene, scene);
        assert.equal(card.ref, ref);
        assert.ok(manifest.scenes[scene].some(placement => placement.refid === ref));
        const product = manifest.products[ref];
        if (ref === 'WCOAT030') {
          // The flagship coat uses its multi-view product sheet, including its original reference.
          assert.equal(card.sku, ref);
          assert.equal(card.title, 'Single Blade Wool Coat');
          assert.equal(card.photo, '/media/wcoat030-front.webp');
        } else {
          assert.equal(card.sku, product.sku);
          assert.equal(card.title, product.translations?.[lang]?.name || product.name);
          assert.equal(card.photo, product.image);
        }
        assert.equal(await button.getAttribute('aria-pressed'), 'true');
        assert.ok(await button.evaluate(el => el === document.activeElement), 'automatic stops preserve keyboard focus');
        const fits = await page.locator('[data-viewer] [role="dialog"]:visible').evaluate(async sheet => {
          const photo = sheet.querySelector('[data-product-image], .gallery-photos img');
          await photo.decode();
          const area = document.querySelector('[data-area]').getBoundingClientRect();
          const r = sheet.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && r.left >= area.left - 1 && r.right <= area.right + 1 &&
            r.top >= area.top - 1 && r.bottom <= area.bottom + 1;
        });
        assert.ok(fits, scene + ' has a visible product card inside the panorama');
      }
      await page.waitForFunction(() => {
        const kr = document.getElementById('virtualshop-krpano');
        return document.querySelector('[data-guide-toggle]').getAttribute('aria-pressed') === 'false' &&
          kr.get('xml.scene') === 'p01' && Math.abs(((kr.get('view.hlookat') + 180) % 360 + 360) % 360 - 180) < .2 &&
          Math.abs(kr.get('view.vlookat') - 7) < .2 && Math.abs(kr.get('view.fov') - 80) < .2;
      }, null, { timeout: 35_000 });
      assert.equal(await page.locator('[data-viewer] [role="dialog"]:visible').count(), 0);
      if (width <= 520) {
        await checkMobileRestart(page, button);
        await page.keyboard.press('Enter');
        await button.waitFor();
      } else {
        assert.ok(await button.evaluate(el => el === document.activeElement), 'the visitor can restart with the keyboard');
      }
      assert.ok(await button.evaluate(el => el.textContent.trim() === el.dataset.startLabel));
      const trace = await page.evaluate(() => window.guidedTourTrace);
      assert.deepEqual(trace.scenes, route);
      assert.deepEqual(trace.cards.map(c => [c.scene, c.ref]), stops);
      for (const card of trace.cards) assert.ok(card.closed - card.opened >= 4300, card.key + ' has time to read');
      if (reducedMotion === 'reduce') assert.deepEqual(trace.animatedScenes, [], 'reduced motion avoids animated camera travel');
      else assert.ok(trace.animatedScenes.some(scene => ['p03', 'p05', 'p12', 'p08'].includes(scene)),
        'the camera moves through intermediate frames in the aisles between product displays');
    } finally { await page.close(); }
  });
}

test('the guide can stop, restart from another section, and yield immediately to manual camera control', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' });
  try {
    const button = await openTour(page, 'en');
    await observe(page);
    await button.focus();
    await page.keyboard.press('Space');
    await waitForCard(page, 0);
    await checkMobileStop(page, button);
    await page.keyboard.press('Enter');
    assert.equal(await button.getAttribute('aria-pressed'), 'false');
    await checkMobileRestart(page, button);
    await page.locator('[data-category-select]').selectOption('shoes');
    await page.waitForFunction(() => document.getElementById('virtualshop-krpano').get('xml.scene') === 'p13' &&
      !document.querySelector('[data-category-select]').disabled);
    await new Promise(resolve => setTimeout(resolve, 6500));
    assert.equal(await page.locator('#virtualshop-krpano').evaluate(kr => kr.get('xml.scene')), 'p13');
    assert.equal(await page.evaluate(() => window.guidedTourTrace.cards.length), 1);
    await page.locator(menu).tap();
    await button.tap();
    assert.equal(await button.getAttribute('aria-pressed'), 'true');
    assert.equal((await waitForCard(page, 1)).ref, stops[0][1]);
    const area = page.locator('[data-area]');
    await area.focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await button.getAttribute('aria-pressed'), 'false');
    const state = await page.locator('#virtualshop-krpano').evaluate(kr => ({
      scene: kr.get('xml.scene'), heading: kr.get('view.hlookat'), seen: window.guidedTourTrace.cards.length,
    }));
    // Outlast one scheduled reading interval to catch stale callbacks from either run.
    await new Promise(resolve => setTimeout(resolve, 6500));
    const after = await page.locator('#virtualshop-krpano').evaluate(kr => ({
      scene: kr.get('xml.scene'), heading: kr.get('view.hlookat'), seen: window.guidedTourTrace.cards.length,
    }));
    assert.deepEqual(after, state);
    assert.equal(await button.getAttribute('aria-pressed'), 'false');
  } finally { await page.close(); }
});

test('focusing the favorite button gives the visitor unlimited reading time and keyboard control of the product card', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' });
  try {
    const button = await openTour(page, 'fr');
    await observe(page);
    await button.press('Enter');
    const card = await waitForCard(page, 0);
    assert.equal(card.ref, 'HBAG007');
    const sheet = page.locator('[data-viewer] #catalog-dialog:visible');
    const select = sheet.locator('[data-shop="heart"]');
    assert.equal(await button.getAttribute('aria-pressed'), 'true');
    assert.equal(await select.getAttribute('aria-pressed'), 'false');
    await select.focus();
    assert.equal(await button.getAttribute('aria-pressed'), 'false', 'taking keyboard focus stops the guide');
    // Let the real five-second reading deadline pass before trying to use the card.
    await new Promise(resolve => setTimeout(resolve, 6000));
    assert.ok(await select.evaluate(el => el === document.activeElement));
    assert.equal(await page.locator('#virtualshop-krpano').evaluate(kr => kr.get('xml.scene')), 'p06');
    assert.equal(await page.evaluate(() => window.guidedTourTrace.cards.length), 1);
    await page.keyboard.press('Space');
    assert.equal(await select.getAttribute('aria-pressed'), 'true', 'the displayed product remains selectable');
    await sheet.locator('[data-product-close]').press('Enter');
    await sheet.waitFor({ state: 'hidden' });
  } finally { await page.close(); }
});

test('the stop button retains focus while the first destination is still loading', async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  let releaseImages;
  const imagesHeld = new Promise(resolve => { releaseImages = resolve; });
  try {
    const button = await openTour(page, 'fr');
    await observe(page);
    const destinationImage = '**/tour/scenes/p03/**';
    await page.route(destinationImage, async route => {
      await imagesHeld;
      await route.continue();
    });
    const request = page.waitForRequest(destinationImage, { timeout: 15_000 });
    await button.press('Enter');
    await request;
    const section = page.locator('[data-category-select]');
    assert.ok(await section.isDisabled(), 'scene images really are outstanding');
    assert.equal(await button.getAttribute('aria-pressed'), 'true');
    assert.ok(await button.evaluate(el => el === document.activeElement));
    await page.keyboard.press('Space');
    assert.equal(await button.getAttribute('aria-pressed'), 'false');
    assert.ok(await section.isDisabled(), 'the stop took effect before releasing the images');
    assert.ok(await button.evaluate(el => el === document.activeElement), 'stopping during loading preserves focus');
    const received = page.waitForResponse(r => r.url().includes('/tour/scenes/p03/') && r.ok());
    releaseImages();
    await received;
    await page.waitForFunction(() => document.getElementById('virtualshop-krpano').get('xml.scene') === 'p03' &&
      !document.querySelector('[data-category-select]').disabled);
    // The guided pause in this aisle is 450 ms; an outstanding callback would already move on.
    await new Promise(resolve => setTimeout(resolve, 1800));
    assert.deepEqual(await page.evaluate(() => window.guidedTourTrace.scenes), ['p01', 'p03']);
    assert.equal(await button.getAttribute('aria-pressed'), 'false');
    assert.ok(await button.evaluate(el => el === document.activeElement));
  } finally {
    releaseImages();
    await page.unrouteAll({ behavior: 'wait' });
    await page.close();
  }
});
