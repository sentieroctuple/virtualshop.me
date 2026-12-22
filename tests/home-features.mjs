import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { test } from 'node:test';

// Run against the generated pages after npm run build.
const dist = new URL('../dist/', import.meta.url);
const chapters = {
  fr: ['Visite immersive', 'Découverte des produits', 'Favoris et panier'],
  en: ['Immersive tour', 'Product discovery', 'Wishlist and bag'],
  ja: ['360°の店内ツアー', '商品を探す', 'お気に入りとカート'],
};

async function checkAsset(src) {
  assert.match(src, /^\/(?!\/)/, 'illustrations must be served by this site');
  const file = new URL('.' + src, dist);
  assert.ok(file.href.startsWith(dist.href), src);
  const info = await stat(file);
  assert.ok(info.isFile() && info.size > 0, src);
}

for (const [lang, headings] of Object.entries(chapters)) {
  test(`/${lang}/ presents the store features instead of the demo collection`, async () => {
    const html = await readFile(new URL(`${lang}/index.html`, dist), 'utf8');
    assert.doesNotMatch(html, /class="[^"]*\bhome-piece\b|The demo collection|La collection démo|デモコレクション/i);
    assert.doesNotMatch(html, /href="[^"]*\/collection\/wcoat030\b/i);

    // Every chapter takes visitors directly from the feature to the working demo.
    const start = html.search(/class="[^"]*\bstore-features\b[^"]*"/);
    const end = html.indexOf('id="expertise"', start);
    assert.ok(start >= 0 && end > start, 'expected .store-features before expertise');
    const features = html.slice(start, end);
    const links = [...features.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)].map(match => match[1]);
    const demo = `/${lang}/demo/`;
    assert.deepEqual(links, [demo, demo, demo]);

    const sections = features.split(/\sdata-feature-chapter\b/).slice(1);
    assert.equal(sections.length, headings.length);
    for (const [index, section] of sections.entries()) {
      const heading = headings[index];
      assert.ok(section.includes(`href="${demo}"`));
      assert.ok(section.toLowerCase().includes(heading.toLowerCase()), heading);
      const images = section.match(/<img\b[^>]*>/g) || [];
      // Tour, map, mobile menu; catalogue, preview, gallery; shopping bag.
      assert.ok(images.length >= [3, 3, 1][index], `missing illustration in ${heading}`);
      for (const image of images) {
        assert.match(image, /\swidth="[1-9]\d*"/);
        assert.match(image, /\sheight="[1-9]\d*"/);
        assert.match(image, /\salt="/);
        await checkAsset(image.match(/\ssrc="([^"]+)"/)?.[1]);
      }
    }
    for (const [, srcset] of features.matchAll(/\ssrcset="([^"]+)"/g)) {
      for (const entry of srcset.split(',')) await checkAsset(entry.trim().split(/\s+/)[0]);
    }
  });

  test(`/${lang}/ features five illustrated methods and nine examples from the marketing deck`, async () => {
    const home = await readFile(new URL(`${lang}/index.html`, dist), 'utf8');
    const expertise = await readFile(new URL(`${lang}/expertise/index.html`, dist), 'utf8');
    const methods = ['capture', 'design', 'splatting', 'catalogue', 'sales'];
    const benefits = ['media','fitting','offer','appointment','live','social','local','pickup','team'];
    for (const page of [home, expertise]) {
      assert.deepEqual([...page.matchAll(/data-method="(\w+)"/g)].map(m => m[1]), methods);
      for (const name of ['Gaussian Splatting', 'Shopify', 'WooCommerce', 'Adobe Commerce']) {
        assert.ok(page.includes(name), name);
      }
      for (const m of page.split('data-method=').slice(1)) {
        const fragment = m.split(/<\/(details|section)>/)[0];
        assert.match(fragment, /<img\b/);
        assert.match(fragment, /(?:alt|aria-label)="[^"]+"/);
        for (const [, src] of fragment.matchAll(/<img\b[^>]* src="([^"]+)"/g)) await checkAsset(src);
      }
    }
    assert.deepEqual([...home.matchAll(/data-benefit="(\w+)"/g)].map(m => m[1]), benefits);
    for (const item of home.split('data-benefit=').slice(1)) {
      const article = item.split('</article>')[0];
      assert.match(article, /<figure\b[^>]*campaign-visual/);
      assert.match(article, /<img\b/);
      for (const [, src] of article.matchAll(/<img\b[^>]* src="([^"]+)"/g)) await checkAsset(src);
    }
    assert.ok(home.includes('href="#marketing"'));
    assert.ok(home.includes(`href="/${lang}/contact/"`));
    assert.ok(home.includes(`rel="canonical" href="https://virtualshop.me/${lang}/"`));
    assert.doesNotMatch(home, /noindex|\/concept\//);
  });

  test(`/${lang}/ keeps contact form delivery private`, async () => {
    for (const path of ['','contact/','company/','expertise/','collection/wcoat030/','demo/']) {
      const html = await readFile(new URL(`${lang}/${path}index.html`, dist), 'utf8');
      assert.doesNotMatch(html, /mailto:|@[a-z0-9.-]*virtualshop\.me/i);
      if (path === 'contact/') {
        assert.match(html, /<form\b[^>]*data-contact-form/);
        assert.ok(html.includes(`action="/api/contact?lang=${lang}"`));
      }
    }
  });
}
