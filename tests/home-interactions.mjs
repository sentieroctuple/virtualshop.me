import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.SITE_URL || 'http://127.0.0.1:4321';
let browser;
before(async () => {
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    args: ['--enable-unsafe-swiftshader'],
  });
});
after(async () => browser?.close());

async function preview(lang, width, height, mobile = false, fallback = false) {
  const page = await browser.newPage({
    viewport: { width, height }, hasTouch: mobile, isMobile: mobile, reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(8000);
  if (fallback) await page.route('**/tour/viewer.js', route => route.abort());
  const response = await page.goto(`${base}/${lang}/`);
  assert.equal(response.status(), 200);
  if (!fallback) await page.waitForSelector('.stage.loaded');
  return page;
}

for (const lang of ['fr','en','ja']) {
  test(lang + ' — four views, anchored products, chapters and comparison', async () => {
    const p = await preview(lang,1440,900);
    try {
      assert.equal(await p.locator('html').getAttribute('lang'),lang);
      assert.equal(await p.locator('.calls a').getAttribute('href'),`/${lang}/demo/`);
      for (let i=0; i<4; i++) {
        await p.locator('.mini').nth(i).click();
        const dot = p.locator('.spot:visible');
        await dot.waitFor();
        const id = await dot.getAttribute('data-id');
        await dot.click();
        assert.equal(await p.locator('dialog[open] a').getAttribute('href'),`/${lang}/demo/#product=${id}`);
        await p.keyboard.press('Escape');
        await p.locator('dialog[open]').waitFor({state:'detached'});
      }
      await p.locator('[data-next]').click();
      assert.equal(await p.locator('.counter b').textContent(),'01');
      const marker = p.locator('.spot:visible');
      const startX = (await marker.boundingBox()).x;
      await p.mouse.move(800,440);
      await p.mouse.down();
      await p.mouse.move(730,440,{ steps:5 });
      await p.mouse.up();
      await p.waitForFunction(x => Math.abs(document.querySelector('.spot:not([hidden])').getBoundingClientRect().x-x)>25,startX);
      await p.locator('[data-play]').click();
      await p.locator('[data-pause]').click();
      assert.equal(await p.locator('.guided.paused').count(),1);
      await p.keyboard.press('Escape');
      assert.equal(await p.locator('.guided').count(),0);
      await p.locator('.expand').click();
      await p.locator('.stage.immersive').waitFor();
      await p.locator('.expand').click();
      await p.locator('.immersive').waitFor({state:'detached'});
      for(const key of ['visit','catalogue','bag']) {
        await p.locator('#step-'+key).click();
        const story=p.locator('#story-'+key);
        assert.equal(await story.isVisible(),true);
        const count=await story.locator('figure').count();
        for(let i=0;i<count;i++) {
          const img=story.locator('figure:visible img');
          await img.scrollIntoViewIfNeeded();
          await img.evaluate(image=>image.decode());
          if(count>1) await story.locator('[data-dir="1"]').click();
        }
      }
      const slider = p.locator('.compare input');
      await slider.focus();
      await p.keyboard.press('ArrowRight');
      assert.equal(await p.locator('.compare').evaluate(el=>el.style.getPropertyValue('--cut')),'42%');
      assert.equal(await p.evaluate(()=>document.body.scrollWidth),1440);
    } finally { await p.close(); }
  });
}

test('mobile — scene controls, flyouts and vertical swiping', async () => {
  const p=await preview('fr',390,844,true);
  try {
    for(const [w,h] of [[320,680],[375,812],[390,844],[430,932],[768,1024],[820,1180],[1024,1366]]) {
      await p.setViewportSize({width:w,height:h});
      assert.equal(await p.evaluate(()=>document.body.scrollWidth),w);
      await p.locator('.mini').first().click();
      const pin=await p.locator('.spot:visible').boundingBox();
      assert.ok(pin && pin.x>0 && pin.x+pin.width<w,'marker off screen at '+w);
    }
    await p.setViewportSize({width:390,height:844});
    await p.locator('.hamburger summary').tap();
    await p.locator('.hamburger a').first().waitFor();
    await p.keyboard.press('Escape');
    assert.equal(await p.locator('.hamburger[open]').count(),0);
    for(let i=0;i<4;i++) {
      await p.locator('.mini').nth(i).tap();
      await p.locator('.spot:visible').tap();
      await p.locator('dialog[open] button').tap();
    }
    const session=await p.context().newCDPSession(p);
    for(const [type,y] of [['touchStart',340],['touchMove',220],['touchMove',110],['touchEnd',0]]) {
      await session.send('Input.dispatchTouchEvent',{type,touchPoints:y?[{x:88,y}]:[]});
    }
    await p.waitForFunction(()=>scrollY>60);
  } finally {await p.close()}
});

test('unavailable viewer preserves links and content', async () => {
  const p=await preview('fr',1280,800,false,true);
  try {
    assert.equal(await p.locator('.stage.loaded').count(),0);
    assert.equal(await p.locator('.poster').isVisible(),true);
    assert.equal(await p.locator('[data-play]').isVisible(),false);
    assert.equal(await p.locator('.calls a').isVisible(),true);
    await p.locator('#step-catalogue').click();
    assert.ok(await p.locator('#story-catalogue').isVisible());
  } finally {await p.close()}
});

for (const lang of ['fr','en','ja']) {
  test(lang + ' — illustrated methods, campaigns and independent chapter controls', async () => {
    const page = await preview(lang,390,844,true);
    try {
      const methods = page.locator('details[data-method]');
      assert.equal(await methods.count(),5);
      for (const method of await methods.all()) {
        const summary = method.locator('summary');
        await summary.scrollIntoViewIfNeeded();
        if (await method.getAttribute('open') === null) await summary.tap();
        await method.locator('.explanation').waitFor();
        await page.waitForFunction(() => document.querySelector('[data-method][open]').getBoundingClientRect().top >= -1);
        for (const image of await method.locator('img').all()) await image.evaluate(el=>el.decode());
      }
      await page.locator('#step-catalogue').click();
      for (const width of [320,390,768,1024,1440]) {
        await page.setViewportSize({ width, height: 860 });
        for (const tab of await page.locator('#marketing .steps button').all()) {
          await tab.click();
          assert.equal(await tab.getAttribute('aria-pressed'),'true');
          const cards = page.locator('#marketing [data-benefit]:visible');
          assert.equal(await cards.count(),3);
          assert.ok(await page.locator('#story-catalogue').isVisible());
          assert.equal(await page.evaluate(()=>document.body.scrollWidth),width);
          if (width===390) {
            for (const image of await cards.locator('img').all()) {
              await image.scrollIntoViewIfNeeded();
              await image.evaluate(el=>el.decode());
            }
          }
        }
      }
      await page.goto(`${base}/${lang}/expertise/`);
      assert.equal(await page.locator('section[data-method]:visible').count(),5);
      await page.locator('.article-actions a[href$="/contact/"]').click();
      await page.locator('form[data-contact-form]').waitFor();
      assert.doesNotMatch(await page.locator('body').innerText(), /@virtualshop\.me/i);
    } finally { await page.close(); }
  });
}
