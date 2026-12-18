import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';

// Use the same Playwright module, browser and local preview as tests/tour-modal.mjs.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const preview = process.env.TOUR_PREVIEW_URL || 'http://127.0.0.1:8788';
const categoryScenes = {
  entrance: 'p01', handbags: 'p06', coats: 'p04', shoes: 'p13', 'ready-to-wear': 'p11',
};
const categoryLabels = {
  fr: ['Entrée principale', 'Sacs à main', 'Manteaux', 'Chaussures', 'Prêt-à-porter'],
  en: ['Main entrance', 'Handbags', 'Coats', 'Shoes', 'Ready-to-wear'],
  ja: ['正面入口', 'ハンドバッグ', 'コート', 'シューズ', 'プレタポルテ'],
};
const sceneLabels = new Map();
let browser;
let xmlGraph;
let farExits;
let xmlBearings;
let entranceAnchors;
let ids;

before(async () => {
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    args: ['--enable-unsafe-swiftshader'],
  });
  // Parse the workspace XML independently of the running preview. A stale or incomplete
  // build must not be able to supply both the expected graph and the observed one.
  const source = await readFile(new URL('../public/tour/shop.xml', import.meta.url), 'utf8');
  const parser = await browser.newPage();
  try {
    const rows = await parser.evaluate(text => {
      const xml = new DOMParser().parseFromString(text, 'application/xml');
      if (xml.querySelector('parsererror')) throw new Error('The tour XML could not be parsed');
      return Array.from(xml.querySelectorAll('krpano > scene'), scene => [
        scene.getAttribute('name'),
        Object.fromEntries(['fr', 'en', 'ja'].map(lang => [lang, scene.getAttribute('label_' + lang)])),
        Array.from(scene.querySelectorAll(':scope > hotspot[linkedscene]'), spot => ({
          target: spot.getAttribute('linkedscene'), name: spot.getAttribute('name'), reach: spot.getAttribute('reach'),
          ath: Number(spot.getAttribute('ath')),
          heading: spot.getAttribute('bearing') ?? spot.getAttribute('ath'),
        })),
      ]);
    }, source);
    xmlGraph = new Map();
    farExits = new Map();
    xmlBearings = new Map();
    for (const [sourceId, labels, exits] of rows) {
      assert.ok(sourceId && !xmlGraph.has(sourceId), `duplicate or unnamed scene: ${sourceId}`);
      for (const text of Object.values(labels)) assert.ok(text?.trim(), `missing scene label in ${sourceId}`);
      sceneLabels.set(sourceId, labels);
      const destinations = exits.map(exit => exit.target);
      assert.ok(destinations.length && !destinations.includes(sourceId), `invalid exits in ${sourceId}`);
      assert.equal(new Set(destinations).size, destinations.length, `duplicate XML exits in ${sourceId}`);
      for (const exit of exits) assert.equal(exit.name, 'walk_' + exit.target);
      xmlGraph.set(sourceId, destinations.sort());
      farExits.set(sourceId, new Set(exits.filter(exit => exit.reach === 'far').map(exit => exit.target)));
      xmlBearings.set(sourceId, new Map(exits.map(exit => [exit.target, exit.heading])));
      if (sourceId === 'p01') entranceAnchors = exits.filter(exit => exit.reach !== 'far');
    }
    ids = [...xmlGraph.keys()].sort();
  } finally {
    await parser.close();
  }
});
after(async () => { await browser?.close(); });

async function waitForScene(page, name) {
  try {
    await page.waitForFunction(expected => {
      const viewer = document.getElementById('virtualshop-krpano');
      const select = document.querySelector('[data-category-select]');
      if (viewer?.get('xml.scene') !== expected || !select || select.disabled ||
          document.querySelector('[data-status]').textContent !== '') return false;
      // onloadcomplete can precede the end of a walking transition. krpano keeps the
      // old hotspots, with isblending=true, until it has drawn the last blended frame.
      return !viewer.get('global').hotspot.getArray().some(spot => spot.isblending);
    }, name, { timeout: 35_000 });
  } catch (cause) {
    const actual = await page.evaluate(() => ({
      scene: document.getElementById('virtualshop-krpano')?.get('xml.scene'),
      selectedCategory: document.querySelector('[data-category-select]')?.value,
      status: document.querySelector('[data-status]')?.textContent,
    }));
    throw new Error(`Scene ${name} did not become ready: ${JSON.stringify(actual)}`, { cause });
  }
}

