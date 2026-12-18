import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';

// Run with node --test tests/tour-modal.mjs against a running local preview.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const preview = process.env.TOUR_PREVIEW_URL || 'http://127.0.0.1:8788';
const translations = {
  fr: { views: ['Vue de face', 'Vue de profil', 'Vue de dos'], reference: 'Référence', close: 'Fermer la fiche du manteau', collection: 'La collection' },
  en: { views: ['Front view', 'Side view', 'Back view'], reference: 'Style reference', close: 'Close coat details', collection: 'The collection' },
  ja: { views: ['正面', '側面', '背面'], reference: '品番', close: 'コートの商品詳細を閉じる', collection: 'コレクション' },
};
const introCopy = {
  fr: { open: 'Visiter la démo', enter: 'Entrer dans la boutique', statements: ['produits fictifs', 'propriété intellectuelle', 'purement fortuite', 'une petite partie'] },
  en: { open: 'Explore the demo', enter: 'Enter the boutique', statements: ['fictional products', 'intellectual property', 'purely coincidental', 'a small part'] },
  ja: { open: 'デモを体験する', enter: 'ブティックに入る', statements: ['架空の商品', '知的財産権', '偶然の一致', 'ごく一部'] },
};
const productNotice = {
  fr: /article fictif.*ressemblance.*purement fortuite/is,
  en: /fictional item.*resemblance.*purely coincidental/is,
  ja: /架空の商品.*実在の商品.*偶然の一致/s,
};
const photos = ['front', 'side', 'back'];
const viewports = [{ width: 390, height: 844 }, { width: 1440, height: 900 }];
const cardSelector = '[data-product-dialog]';
let browser;

before(async () => {
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    args: ['--enable-unsafe-swiftshader'],
  });
});
after(async () => { await browser?.close(); });

// A hotspot can remain logically open while krpano projects it behind the visitor.
// A DOM visibility assertion alone would also accept an element scrolled off-screen.
function projectedCard({ selector, visible, previousX }) {
  const viewer = document.querySelector('[data-viewer]');
  const card = viewer.querySelector(selector);
  const frame = viewer.getBoundingClientRect();
  const rect = card?.getBoundingClientRect();
  if (rect && card.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
    const left = Math.max(0, frame.left, rect.left);
    const right = Math.min(innerWidth, frame.right, rect.right);
    const top = Math.max(0, frame.top, rect.top);
    const bottom = Math.min(innerHeight, frame.bottom, rect.bottom);
    if (left < right && top < bottom) {
      for (const fraction of [0.25, 0.5, 0.75]) {
        const hit = document.elementFromPoint(left + fraction * (right - left), (top + bottom) / 2);
        if (card.contains(hit)) {
          const x = rect.left - frame.left;
          if (!visible || (previousX !== undefined && Math.abs(x - previousX) < 8)) return false;
          return { x };
        }
      }
    }
  }
  return visible ? false : { outside: true };
}

async function projection(page, visible, previousX) {
  const observation = await page.waitForFunction(projectedCard, { selector: cardSelector, visible, previousX });
  return observation.jsonValue();
}

async function checkGallery(dialog, lang) {
  assert.equal(await dialog.getByRole('radio').count(), photos.length);
  for (const [index, pose] of photos.entries()) {
    const caption = translations[lang].views[index];
    const control = dialog.getByRole('radio', { name: caption, exact: true });
    await dialog.locator('label').filter({ hasText: caption }).click();
    assert.ok(await control.isChecked());
    const photo = dialog.locator('figure:visible')
      .filter({ has: dialog.page().getByText(caption, { exact: true }) }).locator('img');
    await photo.waitFor();
    assert.equal(await photo.evaluate(async node => {
      await node.decode();
      return new URL(node.currentSrc).pathname;
    }), `/media/wcoat030-${pose}.webp`);
  }
}

// krpano exposes the current camera through the embedded viewer's public get API.
function readCamera(viewer) {
  return ['view.hlookat', 'view.vlookat', 'view.fov'].map(property => viewer.get(property));
}

function yawDistance(a, b) {
  const difference = (a - b) * Math.PI / 180;
  return Math.abs(Math.atan2(Math.sin(difference), Math.cos(difference)) * 180 / Math.PI);
}

