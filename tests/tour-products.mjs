import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';

// Use the same preview and Playwright environment as tests/tour-modal.mjs.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const preview = process.env.TOUR_PREVIEW_URL || 'http://127.0.0.1:8788';
let browser;
before(async () => {
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    args: ['--enable-unsafe-swiftshader'],
  });
});
after(async () => { await browser?.close(); });

async function readManifest(lang) {
  const manifest = JSON.parse(await readFile(new URL('../public/tour/products.json', import.meta.url), 'utf8'));
  for (const product of Object.values(manifest.products)) {
    if (lang === 'en') continue;
    const translated = product.translations[lang];
    assert.ok(translated.name.trim());
    assert.equal(Boolean(translated.description), Boolean(product.description));
    Object.assign(product, translated);
  }
  return manifest;
}

test('every catalogue reference has a local photo, translated copy and a position in the shop', async () => {
  const manifest = await readManifest('en');
  const placed = new Set();
  for (const [scene, entries] of Object.entries(manifest.scenes)) {
    assert.match(scene, /^p\d{2}$/);
    const points = new Set();
    for (const { refid, ath, atv } of entries) {
      assert.ok(manifest.products[refid]);
      assert.ok(Number.isFinite(ath) && Math.abs(ath) <= 180);
      assert.ok(Number.isFinite(atv) && Math.abs(atv) <= 90);
      const key = [refid, ath, atv].join('/');
      assert.ok(!points.has(key), 'duplicate placement ' + scene + '/' + key);
      points.add(key);
      placed.add(refid);
    }
  }
  assert.deepEqual([...placed].sort(), Object.keys(manifest.products).sort());
  const photos = Object.values(manifest.products).map(product => product.image.split('/').at(-1));
  assert.deepEqual((await readdir(new URL('../public/tour/products/', import.meta.url))).sort(), photos.sort());
  for (const product of Object.values(manifest.products)) {
    assert.match(product.image, /^\/tour\/products\/[a-z0-9]+\.webp$/);
    assert.ok((await stat(new URL('../public' + product.image, import.meta.url))).size > 0);
    for (const lang of ['fr', 'ja']) {
      const translation = product.translations[lang];
      assert.ok(translation.name.trim());
      assert.equal(Boolean(translation.description), Boolean(product.description));
    }
  }
});

async function openTour(page, lang) {
  await page.goto(new URL('/' + lang + '/demo/', preview).href);
  await page.locator('[data-open]').click();
  await page.locator('[data-viewer] dialog[data-demo-intro][open] [data-enter-demo]').click();
  await page.locator('[data-viewer] [data-tools]').waitFor({ timeout: 35_000 });
  await page.locator('[data-viewer]').evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
}

function marker(page, name) {
  return page.locator('[data-viewer] button[data-product-marker="' + name + '"]');
}