// Read the actual scene loaded by the player, including hotspots outside the current view.
function inspectScene(viewer) {
  const exits = [];
  const stage = document.querySelector('[data-viewer]');
  const camera = viewer.get('view.hlookat');
  for (let index = 0; index < viewer.get('hotspot.count'); index++) {
    const spot = viewer.get(`hotspot[${index}]`);
    if (!spot.linkedscene) continue;
    const template = document.createElement('template');
    template.innerHTML = spot.html;
    const button = template.content.querySelector('button[data-walk]');
    const point = viewer.get('global').spheretoscreen(spot.ath, spot.atv);
    exits.push({
      name: spot.name, target: spot.linkedscene, button: button?.dataset.walk,
      label: button?.getAttribute('aria-label'), visibleLabel: button?.querySelector('[data-walk-label]')?.textContent.trim(),
      hasSymbol: Boolean(button?.querySelector('[data-walk-arrow]')),
      visible: spot.visible, enabled: spot.enabled, far: spot.reach === 'far',
      yaw: ((spot.ath - camera) % 360 + 540) % 360 - 180,
      x: point.x / stage.clientWidth, y: point.y / stage.clientHeight,
    });
  }
  return {
    exits,
    category: document.querySelector('[data-category-select]').value,
    pin: Boolean(viewer.get('hotspot[coat_pin]')),
    card: Boolean(viewer.get('hotspot[coat_card]')),
  };
}

function entranceChoices(exits) {
  const immediate = exits.filter(exit => !exit.far && exit.visible);
  assert.deepEqual(immediate.map(exit => exit.target).sort(), ['p03', 'p08'], 'the two nearby entrance branches must remain visible');
  const forward = immediate.filter(exit => Math.abs(exit.yaw) < 90);
  const visible = forward.filter(exit => exit.x > 0 && exit.x < 1 && exit.y > 0 && exit.y < 1)
    .sort((a, b) => Math.abs(a.x - .5) - Math.abs(b.x - .5));
  const left = forward.filter(exit => exit.yaw < 0 && exit.x < .5);
  const right = forward.filter(exit => exit.yaw > 0 && exit.x > .5);
  assert.ok(left.length && right.length, 'the entrance must offer different destinations to the left and right');
  assert.notEqual(left[0].target, right[0].target);
  assert.ok(visible.length, 'at least one entrance arrow must appear in the opening view');
  return { left, right, visible };
}

async function checkEntranceSymbols(page, choices) {
  const stage = page.locator('[data-viewer]');
  await stage.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const bounds = await stage.boundingBox();
  const middle = bounds.x + bounds.width / 2;
  for (const side of ['left', 'right']) {
    const first = choices.visible.find(exit => choices[side].includes(exit));
    assert.ok(first, `a ${side} entrance marker must appear on screen`);
    const symbol = stage.locator(`button[data-walk="${first.target}"] [data-walk-arrow]`);
    await assertPainted(symbol, `${side} entrance arrow`);
    const box = await symbol.boundingBox();
    const center = box.x + box.width / 2;
    assert.ok(side === 'left' ? center < middle : center > middle, `misplaced ${side} entrance arrow`);
  }
}

function checkPassages(scene, id) {
  assert.deepEqual(scene.exits.map(exit => exit.target).sort(), xmlGraph.get(id), `live exits must match the XML in ${id}`);
  for (const exit of scene.exits) {
    assert.equal(exit.far, farExits.get(id).has(exit.target), `wrong reach for ${id} → ${exit.target}`);
    assert.ok(exit.visible && exit.enabled, `the passage ${id} → ${exit.target} must be shown and enabled on arrival`);
  }
}

