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

    // Isolate the new block between the editorial copy and the contact band.
    const start = html.search(/class="[^"]*\bstore-features\b[^"]*"/);
    const end = html.indexOf('class="cta-band"', start);
    assert.ok(start >= 0 && end > start, 'expected .store-features before .cta-band');
    const features = html.slice(start, end);
    const links = [...features.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)].map(match => match[1]);
    const demo = `/${lang}/demo/`;
    assert.deepEqual(links, [demo, demo]);

    const sections = features.split(/\sdata-feature-chapter\b/).slice(1);
    assert.equal(sections.length, headings.length);
    for (const [index, section] of sections.entries()) {
      const heading = headings[index];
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
}
