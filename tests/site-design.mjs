import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const preview = process.env.TOUR_PREVIEW_URL || 'http://127.0.0.1:8788';
let browser;
before(async () => { browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }); });
after(async () => { await browser?.close(); });

for (const width of [390, 1440]) {
  test(`the Figma typefaces, action icons and demo symbol render at ${width}px`, async () => {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    try {
      for (const [route, selector, family] of [
        ['/fr/', '.hero-heading em', 'Source Serif 4'],
        ['/fr/collection/wcoat030/', '.product-info h1', 'Noto Serif'],
      ]) {
        await page.goto(new URL(route, preview).href);
        const type = await page.locator(selector).evaluate(async (node, expected) => {
          await document.fonts.ready;
          const computed = getComputedStyle(node);
          const faces = [...document.fonts].filter(f => f.family.replaceAll('"', '') === expected);
          return { css: computed.fontFamily, style: computed.fontStyle, loaded: faces.some(f => f.status === 'loaded') };
        }, family);
        assert.ok(type.css.includes(family) && type.loaded, JSON.stringify(type));
        if (family === 'Source Serif 4') assert.equal(type.style, 'italic');
        const arrows = page.locator('.action-arrow:visible');
        assert.ok(await arrows.count() > 0);
        assert.ok(await arrows.first().evaluate(node => {
          const bounds = node.getBoundingClientRect();
          return bounds.width === 16 && bounds.height === 16 && getComputedStyle(node).maskImage.includes('/media/arrow-');
        }));
      }
      await page.goto(new URL('/fr/demo/', preview).href);
      const button = page.locator('[data-open]');
      const mark = button.locator('img');
      assert.equal(await mark.getAttribute('src'), '/media/virtualshop-mark-color.svg');
      const layout = await button.evaluate(async frame => {
        const image = frame.querySelector('img');
        await image.decode();
        const rect = image.getBoundingClientRect();
        const style = getComputedStyle(frame);
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        context.fillStyle = style.backgroundColor;
        context.fillRect(0, 0, 1, 1);
        return {
          width: rect.width, ratio: rect.width / rect.height, originalRatio: image.naturalWidth / image.naturalHeight,
          radius: parseFloat(style.borderTopLeftRadius), opacity: Number(style.opacity),
          backgroundAlpha: context.getImageData(0, 0, 1, 1).data[3] / 255,
        };
      });
      assert.ok(layout.originalRatio > 2 && layout.width >= 100 && Math.abs(layout.ratio - layout.originalRatio) < .01);
      assert.ok(layout.radius > 0 && layout.backgroundAlpha >= .8 && layout.backgroundAlpha < 1 && layout.opacity === 1,
        'only the background of the rounded launch button should be slightly transparent');
    } finally { await page.close(); }
  });
}