async function faceArrow(page, viewer, destination) {
  // A floor marker can be behind a visitor. Face its real spherical anchor before testing its rendered controls.
  await page.locator('[data-viewer]').evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await viewer.evaluate((element, target) => {
    const spot = element.get(`hotspot[walk_${target}]`);
    element.set('view.hlookat', spot.ath);
    element.set('view.vlookat', spot.atv);
  }, destination);
  await page.waitForFunction(target => {
    const frame = document.querySelector('[data-viewer]');
    const button = frame.querySelector(`button[data-walk="${target}"]`);
    if (!button) return false;
    const stage = frame.getBoundingClientRect();
    const box = button.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    return Math.abs(x - stage.left - stage.width / 2) < box.width &&
      Math.abs(y - stage.top - stage.height / 2) < box.height && frame.contains(document.elementFromPoint(x, y));
  }, destination);
  return page.locator(`[data-viewer] button[data-walk="${destination}"]`);
}

async function assertPainted(locator, description) {
  const handle = await locator.elementHandle();
  assert.ok(handle, description);
  await locator.page().waitForFunction(node => {
    const box = node.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && node.checkVisibility({ visibilityProperty: true, opacityProperty: true }) &&
      Number(getComputedStyle(node).opacity) >= .8;
  }, handle);
  // A nonzero bounding box can still be clipped by the CSS3D hotspot. Observe the actual rendered intersection.
  const fraction = await locator.evaluate(node => new Promise(resolve => {
    const observer = new IntersectionObserver(([entry]) => {
      observer.disconnect();
      resolve(entry.intersectionRatio);
    });
    observer.observe(node);
  }));
  assert.ok(fraction >= .9, `${description}: only ${Math.round(fraction * 100)}% visible`);
}

async function checkLabelFitsAtEntrance(label) {
  const box = await label.evaluate(async node => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const stage = node.closest('[data-viewer]').getBoundingClientRect();
    const badge = node.getBoundingClientRect();
    const text = document.createRange();
    text.selectNodeContents(node);
    const letters = text.getBoundingClientRect();
    return {
      left: Math.min(badge.left, letters.left) - stage.left,
      right: stage.right - Math.max(badge.right, letters.right),
      top: Math.min(badge.top, letters.top) - stage.top,
      bottom: stage.bottom - Math.max(badge.bottom, letters.bottom),
    };
  });
  assert.ok(Object.values(box).every(margin => margin >= -1), `entrance label clipped: ${JSON.stringify(box)}`);
}

async function checkInitialFeedback(page, viewer, destination, expected, touch) {
  await page.locator('[data-viewer]').evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const button = touch ? page.locator(`[data-viewer] button[data-walk="${destination}"]`) : await faceArrow(page, viewer, destination);
  const label = button.locator('[data-walk-label]');
  const symbol = button.locator('[data-walk-arrow]');
  assert.equal((await label.textContent()).trim(), expected);
  await assertPainted(symbol, 'initial direction symbol');
  if (touch) {
    assert.ok(await page.evaluate(() => matchMedia('(hover: none)').matches));
    assert.ok(await button.evaluate(node => !node.matches(':hover, :focus-within')));
    await assertPainted(label, 'touch destination without hover or focus');
    await checkLabelFitsAtEntrance(label);
    return;
  }
  await page.mouse.move(0, 0);
  const labelNode = await label.elementHandle();
  const isHidden = node => !node.checkVisibility({ visibilityProperty: true, opacityProperty: true }) ||
    Number(getComputedStyle(node).opacity) < .05;
  await page.waitForFunction(isHidden, labelNode);
  const box = await symbol.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await assertPainted(label, 'hover destination');
  await page.mouse.move(0, 0);
  await page.waitForFunction(isHidden, labelNode);
  await button.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  assert.ok(await button.evaluate(node => node === document.activeElement));
  await assertPainted(label, 'keyboard focus destination');
}

async function walkTo(page, viewer, destination, keyboard = false) {
  const arrow = await faceArrow(page, viewer, destination);
  if (keyboard) {
    await arrow.press('Enter');
  } else {
    // krpano may route pointer input through the hotspot sprite surrounding its button.
    const box = await arrow.locator('[data-walk-arrow]').boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    if (page.viewportSize().width === 390) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
  }
  await waitForScene(page, destination);
}

