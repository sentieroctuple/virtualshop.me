import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const preview = process.env.TOUR_PREVIEW_URL || 'http://127.0.0.1:8788';
const minFov = 24;
const maxFov = 100;
const defaultFov = 80;
let browser;
before(async () => {
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE, args: ['--enable-unsafe-swiftshader'] });
});
after(async () => { await browser?.close(); });

async function ready(page, scene) {
  await page.waitForFunction(name => {
    const kr = document.getElementById('virtualshop-krpano');
    return kr?.get('xml.scene') === name && !document.querySelector('[data-category-select]').disabled &&
      document.querySelector('[data-status]').textContent === '' && !kr.get('global').hotspot.getArray().some(s => s.isblending);
  }, scene, { timeout: 35_000 });
}

async function readCamera(page) {
  return page.locator('#virtualshop-krpano').evaluate(kr => ({
    h: kr.get('view.hlookat'), fov: kr.get('view.fov'), type: kr.get('view.fovtype'),
    min: kr.get('view.fovmin'), max: kr.get('view.fovmax'),
    scene: kr.get('xml.scene'), scroll: window.scrollY, browserScale: visualViewport.scale,
  }));
}

async function assertDefaultFov(page, scene) {
  await ready(page, scene);
  const view = await readCamera(page);
  assert.equal(view.type, 'VFOV');
  assert.deepEqual([view.min, view.max], [minFov, maxFov]);
  assert.ok(Math.abs(view.fov - defaultFov) < .15, scene + ' opened at ' + view.fov + ' vertical degrees');
}

// Choose an actual exposed strip on the panoramic surface, clear of nearby
// interactive controls across the whole path of both fingers.
async function freeStrip(page) {
  return page.locator('[data-viewer]').evaluate(stage => {
    const r = stage.getBoundingClientRect();
    const span = Math.min(66, r.width * .17);
    const margin = 22;
    const near = span / 2.2;
    const offsets = [-span, -near, 0, near, span];
    for (let dx = -span - margin; dx <= span + margin; dx += 6) offsets.push(dx);
    for (const row of [.24, .1, .88, .32, .45, .65, .78]) for (const col of [.46, .63, .32]) {
      const x = r.left + col * r.width, y = r.top + row * r.height;
      let clear = true;
      for (const dx of offsets) {
        for (const dy of [-margin, -12, 0, 12, margin]) {
          const hit = document.elementFromPoint(x + dx, y + dy);
          if (!stage.contains(hit) || hit?.closest('button, a, select, [role=dialog]')) { clear = false; break; }
        }
        if (!clear) break;
      }
      if (clear) return { x, y, span };
    }
    throw new Error('No clear horizontal strip available for a panorama gesture');
  });
}