async function setView(page, h, v, fov) {
  await page.locator('#virtualshop-krpano').evaluate(async (kr, camera) => {
    kr.set('view.fov', camera.fov);
    kr.set('view.hlookat', camera.h);
    kr.set('view.vlookat', camera.v);
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, { h, v, fov });
}

async function measureGlyph(page, name) {
  return marker(page, name).evaluate(button => {
    const box = button.getBoundingClientRect();
    const glyph = button.querySelector(':scope > span[aria-hidden="true"]').getBoundingClientRect();
    const area = button.closest('[data-viewer]').getBoundingClientRect();
    return { width: box.width, height: box.height, diameter: glyph.width,
      inFrame: box.left >= area.left && box.right <= area.right && box.top >= area.top && box.bottom <= area.bottom };
  });
}

function markerList(manifest, scene) {
  const items = [];
  for (const [index, placement] of (manifest.scenes[scene] || []).entries()) {
    const product = manifest.products[placement.refid];
    assert.ok(product, 'missing catalogue entry for ' + placement.refid);
    const coat = product.sku.toUpperCase() === 'WCOAT030' || placement.refid.toUpperCase() === 'WCOAT030';
    if (coat && scene === 'p01') continue;
    items.push({ ...placement, product, coat, name: 'product_' + scene + '_' + index });
  }
  return items;
}

async function selectScene(page, scene, entries) {
  const select = page.locator('[data-category-select]');
  const viewer = page.locator('#virtualshop-krpano');
  const current = await viewer.evaluate(kr => kr.get('xml.scene'));
  if (current !== scene) {
    const category = select.locator('option[data-scene="' + scene + '"]');
    if (await category.count()) {
      await select.selectOption(await category.getAttribute('value'));
    } else {
      // The handbag island is reached on foot from the coats aisle.
      assert.equal(scene, 'p02');
      if (current !== 'p04') await select.selectOption('coats');
      const walk = page.locator('[data-walk="p02"]');
      await page.waitForFunction(() => {
        const kr = document.getElementById('virtualshop-krpano');
        return kr.get('xml.scene') === 'p04' && !document.querySelector('[data-category-select]').disabled
          && kr.get('hotspot[walk_p02]')?.sprite?.querySelector('button');
      });
      const target = await viewer.evaluate(kr => {
        const spot = kr.get('hotspot[walk_p02]');
        return { h: spot.ath, v: spot.atv };
      });
      await setView(page, target.h, target.v, 58);
      await walk.press('Enter');
    }
  }
  const names = entries.map(entry => entry.name);
  if (scene === 'p01') names.push('coat_pin');
  await page.waitForFunction(({ scene, names }) => {
    const kr = document.getElementById('virtualshop-krpano');
    if (kr?.get('xml.scene') !== scene || document.querySelector('[data-category-select]').disabled) return false;
    if (kr.get('global').hotspot.getArray().some(s => s.isblending)) return false;
    return names.every(n => kr.get('hotspot[' + n + ']')?.sprite?.querySelector('button[data-product-marker]'));
  }, { scene, names }, { timeout: 35_000 });
  const active = await page.locator('[data-viewer] button[data-product-marker]')
    .evaluateAll(buttons => buttons.map(b => b.dataset.productMarker).sort());
  assert.deepEqual(active, names.sort(), 'the new scene must have exactly its own markers');
}

for (const [lang, width, height] of [['fr', 1440, 900], ['ja', 390, 844], ['en', 1024, 768]]) {
  const touch = width < 500;
  const options = { viewport: { width, height }, hasTouch: touch, reducedMotion: 'reduce' };

  test(`product glyph responds to both axes and zoom, with a 44 px target at ${width}px`, async () => {
    const page = await browser.newPage(options);
    try {
      await openTour(page, lang);
      const pin = marker(page, 'coat_pin');
      await pin.waitFor({ state: 'attached' });
      const { h, v } = await page.locator('#virtualshop-krpano').evaluate(kr => {
        const spot = kr.get('hotspot[coat_pin]');
        return { h: spot.ath, v: spot.atv };
      });
      const samples = [];
      for (const [dx, dy, fov] of [[0, 0, 70], [12, 0, 70], [0, 12, 70], [-12, 0, 70], [12, 0, 48]]) {
        await setView(page, h + dx, v + dy, fov);
        const sample = await measureGlyph(page, 'coat_pin');
        assert.ok(sample.inFrame, 'measure the actual painted button inside the panorama');
        assert.ok(sample.width >= 44 && sample.height >= 44, 'the whole button keeps a 44 px target');
        assert.ok(sample.diameter > 0 && sample.diameter < sample.width);
        samples.push(sample);
      }
      const [center, horizontal, vertical, opposite, zoomed] = samples;
      for (const peripheral of [horizontal, vertical, opposite]) {
        assert.ok(center.diameter - peripheral.diameter > 2, 'the glyph must shrink away from centre');
        assert.equal(peripheral.width, center.width);
        assert.equal(peripheral.height, center.height);
      }
      assert.ok(Math.abs(horizontal.diameter - vertical.diameter) < 1, 'equal angular offsets on different axes');
      assert.ok(Math.abs(horizontal.diameter - opposite.diameter) < 1, 'both sides of the centre');
      assert.ok(horizontal.diameter - zoomed.diameter > .5, 'the same angle lies farther out when zoomed in');
    } finally { await page.close(); }
  });

  test(`native catalogue card stays on its product and is rebuilt on return at ${width}px`, async () => {
    // The workspace manifest is the independent source for the expected placement and copy.
    const manifest = await readManifest(lang);
    const scenes = Object.keys(manifest.scenes).map(scene => ({ scene, entries: markerList(manifest, scene) }));
    const candidates = scenes.flatMap(s => s.entries.filter(e => !e.coat && Math.abs(e.atv) < 50)
      .map(item => ({ ...s, item })));
    assert.ok(candidates.length, 'the catalogue must contain a generic product to exercise');
    // Cover both documented and undescribed pieces whenever the curated tour contains both.
    const { scene, entries, item } = candidates.find(c => Boolean(c.item.product.description) === !touch) ?? candidates[0];
    const page = await browser.newPage(options);
    try {
      await openTour(page, lang);
      await selectScene(page, scene, entries);
      await setView(page, item.ath, item.atv, 58);
      const pin = marker(page, item.name);
      const centered = await measureGlyph(page, item.name);
      await setView(page, item.ath, item.atv + 12, 58);
      const peripheral = await measureGlyph(page, item.name);
      assert.ok(centered.diameter - peripheral.diameter > 2 && peripheral.inFrame);
      assert.ok(peripheral.width >= 44 && peripheral.height >= 44);
      await setView(page, item.ath, item.atv, 58);
      if (touch) await pin.tap();
      else await pin.click();
      const dialog = page.locator('[data-viewer] #catalog-dialog[role=dialog]');
      const close = dialog.locator('[data-product-close]');
      await close.waitFor();
      assert.equal(await dialog.getByRole('heading', { name: item.product.name, exact: true }).count(), 1);
      assert.equal(await dialog.locator('[data-product-name]').getAttribute('lang'), lang);
      assert.equal(await dialog.locator('[data-product-sku]').textContent(), item.product.sku);
      const description = dialog.locator('[data-product-description]');
      if (item.product.description) assert.equal(await description.textContent(), item.product.description);
      else assert.equal(await description.count(), 0);
      const image = await dialog.locator('[data-product-image]').evaluate(async img => {
        await img.decode();
        return { path: new URL(img.currentSrc).pathname, width: img.naturalWidth };
      });
      assert.equal(image.path, new URL(item.product.image, preview).pathname);
      assert.ok(image.width > 0);
      const brand = dialog.getByRole('img', { name: 'Virtualshop.me' });
      if (touch) {
        assert.equal(await brand.count(), 0, 'the fixed player logo is not repeated on small screens');
      } else {
        assert.ok(await brand.isVisible());
        assert.ok(await brand.evaluate(img => !img.closest('a,button') && !img.closest('.coat-scroll')));
      }
      const choice = dialog.locator('[data-shop="heart"]');
      await choice.click();
      assert.equal(await choice.getAttribute('aria-pressed'), 'true');
      const kr = page.locator('#virtualshop-krpano');
      const native = await kr.evaluate((element, scene) => {
        const card = element.get('hotspot[product_card_' + scene + ']');
        return card && { visible: card.visible, h: card.ath, v: card.atv,
          ownsDialog: card.sprite?.querySelector('#catalog-dialog') === document.querySelector('[data-viewer] #catalog-dialog'),
          heading: element.get('view.hlookat'), pitch: element.get('view.vlookat'), fov: element.get('view.fov') };
      }, scene);
      assert.ok(native?.visible && native.ownsDialog, 'the rendered dialog belongs to the native hotspot');
      assert.ok(Math.abs(native.h - item.ath) < .01 && Math.abs(native.v - item.atv) < .01);
      const before = await dialog.boundingBox();
      await setView(page, native.heading + 6, native.pitch, native.fov);
      const after = await dialog.boundingBox();
      assert.ok(before && after && Math.abs(after.x - before.x) > 5, 'the card moves when the camera turns');

      const next = scenes.find(s => s.scene !== scene && s.entries.length);
      assert.ok(next, 'another populated scene must be available');
      await selectScene(page, next.scene, next.entries);
      assert.equal(await page.locator('[data-viewer] #catalog-dialog').count(), 0, 'no card survives a scene change');
      await selectScene(page, scene, entries);
      assert.equal(await dialog.count(), 0);
      await setView(page, item.ath, item.atv, 58);
      await pin.focus();
      await pin.press(touch ? 'Space' : 'Enter');
      await close.waitFor();
      assert.equal(await pin.getAttribute('aria-expanded'), 'true');
      assert.equal(await choice.getAttribute('aria-pressed'), 'true', 'a choice survives a walk through the shop');
      await choice.click();
      assert.equal(await choice.getAttribute('aria-pressed'), 'false');
      await close.click();
      await dialog.waitFor({ state: 'hidden' });
      assert.equal(await pin.getAttribute('aria-expanded'), 'false');
      assert.ok(await pin.evaluate(node => node === document.activeElement), 'closing returns focus to the marker');
    } finally { await page.close(); }
  });
}

for (const [width, lang] of [[390, 'ja'], [1440, 'fr']]) {
  test(`the selected product photo enlarges in a fixed krpano layer and returns to its hotspot at ${width}px`, async () => {
    const touch = width < 500;
    const page = await browser.newPage({ viewport: { width, height: 840 }, hasTouch: touch, reducedMotion: 'reduce' });
    try {
      const manifest = await readManifest(lang);
      const entries = markerList(manifest, 'p01');
      await openTour(page, lang);
      await selectScene(page, 'p01', entries);
      const catalogueItem = entries.find(entry => !entry.coat);
      assert.ok(catalogueItem);
      for (const refid of ['WCOAT030', catalogueItem.refid]) {
        await page.locator('[data-product-select]').selectOption(refid);
        const card = page.locator('[data-viewer] .scene-coat:visible');
        await card.locator('[data-product-close]').waitFor();
        if (refid === 'WCOAT030') await card.locator('.gallery-options .option-1').click();
        const photo = card.locator('[data-photo-expand]:visible');
        const originalImage = await photo.evaluate(button => button.parentElement.querySelector('img').src);
        const original = await photo.boundingBox();
        const camera = () => page.locator('#virtualshop-krpano').evaluate(kr =>
          ['xml.scene', 'view.hlookat', 'view.vlookat', 'view.fov'].map(key => kr.get(key)));
        const originalCamera = await camera();
        if (touch) await photo.tap();
        else await photo.press('Enter');
        const enlarged = page.locator('[data-viewer] .shop-zoom[open] [data-photo-collapse]');
        await enlarged.waitFor();
        assert.ok(await enlarged.evaluate(button => {
          const layer = document.getElementById('virtualshop-krpano').get('layer[store_windows]');
          return layer?.htmlelement.contains(button) && !button.closest(':modal') && !button.closest('.scene-coat');
        }));
        assert.equal(await enlarged.locator('img').evaluate(async img => { await img.decode(); return img.src; }), originalImage);
        const large = await enlarged.boundingBox();
        const area = await page.locator('[data-area]').boundingBox();
        assert.ok(large.width > original.width * 1.5 && large.height > original.height * 1.5);
        assert.ok(large.x >= area.x - 2 && large.y >= area.y - 2 && large.x + large.width <= area.x + area.width + 2 &&
          large.y + large.height <= area.y + area.height + 2, 'enlarged photo fits the panorama');
        if (touch) await enlarged.tap();
        else await page.keyboard.press('Escape');
        await enlarged.waitFor({ state: 'detached' });
        assert.ok(await photo.evaluate(button => button === document.activeElement));
        assert.equal(await photo.evaluate(button => button.parentElement.querySelector('img').src), originalImage);
        assert.equal(await page.locator('[data-product-select]').inputValue(), refid);
        assert.deepEqual(await camera(), originalCamera, 'enlarging a photo does not zoom or rotate the panorama');
        await card.locator('[data-product-close]').click();
      }
    } finally { await page.close(); }
  });
}

test('the accessible product selector lists each reference once and opens the nearest placement', async () => {
  const manifest = await readManifest('fr');
  const scenes = Object.entries(manifest.scenes);
  const repeated = scenes.flatMap(([scene, entries]) => {
    const groups = Map.groupBy(entries, e => e.refid);
    return [...groups].filter(([refid, points]) => points.length > 1 && manifest.products[refid].sku !== 'WCOAT030')
      .map(([refid, points]) => ({ scene, refid, points }));
  });
  assert.ok(repeated.length, 'the shop has repeated product placements to distinguish');
  const { scene, refid, points } = repeated[0];
  const entries = markerList(manifest, scene);
  const expectedRefs = new Set(manifest.scenes[scene].map(e => e.refid));
  if (scene === 'p01') expectedRefs.add('WCOAT030');
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' });
  try {
    await openTour(page, 'fr');
    await selectScene(page, scene, entries);
    const selector = page.locator('[data-product-select]');
    await selector.waitFor();
    const options = await selector.locator('option').evaluateAll(nodes => nodes.map(n => n.value).filter(Boolean));
    assert.deepEqual(options.sort(), [...expectedRefs].sort());
    const item = manifest.products[refid];
    // Start on each copy to catch implementations that always use the first.
    for (const point of [points[0], points[1]]) {
      await setView(page, point.ath, point.atv, 58);
      await selector.selectOption(refid);
      const dialog = page.locator('[data-viewer] #catalog-dialog');
      const close = dialog.locator('[data-product-close]');
      await close.waitFor();
      assert.equal(await dialog.locator('[data-product-name]').textContent(), item.name);
      const native = await page.locator('#virtualshop-krpano').evaluate((kr, id) => {
        const card = kr.get('hotspot[product_card_' + id + ']');
        return { h: card.ath, v: card.atv, visible: card.visible };
      }, scene);
      assert.ok(native.visible && Math.abs(native.h - point.ath) < .01 && Math.abs(native.v - point.atv) < .01,
        'select the occurrence nearest the current view');
      await close.click();
      await page.waitForFunction(() => document.activeElement === document.querySelector('[data-product-select]'));
      assert.equal(await selector.inputValue(), '');
    }
    // Looking away from all occurrences must still bring the selected object into the frame.
    const viewer = page.locator('#virtualshop-krpano');
    let startingDistance = 0;
    for (const offset of [170, 90, -90, 0]) {
      await setView(page, points[0].ath + offset, 0, 58);
      startingDistance = await viewer.evaluate((kr, placements) => Math.min(...placements.map(p =>
        kr.get('global').actions.getlooktodistance(null, p.ath, p.atv))), points);
      if (startingDistance > 50) break;
    }
    assert.ok(startingDistance > 50, 'all occurrences must initially lie outside the mobile field of view');
    await selector.selectOption(refid);
    const dialog = page.locator('[data-viewer] #catalog-dialog');
    await dialog.locator('[data-product-close]').waitFor();
    const centered = await viewer.evaluate((kr, id) => {
      const card = kr.get('hotspot[product_card_' + id + ']');
      return kr.get('global').actions.getlooktodistance(null, card.ath, card.atv);
    }, scene);
    assert.ok(centered < 20, 'the selector brings an off-screen product back into view');
  } finally { await page.close(); }
});