test('both entrance arrows and their French labels fit the opening 80-degree view at 320px', async () => {
  const page = await browser.newPage({ viewport: { width: 320, height: 720 }, hasTouch: true });
  page.setDefaultTimeout(10_000);
  try {
    await page.goto(new URL('/fr/demo/', preview).href);
    await page.locator('[data-open]').tap();
    await page.locator('[data-viewer] dialog[data-demo-intro][open] [data-enter-demo]').tap();
    await waitForScene(page, 'p01');
    const viewer = await page.locator('#virtualshop-krpano').elementHandle();
    const view = await viewer.evaluate(player => ({
      type: player.get('view.fovtype'), fov: player.get('view.fov'),
      min: player.get('view.fovmin'), max: player.get('view.fovmax'),
    }));
    assert.equal(view.type, 'VFOV');
    assert.ok(Math.abs(view.fov - 80) < .15, `expected an opening vertical field of 80°, got ${view.fov}°`);
    assert.deepEqual([view.min, view.max], [24, 100]);
    const entrance = await viewer.evaluate(inspectScene);
    const choices = entranceChoices(entrance.exits);
    await checkEntranceSymbols(page, choices);
    const labels = [];
    for (const target of ['p03', 'p08']) {
      await checkInitialFeedback(page, viewer, target, sceneLabels.get(target).fr, true);
      labels.push(await page.locator(`[data-viewer] [data-walk="${target}"] [data-walk-label]`).boundingBox());
    }
    const [left, right] = labels;
    assert.ok(left.x + left.width <= right.x + 1 || right.x + right.width <= left.x + 1 ||
      left.y + left.height <= right.y + 1 || right.y + right.height <= left.y + 1,
      'both French labels must remain readable together at the entrance');
    for (const size of [{ width: 800, height: 420 }, { width: 320, height: 720 }]) {
      await page.setViewportSize(size);
      await page.waitForFunction(({ anchors, wide }) => {
        const viewer = document.getElementById('virtualshop-krpano');
        return anchors.every(({ name, ath, heading }) => {
          const spot = viewer.get('hotspot[' + name + ']');
          return Number(spot.bearing) === Number(heading) &&
            (wide ? spot.ath === ath : Math.abs(spot.ath) < Math.abs(ath));
        });
      }, { anchors: entranceAnchors, wide: size.width > size.height });
      await checkEntranceSymbols(page, entranceChoices((await viewer.evaluate(inspectScene)).exits));
    }
  } finally {
    await page.close();
  }
});

function checkConnected(graph) {
  const reached = new Set(['p01']);
  for (const current of reached) {
    for (const neighbour of graph.get(current)) reached.add(neighbour);
  }
  assert.deepEqual([...reached].sort(), ids, 'every scene must be reachable by floor arrows from the entrance');
}

// Every exit has a return, so the directed graph has an Euler circuit. Follow it
// in the player to exercise each directed floor marker once without teleporting.
function allPassagesWalk(graph) {
  const remaining = new Map([...graph].map(([scene, exits]) => [scene, [...exits]]));
  const stack = ['p01'];
  const reverseOrder = [];
  while (stack.length) {
    const exits = remaining.get(stack.at(-1));
    if (exits.length) stack.push(exits.pop());
    else reverseOrder.push(stack.pop());
  }
  return reverseOrder.reverse();
}

// The other screen sizes and languages use real arrows along a spanning tree.
function allScenesWalk(graph) {
  const seen = new Set(['p01']);
  const walk = ['p01'];
  function visit(from) {
    for (const to of graph.get(from)) {
      if (seen.has(to)) continue;
      seen.add(to);
      walk.push(to);
      visit(to);
      walk.push(from);
    }
  }
  visit('p01');
  return walk;
}

async function checkCategoryMenu(page, lang) {
  const select = page.locator('[data-category-select]');
  await select.waitFor();
  assert.ok(await select.evaluate(node => Boolean(node.labels?.length || node.getAttribute('aria-label') || node.getAttribute('aria-labelledby'))),
    'the category menu needs an accessible name');
  const options = await select.locator('option').evaluateAll(nodes => nodes.map(node => ({
    value: node.value, scene: node.dataset.scene, label: node.textContent.trim(),
  })));
  assert.equal(options.filter(option => option.value === '').length, 1, 'one placeholder for intermediate viewpoints');
  const destinations = options.filter(option => option.value !== '');
  assert.equal(destinations.length, Object.keys(categoryScenes).length);
  assert.deepEqual(Object.fromEntries(destinations.map(({ value, scene }) => [value, scene])), categoryScenes);
  const labels = new Map(destinations.map(option => [option.value, option.label]));
  assert.deepEqual(Object.keys(categoryScenes).map(value => labels.get(value)), categoryLabels[lang]);
  assert.ok(options.every(option => option.label && option.label !== option.scene));
  assert.equal(await page.locator('[data-tour] input[type="checkbox"]').count(), 0);
  return select;
}