async function pinch(page, cdp, point, spread) {
  const near = point.span / 2.2, far = point.span;
  const radiusAt = t => spread ? near + t * (far - near) : far - t * (far - near);
  const contacts = r => [
    { id: 1, x: point.x - r, y: point.y, radiusX: 5, radiusY: 5 },
    { id: 2, x: point.x + r, y: point.y, radiusX: 5, radiusY: 5 },
  ];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: contacts(radiusAt(0)) });
  for (let i = 1; i <= 10; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: contacts(radiusAt(i / 10)) });
    await page.evaluate(() => new Promise(requestAnimationFrame));
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function drag(page, cdp, point) {
  if (!cdp) {
    await page.mouse.move(point.x - 20, point.y);
    await page.mouse.down();
    await page.mouse.move(point.x + 20, point.y, { steps: 8 });
    await page.mouse.up();
    return;
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: point.x - 20, y: point.y }] });
  for (let i = 1; i <= 8; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 1, x: point.x - 20 + 5 * i, y: point.y }] });
    await page.evaluate(() => new Promise(requestAnimationFrame));
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function walk(page, to) {
  // Face the real native marker while preserving whatever field of view the gesture selected.
  await page.locator('#virtualshop-krpano').evaluate(async (kr, destination) => {
    const exit = kr.get('hotspot[walk_' + destination + ']');
    kr.get('global').actions.lookat(exit.ath, exit.atv, kr.get('view.fov'));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, to);
  const arrow = page.locator('[data-viewer] button[data-walk="' + to + '"]');
  // At a wide angle, neighbouring chevrons can cover part of this button.
  const position = await arrow.evaluate(button => {
    const box = button.getBoundingClientRect();
    for (const y of [.5, .25, .75]) for (const x of [.5, .75, .25]) {
      const point = { x: box.left + box.width * x, y: box.top + box.height * y };
      if (button.contains(document.elementFromPoint(point.x, point.y))) return point;
    }
    throw new Error('The destination chevron has no exposed hit point');
  });
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await page.touchscreen.tap(position.x, position.y);
  else await page.mouse.click(position.x, position.y);
  await assertDefaultFov(page, to);
}

async function settleView(page, property = 'view.fov') {
  await page.locator('#virtualshop-krpano').evaluate((kr, property) => new Promise((resolve, reject) => {
    let prior = kr.get(property), lastChange = performance.now();
    const deadline = lastChange + 4000;
    function sample(now) {
      const current = kr.get(property);
      if (Math.abs(current - prior) > .02) lastChange = now;
      prior = current;
      if (now - lastChange >= 120) resolve();
      else if (now >= deadline) reject(new Error(property + ' did not settle'));
      else requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  }), property);
}

for (const [format, width, height] of [['desktop', 1440, 900], ['phone', 390, 844], ['tablet', 820, 1180]]) {
  test(`${defaultFov}° scene entry and native ${format === 'desktop' ? 'wheel' : 'two-finger pinch'} on ${format}`, async () => {
    const touch = format !== 'desktop';
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch,
      deviceScaleFactor: touch ? 2 : 1, reducedMotion: 'reduce' });
    page.setDefaultTimeout(8_000);
    const cdp = touch ? await page.context().newCDPSession(page) : null;
    try {
      await page.goto(new URL('/fr/demo/', preview).href);
      await page.locator('[data-open]').click();
      await page.locator('[data-viewer] dialog[data-demo-intro][open] [data-enter-demo]').click();
      await page.locator('.shop-dock').waitFor({ timeout: 35_000 });
      await assertDefaultFov(page, 'p01');
      await page.locator('[data-viewer]').evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const baseline = await readCamera(page);
      const gesture = async zoomIn => {
        const point = await freeStrip(page);
        if (cdp) await pinch(page, cdp, point, zoomIn);
        else {
          await page.mouse.move(point.x, point.y);
          await page.mouse.wheel(0, zoomIn ? -160 : 160);
        }
      };
      const zoom = async zoomIn => {
        await gesture(zoomIn);
        await settleView(page);
        const now = await readCamera(page);
        assert.equal(now.scene, 'p01');
        assert.ok(now.fov >= minFov - .15 && now.fov <= maxFov + .15, 'gesture exceeded the allowed field of view');
        assert.ok(Math.abs(now.scroll - baseline.scroll) < 2, 'zooming the panorama must not scroll the document');
        assert.ok(Math.abs(now.browserScale - baseline.browserScale) < .01, 'the browser viewport must not pinch-zoom');
        return now;
      };
      const reachLimit = async zoomIn => {
        const limit = zoomIn ? minFov : maxFov;
        let view = await readCamera(page);
        for (let repeat = 0; Math.abs(view.fov - limit) > .15 && repeat < 40; repeat++) {
          const previous = view.fov;
          view = await zoom(zoomIn);
          assert.ok(zoomIn ? view.fov < previous : view.fov > previous, 'each gesture should move towards ' + limit + ' degrees');
        }
        assert.ok(Math.abs(view.fov - limit) <= .15, 'gestures must reach ' + limit + ' degrees');
        const clamped = await zoom(zoomIn);
        assert.ok(Math.abs(clamped.fov - limit) <= .15, 'another gesture must stay at ' + limit + ' degrees');
      };
      await reachLimit(false);
      await reachLimit(true);
      await reachLimit(false);
      const beforePan = await readCamera(page);
      assert.ok(beforePan.fov > defaultFov + 1, 'visitor manually widened the panorama before travelling');
      await drag(page, cdp, await freeStrip(page));
      await page.waitForFunction(h => {
        const delta = document.getElementById('virtualshop-krpano').get('view.hlookat') - h;
        return Math.abs(Math.sin(delta * Math.PI / 180)) > .025;
      }, beforePan.h);
      const afterPan = await readCamera(page);
      assert.ok(Math.abs(afterPan.scroll - baseline.scroll) < 2);
      assert.ok(Math.abs(afterPan.fov - beforePan.fov) < .15, 'rotation should preserve the manually selected zoom');
      await settleView(page, 'view.hlookat');
      await walk(page, 'p03');
      await walk(page, 'p02');

      await page.locator('[data-category-select]').selectOption('entrance');
      await assertDefaultFov(page, 'p01');
    } finally {
      if (cdp) await cdp.detach();
      await page.close();
    }
  });
}