function readHotspots(viewer) {
  return ['coat_pin', 'coat_card'].map(name => {
    const spot = viewer.get(`hotspot[${name}]`);
    return spot && { name: spot.name, h: spot.ath, v: spot.atv, visible: spot.visible };
  });
}

async function dragPanorama(page, touch, fromLogo = false) {
  const shift = touch ? 26 : 45;
  // Leave room for the contact patch: touch input can select a nearby control
  // even when the exact pixel under the finger is outside its visible edge.
  const start = await page.locator('[data-viewer]').evaluate((viewer, { shift, margin, fromLogo }) => {
    const rect = fromLogo
      ? document.getElementById('virtualshop-krpano').get('layer[store_brand]').sprite.getBoundingClientRect()
      : viewer.getBoundingClientRect();
    function isPanorama(x, y) {
      const hit = document.elementFromPoint(x, y);
      return hit && viewer.contains(hit) && !hit.closest('[data-product-dialog], button, a, input');
    }
    for (const row of [.16, .82, .42, .65]) {
      for (const column of [.18, .74, .42, .62]) {
        const x = rect.x + rect.width * column;
        const y = rect.y + rect.height * row;
        const clear = [-margin, 0, shift / 2, shift, shift + margin]
          .every(dx => [-margin, 0, margin].every(dy => isPanorama(x + dx, y + dy)));
        if (clear) return { x, y };
      }
    }
    return null;
  }, { shift, margin: touch ? 20 : 4, fromLogo });
  assert.ok(start, fromLogo ? 'the logo must allow a drag through to the panorama' : 'the open card must leave space to drag');
  if (!touch) {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + shift, start.y, { steps: 10 });
    await page.mouse.up();
    return;
  }
  const input = await page.context().newCDPSession(page);
  try {
    await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    for (let step = 1; step <= 8; step++) {
      await input.send('Input.dispatchTouchEvent', {
        type: 'touchMove', touchPoints: [{ x: start.x + shift * step / 8, y: start.y }],
      });
      await page.evaluate(() => new Promise(requestAnimationFrame));
    }
    await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await input.detach();
  }
}

async function setHeading(viewer, heading) {
  await viewer.evaluate((element, angle) => element.set('view.hlookat', angle), heading);
}