test('the XML declares a connected graph with a return passage for every direction', () => {
  // Keep the complete original shop available while allowing new points and passages.
  for (let number = 1; number <= 13; number++) assert.ok(xmlGraph.has('p' + String(number).padStart(2, '0')));
  for (const [source, destinations] of xmlGraph) {
    for (const target of destinations) {
      assert.ok(xmlGraph.get(target)?.includes(source), `missing return passage ${target} → ${source}`);
    }
  }
  assert.ok([...farExits.values()].some(exits => exits.size), 'the XML should include distant destinations');
  checkConnected(xmlGraph);
});

function readSurveyRows(csv) {
  // Descriptions and surveyed waypoints can contain quoted commas, quotes or newlines.
  const text = csv.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const rows = [];
  let record = [];
  let value = '';
  let quoted = false;
  for (let i = 0; i <= text.length; i++) {
    const char = text[i];
    if (char === '"' && quoted && text[i + 1] === '"') {
      value += '"';
      i++;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (i === text.length || (!quoted && (char === ',' || char === '\n'))) {
      record.push(value.trim());
      value = '';
      if (char !== ',') {
        if (record.some(field => field !== '')) rows.push(record);
        record = [];
      }
    } else {
      value += char;
    }
  }
  assert.equal(quoted, false, 'unterminated quoted CSV field');
  const header = rows.shift();
  assert.ok(header, 'missing CSV header');
  assert.equal(new Set(header).size, header.length, 'duplicate CSV column');
  for (const key of ['origine', 'destination', 'decision', 'trajet_par', 'cap_depart_local_deg', 'cap_retour_local_deg']) {
    assert.ok(header.includes(key), `missing CSV column ${key}`);
  }
  return rows.map(cells => {
    assert.equal(cells.length, header.length, `incorrect column count for ${cells[0]} → ${cells[1]}`);
    return Object.fromEntries(header.map((key, index) => [key, cells[index]]));
  });
}

test('the independent spatial inventory accounts for every pair of viewpoints in both directions', async t => {
  const csv = await readFile(new URL('../sources/fashion-store-passages.csv', import.meta.url), 'utf8');
  const expected = new Set(ids.flatMap((source, index) => ids.slice(index + 1).map(target => source + '-' + target)));
  const seen = new Set();
  let bearingsChecked = 0;
  let indirectRoutes = 0;
  let largestError = 0;
  for (const row of readSurveyRows(csv)) {
    const { origine: source, destination: target, decision } = row;
    const pair = [source, target].sort().join('-');
    assert.ok(expected.has(pair), `invalid inventory pair ${pair}`);
    assert.ok(!seen.has(pair), `duplicate inventory pair ${pair}`);
    assert.ok(['proche', 'eloigne', 'via'].includes(decision), `unknown decision for ${pair}: ${decision}`);
    seen.add(pair);
    for (const [from, to, measured] of [[source, target, row.cap_depart_local_deg], [target, source, row.cap_retour_local_deg]]) {
      assert.equal(xmlGraph.get(from).includes(to), decision !== 'via', `direct XML passage ${from} → ${to} (${decision})`);
      assert.equal(farExits.get(from).has(to), decision === 'eloigne', `distant XML passage ${from} → ${to} (${decision})`);
      if (decision === 'via') continue;
      const authored = xmlBearings.get(from).get(to);
      assert.ok(measured && Number.isFinite(Number(measured)), `missing or invalid surveyed bearing for ${from} → ${to}`);
      assert.ok(authored?.trim() && Number.isFinite(Number(authored)), `missing or invalid XML bearing for ${from} → ${to}`);
      const difference = Number(authored) - Number(measured);
      const error = Math.abs(((difference % 360 + 540) % 360) - 180);
      assert.ok(error <= .55 + 1e-10, `${from} → ${to}: XML ${authored}°, survey ${measured}°, difference ${error.toFixed(3)}°`);
      largestError = Math.max(largestError, error);
      bearingsChecked++;
    }
    if (decision === 'via') {
      assert.ok(row.trajet_par, `missing intermediate viewpoints for ${source} → ${target}`);
      const itinerary = [source, ...row.trajet_par.split(/\s+/), target];
      assert.equal(new Set(itinerary).size, itinerary.length, `loop in itinerary ${itinerary.join(' → ')}`);
      for (let i = 1; i < itinerary.length; i++) {
        const from = itinerary[i - 1];
        const to = itinerary[i];
        assert.ok(xmlGraph.get(from)?.includes(to) && !farExits.get(from).has(to),
          `${source} → ${target}: proposed leg ${from} → ${to} must be an existing nearby passage`);
      }
      indirectRoutes++;
    }
  }
  assert.deepEqual(seen, expected, 'each unordered pair needs exactly one spatial decision');
  t.diagnostic(`${seen.size} pairs, ${bearingsChecked} measured bearings (maximum difference ${largestError.toFixed(2)}°), ${indirectRoutes} indirect itineraries`);
});

// Move an actual mouse to a point on the ground, using the player's current spherical projection.
async function mouseNearEntranceArrow(page, viewer, target, horizontal, vertical) {
  const point = await viewer.evaluate((element, offset) => {
    const spot = element.get(`hotspot[walk_${offset.target}]`);
    const stage = document.querySelector('[data-viewer]').getBoundingClientRect();
    const screen = element.get('global').spheretoscreen(spot.ath + offset.horizontal, spot.atv + offset.vertical);
    return {
      x: stage.x + screen.x, y: stage.y + screen.y,
      inside: screen.x > 0 && screen.x < stage.width && screen.y > 0 && screen.y < stage.height,
    };
  }, { target, horizontal, vertical });
  assert.ok(point.inside, 'the sampled ground must be in the field of view');
  await page.mouse.move(point.x, point.y);
  return point;
}

test('the native floor cursor tracks the real mouse, hides off the aisle, and distinguishes drag from click', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(10_000);
  try {
    await page.goto(new URL('/fr/demo/', preview).href);
    await page.locator('[data-open]').click();
    await page.locator('[data-viewer] dialog[data-demo-intro][open] [data-enter-demo]').click();
    await waitForScene(page, 'p01');
    await page.locator('[data-viewer]').evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const viewer = await page.locator('#virtualshop-krpano').elementHandle();
    const entrance = await viewer.evaluate(inspectScene);
    const target = entranceChoices(entrance.exits).visible[0].target;
    await faceArrow(page, viewer, target);
    const watched = { element: viewer, zone: 'aisle_' + target };
    const onAisle = ({ element, zone }) => {
      const cursor = element.get('hotspot[walk_cursor]');
      return cursor.visible && cursor.zone === zone;
    };
    await mouseNearEntranceArrow(page, viewer, target, 1, 6);
    await page.waitForFunction(onAisle, watched);
    const first = await viewer.evaluate(element => {
      const cursor = element.get('hotspot[walk_cursor]');
      return { x: cursor.tx, z: cursor.tz };
    });
    assert.ok(Number.isFinite(first.x) && Number.isFinite(first.z));
    await mouseNearEntranceArrow(page, viewer, target, 3, 7);
    await page.waitForFunction(({ element, first }) => {
      const cursor = element.get('hotspot[walk_cursor]');
      return cursor.visible && Math.abs(cursor.tx - first.x) > .1 && Math.abs(cursor.tz - first.z) > .1;
    }, { element: viewer, first });

    await mouseNearEntranceArrow(page, viewer, target, 17, -23);
    await page.waitForFunction(element => !element.get('hotspot[walk_cursor]').visible, viewer);

    const start = await mouseNearEntranceArrow(page, viewer, target, 1, 6);
    await page.waitForFunction(onAisle, watched);
    const readHeading = element => element.get('view.hlookat');
    const heading = await viewer.evaluate(readHeading);
    await page.mouse.down();
    await page.mouse.move(start.x + 34, start.y - 8, { steps: 9 });
    await page.mouse.up();
    await page.waitForFunction(({ element, heading }) => Math.abs(element.get('view.hlookat') - heading) > .5,
      { element: viewer, heading });
    await waitForScene(page, 'p01');

    // Allow drag inertia to settle so the second real click lands at the reprojected point.
    let last = await viewer.evaluate(readHeading);
    let atRest = false;
    for (let sample = 0; sample < 30; sample++) {
      await new Promise(resolve => setTimeout(resolve, 120));
      const next = await viewer.evaluate(readHeading);
      if (Math.abs(next - last) < .02) {
        atRest = true;
        break;
      }
      last = next;
    }
    assert.ok(atRest, 'the mouse drag should stop moving the camera after release');
    const destination = await mouseNearEntranceArrow(page, viewer, target, 1, 6);
    await page.waitForFunction(onAisle, watched);
    await page.mouse.click(destination.x, destination.y);
    await waitForScene(page, target);
  } finally {
    await page.close();
  }
});

for (const [lang, width] of [['fr', 1440], ['fr', 390], ['en', 1440], ['ja', 390]]) {
  test(`${lang} at ${width}px: select five categories, walk all scenes, and return to the coat`, async t => {
    const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 900 }, hasTouch: width === 390 });
    page.setDefaultTimeout(10_000);
    const allowed = new Set();
    const tiles = new Set();
    const premature = [];
    const httpErrors = [];
    const sceneMedia = /^\/tour\/scenes\/([^/]+)\/(preview\.jpg|tiles\/.*\.jpg)$/;
    const tourRequests = [];
    page.on('request', request => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith('/tour/')) tourRequests.push(path);
      const match = path.match(sceneMedia);
      if (match && !allowed.has(match[1])) premature.push(path);
    });
    page.on('response', response => {
      const { pathname, origin } = new URL(response.url());
      if (origin === new URL(preview).origin && response.status() >= 400) httpErrors.push(pathname);
      const match = pathname.match(sceneMedia);
      if (match?.[2].startsWith('tiles/') && response.ok()) tiles.add(match[1]);
    });

    try {
      const url = new URL(`/${lang}/demo/`, preview).href;
      await page.goto(url);
      await page.locator('[data-open]').waitFor();
      assert.deepEqual(tourRequests, [], 'opening the web page must not download the panorama');
      if (width === 390) await page.locator('[data-open]').tap();
      else await page.locator('[data-open]').click();
      const enter = page.locator('[data-viewer] dialog[data-demo-intro][open] [data-enter-demo]');
      await enter.waitFor();
      assert.deepEqual(tourRequests, ['/tour/viewer.js'], 'the introduction needs only the player');
      allowed.add('p01');
      if (width === 390) await enter.tap();
      else await enter.click();
      await waitForScene(page, 'p01');
      const viewer = await page.locator('#virtualshop-krpano').elementHandle();
      const brandSprite = await page.waitForFunction(() =>
        document.getElementById('virtualshop-krpano').get('layer[store_brand]')?.sprite);
      const select = await checkCategoryMenu(page, lang);
      const entrance = await viewer.evaluate(inspectScene);
      assert.equal(entrance.category, 'entrance');
      checkPassages(entrance, 'p01');
      const choices = entranceChoices(entrance.exits);
      await checkEntranceSymbols(page, choices);
      const neighbour = choices.visible[0].target;
      await checkInitialFeedback(page, viewer, neighbour, sceneLabels.get(neighbour)[lang], width === 390);
      allowed.add(neighbour);
      await walkTo(page, viewer, neighbour);
      checkPassages(await viewer.evaluate(inspectScene), neighbour);
      await walkTo(page, viewer, 'p01');
      if (lang === 'fr' && width === 1440) {
        await walkTo(page, viewer, neighbour, true);
      }

      // The five shortcuts are not the viewpoint list. Exercise each public menu
      // destination, then reach all intermediate viewpoints using the floor markers.
      for (const category of ['handbags', 'coats', 'shoes', 'ready-to-wear', 'entrance']) {
        const landing = categoryScenes[category];
        allowed.add(landing);
        await select.selectOption(category);
        await waitForScene(page, landing);
        assert.equal(await select.inputValue(), category);
        await page.waitForFunction(() => {
          const option = document.querySelector('[data-category-select]').selectedOptions[0];
          const viewer = document.getElementById('virtualshop-krpano');
          const yaw = viewer.get('view.hlookat') - Number(option.dataset.heading);
          const pitch = viewer.get('view.vlookat') - Number(option.dataset.pitch);
          return Math.abs((yaw % 360 + 540) % 360 - 180) < 1 && Math.abs(pitch) < 1;
        });
      }

      const graph = new Map();
      async function inspectArrival(id) {
        const scene = await viewer.evaluate(inspectScene);
        const brand = await viewer.evaluate((player, original) => {
          const layer = player.get('layer[store_brand]');
          const sprite = layer?.sprite;
          const attached = sprite === original && document.querySelector('[data-viewer]').contains(sprite);
          if (!attached) return false;
          const frame = document.querySelector('[data-viewer]').getBoundingClientRect();
          const logo = sprite.getBoundingClientRect();
          return layer.keep && layer.visible && !layer.enabled && ['topleft', 'lefttop'].includes(layer.align) &&
            sprite.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
            logo.width > 0 && logo.height > 0 && logo.left >= frame.left - 1 && logo.top >= frame.top - 1 &&
            logo.right <= frame.right + 1 && logo.bottom <= frame.bottom + 1 &&
            logo.left - frame.left < frame.width / 4 && logo.top - frame.top < frame.height / 4;
        }, brandSprite);
        assert.ok(brand, `the original non-interactive logo must stay at the top left in ${id}`);
        const category = Object.keys(categoryScenes).find(key => categoryScenes[key] === id) ?? '';
        assert.equal(scene.category, category, `category shortcut in ${id}`);
        checkPassages(scene, id);
        assert.equal(scene.pin, id === 'p01', `native coat marker in ${id}`);
        assert.equal(scene.card, id === 'p01', `native coat card in ${id}`);
        for (const exit of scene.exits) {
          const label = sceneLabels.get(exit.target)[lang];
          assert.equal(exit.name, 'walk_' + exit.target);
          assert.equal(exit.button, exit.target);
          assert.equal(exit.label, label);
          assert.equal(exit.visibleLabel, label);
          assert.ok(exit.hasSymbol, `no direction symbol from ${id} to ${exit.target}`);
        }
        graph.set(id, scene.exits.map(exit => exit.target));
      }
      const exhaustive = lang === 'fr' && width === 1440;
      const walk = exhaustive ? allPassagesWalk(xmlGraph) : allScenesWalk(xmlGraph);
      const declared = new Set([...xmlGraph].flatMap(([source, exits]) => exits.map(target => `${source} → ${target}`)));
      const travelled = new Set();
      await inspectArrival('p01');
      for (let i = 1; i < walk.length; i++) {
        const destination = walk[i];
        const departure = await viewer.evaluate(element => element.get('xml.scene'));
        assert.equal(departure, walk[i - 1]);
        allowed.add(destination);
        await walkTo(page, viewer, destination);
        const arrival = await viewer.evaluate(element => element.get('xml.scene'));
        assert.equal(arrival, destination);
        travelled.add(`${departure} → ${arrival}`);
        if (!graph.has(arrival)) await inspectArrival(arrival);
      }
      checkConnected(graph);
      if (exhaustive) {
        assert.equal(walk.length - 1, declared.size, 'the exhaustive circuit should click each directed passage once');
        assert.deepEqual(travelled, declared);
        t.diagnostic(`${travelled.size} directed passages verified by real pointer clicks across ${graph.size} scenes`);
      }
      assert.deepEqual([...tiles].sort(), ids, 'each visited scene served its own image tiles');
      assert.deepEqual(premature, [], 'panorama images must wait until their scene is requested');

      await select.selectOption('shoes');
      await waitForScene(page, categoryScenes.shoes);
      assert.equal(await page.locator('[data-product-link]').count(), 0);
      await select.selectOption('entrance');
      await waitForScene(page, 'p01');
      await page.locator('[data-viewer] [data-pin]').click();
      await page.locator('[data-viewer] [data-product-dialog]').waitFor();
      assert.equal(await page.locator('dialog[data-demo-intro][open]').count(), 0);
      assert.equal(await viewer.evaluate(element => element.get('hotspot[coat_card].visible')), true);
      assert.equal(page.url(), url);
      assert.deepEqual(httpErrors, [], 'no local resource should return an HTTP error');
    } finally {
      await page.close();
    }
  });
}