async function waitForCameraToRest(viewer) {
  await viewer.evaluate(element => new Promise((resolve, reject) => {
    let lastHeading = element.get('view.hlookat');
    let lastMovement = performance.now();
    const deadline = lastMovement + 5000;
    function sample(now) {
      const heading = element.get('view.hlookat');
      if (Math.abs(heading - lastHeading) > .002) lastMovement = now;
      lastHeading = heading;
      if (now - lastMovement >= 160) resolve();
      else if (now >= deadline) reject(new Error('Camera still moving after the drag'));
      else requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  }));
}

async function checkLogoOverCard(viewer, page) {
  const initial = await viewer.evaluate(readCamera);
  const logo = (await viewer.evaluateHandle(player => player.get('layer[store_brand]').sprite)).asElement();
  const ink = (await viewer.evaluateHandle(player => player.get('layer[store_brand_image]').sprite)).asElement();
  assert.ok(logo && ink, 'the native layer must render the logo image');
  try {
    // Pan the real scene until the open coat card passes under the fixed logo.
    // Record only pixels where the disabled logo lets hit testing reach that card.
    const samples = await viewer.evaluate(async player => {
      const sprite = player.get('layer[store_brand]').sprite;
      const frame = document.querySelector('[data-viewer]').getBoundingClientRect();
      const card = document.querySelector('[data-viewer] [data-product-dialog]');
      const kr = player.get('global');
      const project = (x, y) => kr.screentosphere(x - frame.left, y - frame.top);
      for (let attempt = 0; attempt < 14; attempt++) {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const box = sprite.getBoundingClientRect();
        const rect = card.getBoundingClientRect();
        const points = [];
        for (let y = 3; y < box.height - 3; y += 3) {
          for (let x = 3; x < box.width - 3; x += 3) {
            if (card.contains(document.elementFromPoint(box.left + x, box.top + y))) points.push([x, y]);
          }
        }
        if (points.length * 9 > box.width * box.height * .55) return points;
        const actual = project(rect.left + rect.width / 2, rect.top + rect.height / 2);
        const desired = project(box.left + box.width / 2, box.top + box.height / 2);
        player.set('view.hlookat', player.get('view.hlookat') + (actual.x - desired.x));
        player.set('view.vlookat', player.get('view.vlookat') + (actual.y - desired.y));
      }
      throw new Error('The coat card could not be brought behind the top-left logo');
    });

    const withImage = await logo.screenshot({ scale: 'css' });
    const oldOpacity = await ink.evaluate(sprite => {
      const saved = sprite.style.opacity;
      sprite.style.opacity = '0';
      return saved;
    });
    let withoutImage;
    try { withoutImage = await logo.screenshot({ scale: 'css' }); }
    finally { await ink.evaluate((sprite, value) => { sprite.style.opacity = value; }, oldOpacity); }
    const changed = await page.evaluate(async ({ before, after, samples }) => {
      async function decode(png) {
        const bytes = Uint8Array.from(atob(png), char => char.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bitmap, 0, 0);
        bitmap.close();
        return ctx.getImageData(0, 0, canvas.width, canvas.height);
      }
      const [a, b] = await Promise.all([decode(before), decode(after)]);
      return samples.filter(([x, y]) => {
        const i = (y * a.width + x) * 4;
        return Math.max(...[0, 1, 2].map(c => Math.abs(a.data[i + c] - b.data[i + c]))) > 24;
      }).length;
    }, { before: withImage.toString('base64'), after: withoutImage.toString('base64'), samples });
    assert.ok(changed >= 8, `the logo image must paint visible pixels above the coat card (found ${changed})`);
  } finally {
    await viewer.evaluate((player, [h, v]) => {
      player.set('view.hlookat', h);
      player.set('view.vlookat', v);
    }, initial);
    await ink.dispose();
    await logo.dispose();
  }
}

async function assertNoPageScroll(page, before) {
  const after = await page.evaluate(() => window.scrollY);
  assert.ok(Math.abs(after - before) < 2, `document scrolled from ${before} to ${after}`);
}

for (const lang of Object.keys(translations)) {
  const demoURL = new URL(`/${lang}/demo/`, preview).href;
  const productURL = new URL(`/${lang}/collection/wcoat030/`, preview).href;
  test(`${lang}: the krpano introduction defers scene assets and restores focus when dismissed`, async () => {
    const page = await browser.newPage();
    page.setDefaultTimeout(10_000);
    const requested = [];
    page.on('request', request => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith('/tour/')) requested.push(path);
    });
    try {
      await page.goto(demoURL);
      const trigger = page.locator('[data-open]');
      assert.equal(await page.getByRole('heading', { name: translations[lang].collection, exact: true }).count(), 0);
      assert.equal(await page.locator('#collection, .collection-card').count(), 0);
      const intro = page.locator('dialog[data-demo-intro]');
      const enter = intro.getByRole('button', { name: introCopy[lang].enter, exact: true });
      await trigger.waitFor();
      assert.deepEqual(requested, [], 'the player is not loaded before the first launch');
      assert.equal(await trigger.and(page.getByRole('button', { name: introCopy[lang].open, exact: true })).count(), 1);
      assert.ok((await trigger.innerText()).includes(introCopy[lang].open), 'the demo label is visible alongside the brand mark');
      const mark = trigger.locator('img');
      assert.equal(await mark.getAttribute('src'), '/media/virtualshop-mark-color.svg');
      assert.ok(await mark.evaluate(async image => {
        await image.decode();
        return image.naturalWidth > 0 && image.getBoundingClientRect().width > 0;
      }));
      async function checkIntro() {
        await enter.waitFor();
        const introMark = intro.locator('.demo-intro-mark');
        assert.equal(await introMark.getAttribute('src'), await mark.getAttribute('src'));
        assert.ok(await introMark.evaluate(async img => {
          await img.decode();
          const box = img.getBoundingClientRect();
          return box.width >= 100 && Math.abs(box.width / box.height - img.naturalWidth / img.naturalHeight) < .01;
        }), 'the introduction displays the same full-colour mark at its original proportions');
        assert.ok(await intro.evaluate(node => {
          const player = document.getElementById('virtualshop-krpano');
          const layer = player?.get('layer[store_intro]');
          return node.open && !node.matches(':modal') && node.getAttribute('aria-modal') === 'true'
            && layer?.htmlelement.contains(node) && node.contains(document.activeElement);
        }), 'the introduction owns focus inside the player');
        await page.keyboard.press('Shift+Tab');
        assert.ok(await intro.evaluate(node => node.contains(document.activeElement)));
        assert.equal(await intro.and(page.getByRole('dialog', { name: /\S/ })).count(), 1);
        const text = await intro.innerText();
        for (const statement of introCopy[lang].statements) assert.ok(text.includes(statement), statement);
        assert.equal(await page.locator('#virtualshop-krpano').count(), 1);
        assert.deepEqual(requested, ['/tour/viewer.js'], 'only the viewer is needed for the introduction');
      }

      await trigger.press('Enter');
      await checkIntro();
      await intro.locator('[data-dismiss-intro]').click();
      await intro.waitFor({ state: 'hidden' });
      assert.equal(await page.locator('#virtualshop-krpano').count(), 0);
      assert.ok(await trigger.evaluate(node => node === document.activeElement));

      await trigger.click();
      await checkIntro();
      await page.keyboard.press('Escape');
      await intro.waitFor({ state: 'hidden' });
      assert.equal(await page.locator('#virtualshop-krpano').count(), 0);
      assert.ok(await trigger.evaluate(node => node === document.activeElement));

      await trigger.press('Enter');
      await checkIntro();
      const initialPlayer = await page.locator('#virtualshop-krpano').elementHandle();
      await enter.press('Enter');
      await intro.waitFor({ state: 'hidden' });
      await page.locator('[data-tools]').waitFor({ timeout: 35_000 });
      assert.ok(requested.some(path => path.endsWith('/shop.xml')));
      assert.ok(await initialPlayer.evaluate(player => player === document.getElementById('virtualshop-krpano')
        && !player.get('layer[store_intro]')), 'entering keeps the player and removes only the introduction layer');
      assert.equal(await page.locator('#virtualshop-krpano').evaluate(player => player.get('hotspot[coat_card].visible')), false);
      assert.equal(page.url(), demoURL);
    } finally {
      await page.close();
    }
  });

  for (const viewport of viewports) {
    test(`${lang} at ${viewport.width}px: the native coat hotspot follows the panorama`, async () => {
      const touch = viewport.width === 390;
      const page = await browser.newPage({ viewport, hasTouch: touch });
      page.setDefaultTimeout(10_000);
      try {
        await page.goto(demoURL);
        assert.equal(await page.locator('html').getAttribute('lang'), lang);
        await page.locator('[data-open]').click();
        await page.locator('[data-viewer] dialog[data-demo-intro][open] [data-enter-demo]').click();
        await page.locator('[data-tools]').waitFor({ timeout: 35_000 });
        const viewer = await page.locator('#virtualshop-krpano').elementHandle();
        const [pin, card] = await viewer.evaluate(readHotspots);
        assert.equal(pin?.name, 'coat_pin');
        assert.equal(card?.name, 'coat_card');
        assert.equal(card.visible, false);
        // The centre mannequin was measured at ath -2.81°, atv -0.90° in the source panorama.
        assert.ok(Math.hypot(pin.h + 2.81, pin.v + 0.90) < 2, 'pin is on the centre coat');
        assert.ok(Math.hypot(card.h - pin.h, card.v - pin.v) < 25, 'card anchored near the coat');
        await page.locator('[data-viewer]').evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
        const pageScroll = await page.evaluate(() => window.scrollY);
        await projection(page, false);
        if (lang === 'fr') {
          const heading = (await viewer.evaluate(readCamera))[0];
          await dragPanorama(page, touch, true);
          await waitForCameraToRest(viewer);
          assert.ok(yawDistance((await viewer.evaluate(readCamera))[0], heading) > .2,
            'a gesture starting on the logo turns the panorama');
          await setHeading(viewer, heading);
        }
        await page.locator('[data-viewer] [data-pin]').click();
        const sheet = page.locator(`[data-viewer] ${cardSelector}`);
        await projection(page, true);
        assert.equal((await viewer.evaluate(readHotspots))[1].visible, true);
        assert.equal(await sheet.getAttribute('role'), 'dialog');
        assert.notEqual(await sheet.getAttribute('aria-modal'), 'true');
        assert.equal(await page.locator(':modal').count(), 0);
        assert.equal(page.url(), demoURL);
        assert.match(await sheet.innerText(), /WCOAT030/);
        assert.match(await sheet.innerText(), /Single Blade Wool Coat/);
        await sheet.getByText(translations[lang].reference, { exact: true }).waitFor();
        await sheet.getByRole('button', { name: translations[lang].close, exact: true }).waitFor();
        await checkGallery(sheet, lang);
        if (lang === 'fr') {
          await waitForCameraToRest(viewer);
          await checkLogoOverCard(viewer, page);
          await projection(page, true);
        }
        await assertNoPageScroll(page, pageScroll);

        await waitForCameraToRest(viewer);
        const original = await projection(page, true);
        const initial = await viewer.evaluate(readCamera);
        await dragPanorama(page, touch);
        await projection(page, true, original.x);
        await waitForCameraToRest(viewer);
        const moved = await viewer.evaluate(readCamera);
        assert.ok(yawDistance(moved[0], initial[0]) > .2, 'the drag turns the actual camera');
        await setHeading(viewer, moved[0] + 180);
        await projection(page, false);
        await setHeading(viewer, moved[0]);
        await projection(page, true);
        const close = sheet.locator('[data-product-close]');
        if (!touch) await close.hover();
        await waitForCameraToRest(viewer);
        const beforeClose = await viewer.evaluate(readCamera);
        assert.ok(yawDistance(beforeClose[0], moved[0]) < .2, 'returned to the view chosen by the visitor');
        const anchor = (await viewer.evaluate(readHotspots))[1];
        assert.deepEqual([anchor.h, anchor.v], [card.h, card.v]);
        await close.click();
        await projection(page, false);
        assert.equal((await viewer.evaluate(readHotspots))[1].visible, false);
        assert.ok(await page.locator('[data-tools]').isVisible());
        assert.ok(await viewer.evaluate(node => node === document.getElementById('virtualshop-krpano')));
        const current = await viewer.evaluate(readCamera);
        for (const [axis, angle] of beforeClose.entries()) {
          const distance = axis === 0 ? yawDistance(current[axis], angle) : Math.abs(current[axis] - angle);
          assert.ok(distance < .1, `camera axis ${axis} changed from ${angle} to ${current[axis]}`);
        }
        await assertNoPageScroll(page, pageScroll);
        assert.equal(page.url(), demoURL);

        assert.equal(await page.locator('[data-close]').count(), 0);
        await page.locator('[data-area]').press('Escape');
        await page.locator('[data-panel]').waitFor({ state: 'hidden' });
        assert.equal(await page.locator('[data-product-link]').count(), 0);
        await page.locator('[data-open]').click();
        const intro = page.locator('[data-viewer] dialog[data-demo-intro][open]');
        await intro.waitFor();
        assert.equal(await page.locator('#virtualshop-krpano').count(), 1);
        await intro.locator('[data-enter-demo]').click();
        await page.locator('[data-tools]').waitFor({ timeout: 35_000 });
        assert.equal(await page.locator('#virtualshop-krpano').evaluate(player => player.get('hotspot[coat_card].visible')), false);
        assert.equal(page.url(), demoURL);
      } finally {
        await page.close();
      }
    });
  }

  test(`${lang} without JavaScript: the standalone gallery discloses the fictional product on direct and linked visits`, async () => {
    const page = await browser.newPage({ javaScriptEnabled: false, viewport: viewports[0] });
    page.setDefaultTimeout(10_000);
    try {
      const productInfo = page.locator('main .product-info');
      await page.goto(productURL);
      assert.match(await productInfo.innerText(), productNotice[lang]);

      await page.goto(new URL('/' + lang + '/', preview).href);
      await page.locator('.home-piece .text-link').click();
      await page.waitForURL(productURL);
      assert.match(await productInfo.innerText(), productNotice[lang]);

      assert.match(await page.getByRole('heading', { level: 1 }).innerText(), /Single Blade Wool Coat/);
      assert.match(await page.locator('main').innerText(), /WCOAT030/);
      await checkGallery(page.locator('main'), lang);
      await page.locator('.back-link').click();
      await page.waitForURL(demoURL);
      assert.equal(await page.locator('#collection, .collection-card').count(), 0);
    } finally {
      await page.close();
    }
  });
}
