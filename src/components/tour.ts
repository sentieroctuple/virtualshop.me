import { fetchProductManifest, productCardHtml, type ProductManifest, type TourProduct } from './tour-products';

interface HitTarget {
  visible: boolean;
  enabled: boolean;
}
interface SceneHotspot extends HitTarget {
  name: string;
  zone?: string;
  linkedscene?: string;
  reach?: string;
  walkarea?: number;
  isblending?: boolean;
  sprite?: HTMLElement;
  bearing?: number;
  onclick?: () => void;
  onover?: () => void;
  onout?: () => void;
  html: string;
  ath: number;
  atv: number;
  width: number;
  height: number;
  scale: number;
  distorted: boolean;
  zoom: boolean;
  edge: string;
  ox: number;
  oy: number;
  capture: boolean;
  zorder: number;
  loadstyle(name: string): void;
  points: number[];
}
interface ProductMarker { spot: SceneHotspot; coat: boolean; refid: string; product?: TourProduct }
interface GuideStop { scene: string; refid?: string }
const guidedRoute: readonly GuideStop[] = [
  { scene: 'p01' }, { scene: 'p03' }, { scene: 'p05' },
  { scene: 'p06', refid: 'HBAG007' }, { scene: 'p04', refid: 'WCOAT030' },
  { scene: 'p11', refid: 'DRESS037' }, { scene: 'p12' },
  { scene: 'p13', refid: 'SHOES033' }, { scene: 'p08' }, { scene: 'p01' },
];
interface GuidedVisit {
  timer?: number;
  cardFade?: Animation;
}
interface StoreScene {
  name: string;
  label_fr: string;
  label_en: string;
  label_ja: string;
}
interface WalkDirection {
  name: string;
  distant: boolean;
  h: number;
  v: number;
  tipH: number;
  tipV: number;
  resize?: () => void;
}
interface Viewer {
  view: { hlookat: number; vlookat: number; fov: number; fovmin: number; fovmax: number };
  events: { addListener(name: string, listener: () => void): void };
  scene: { getArray(): StoreScene[] };
  hotspot: { getArray(): SceneHotspot[] };
  addhotspot(name: string, renderer?: 'css3d'): SceneHotspot;
  addlayer(name: string): { htmlelement: HTMLElement; setvars(settings: Record<string, unknown>): void };
  removelayer(name: string): void;
  spheretoscreen(h: number, v: number): { x: number; y: number };
  actions: {
    getlooktodistance(result: null, h: number, v: number): number;
    lookat(h: number, v: number, fov: number): void;
    lookto(h: number, v: number, fov: number, motion: string, shortest: boolean, nonblocking: boolean, done: () => void): void;
    stoplookto(): void;
    loadpano(path: string): void;
    loadscene(name: string, vars: null, flags: string, blend: string): void;
  };
  call(action: string): void;
  get(path: `hotspot[${string}]`): SceneHotspot | null;
  get(path: 'layer[store_brand]'): { sprite?: HTMLElement } | null;
  get(path: 'xml.scene'): string;
}
interface EmbedOptions {
  target: HTMLElement;
  id: string;
  xml: null;
  passQueryParameters: false;
  mwheel: boolean;
  capturetouch: boolean;
  focus: boolean;
  onready(viewer: Viewer): void;
}
declare global {
  interface Window {
    embedpano?: (options: EmbedOptions) => void;
    removepano?: (target: HTMLElement) => void;
  }
}

let loadingViewer: Promise<void> | undefined;
function loadViewer() {
  if (window.embedpano) return Promise.resolve();
  if (!loadingViewer) loadingViewer = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/tour/viewer.js';
    const abort = () => {
      window.clearTimeout(deadline);
      script.remove();
      loadingViewer = undefined;
      reject(new Error('Viewer could not load'));
    };
    const deadline = window.setTimeout(abort, 20000);
    script.onload = () => { window.clearTimeout(deadline); resolve(); };
    script.onerror = abort;
    document.head.append(script);
  });
  return loadingViewer;
}

export function installTour(root: HTMLElement) {
  const open = root.querySelector<HTMLButtonElement>('[data-open]')!;
  const intro = root.querySelector<HTMLDialogElement>('[data-demo-intro]')!;
  const introCopy = intro.querySelector<HTMLElement>('.demo-intro-copy')!;
  const enter = intro.querySelector<HTMLButtonElement>('[data-enter-demo]')!;
  const dismiss = intro.querySelector<HTMLButtonElement>('[data-dismiss-intro]')!;
  const panel = root.querySelector<HTMLElement>('[data-panel]')!;
  const area = root.querySelector<HTMLElement>('[data-area]')!;
  const target = root.querySelector<HTMLElement>('[data-viewer]')!;
  const pinTemplate = root.querySelector<HTMLTemplateElement>('[data-pin-template]')!;
  const cardTemplate = root.querySelector<HTMLTemplateElement>('[data-card-template]')!;
  const catalogTemplate = root.querySelector<HTMLTemplateElement>('[data-catalog-card-template]')!;
  const photoTemplate = root.querySelector<HTMLTemplateElement>('[data-photo-template]')!;
  const walkTemplate = root.querySelector<HTMLTemplateElement>('[data-walk-template]')!;
  const location = root.querySelector<HTMLElement>('[data-location]')!;
  const categorySelect = root.querySelector<HTMLSelectElement>('[data-category-select]')!;
  const productControl = root.querySelector<HTMLElement>('[data-product-control]')!;
  const productSelect = root.querySelector<HTMLSelectElement>('[data-product-select]')!;
  const tools = root.querySelector<HTMLElement>('[data-tools]')!;
  const guideButton = root.querySelector<HTMLButtonElement>('[data-guide-toggle]')!;
  const guideLabel = guideButton.querySelector<HTMLElement>('[data-guide-label]')!;
  const status = root.querySelector<HTMLElement>('[data-status]')!;
  const help = root.querySelector<HTMLElement>('[data-help]')!;
  let viewer: Viewer | undefined;
  let enterStore: (() => void) | undefined;
  const introInert: HTMLElement[] = [];
  let session = 0;
  let timer: number | undefined;
  let productTrigger: HTMLElement | undefined;
  let manifest: ProductManifest | undefined;
  let manifestRequest: AbortController | undefined;
  let populatedScene = '';
  const productMarkers = new Map<string, ProductMarker>();
  const selectedItems = new Set<string>();
  let activeCard: SceneHotspot | undefined;
  let activeMarker: ProductMarker | undefined;
  let photoTrigger: HTMLButtonElement | undefined;
  const initialFov = 80;
  let referenceFov = initialFov;
  let readyScene = '';
  let loadingScene = '';
  let cameFrom = '';
  let requestedCategory: HTMLOptionElement | undefined;
  let entryView = { h: 0, v: 0, fov: initialFov };
  let motionGeneration = 0;
  let moving = false;
  let guide: GuidedVisit | undefined;
  let walkDirections: WalkDirection[] = [];
  let hoverZone = '';
  const coatScene = 'p01';
  const lang = document.documentElement.lang;
  const persistentLabels = window.matchMedia('(hover: none), (pointer: coarse)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const labelKey = lang === 'ja' ? 'label_ja' : lang === 'fr' ? 'label_fr' : 'label_en';

  function cancelCameraMove() {
    motionGeneration++;
    if (moving) {
      moving = false;
      viewer?.actions.stoplookto();
    }
  }

  function frameView(instance: Viewer, h: number, v: number, fov: number, done?: () => void) {
    cancelCameraMove();
    if (reducedMotion.matches) {
      instance.actions.lookat(h, v, fov);
      done?.();
      return;
    }
    const generation = motionGeneration;
    const distance = instance.actions.getlooktodistance(null, h, v);
    const turn = Math.min(1, distance / 150);
    const duration = guide ? .65 + .95 * turn : .45 + .2 * turn;
    moving = true;
    instance.actions.lookto(h, v, fov, `tween(easeInOutSine,${duration})`, true, true, () => {
      if (viewer !== instance || generation !== motionGeneration) return;
      moving = false;
      done?.();
    });
  }

  function categoryView(option: HTMLOptionElement) {
    const { heading, pitch } = option.dataset;
    return { h: heading ? Number(heading) : entryView.h, v: pitch ? Number(pitch) : entryView.v };
  }

  function goToScene(name: string, walking = false) {
    if (!viewer || loadingScene || name === readyScene || !viewer.scene.getArray().some(scene => scene.name === name)) return;
    const exit = walking ? viewer.get(`hotspot[walk_${name}]`) : null;
    if (walking && !exit?.visible) return;
    cancelCameraMove();
    cameFrom = walking ? readyScene : '';
    loadingScene = name;
    closePhoto();
    if (activeCard) activeCard.visible = false;
    activeCard = undefined;
    activeMarker = undefined;
    for (const { spot } of productMarkers.values()) spot.enabled = spot.visible = false;
    productMarkers.clear();
    populatedScene = '';
    productControl.hidden = true;
    productSelect.value = '';
    productTrigger = undefined;
    categorySelect.disabled = true;
    guideButton.setAttribute('aria-disabled', String(!guide));
    status.textContent = root.dataset.loading || '';
    if (walking && !guide) area.focus({ preventScroll: true });
    let blend = reducedMotion.matches ? 'NOBLEND' : 'BLEND(0.45)';
    if (exit && !reducedMotion.matches) {
      const point = viewer.spheretoscreen(exit.ath, exit.atv);
      const normalized = (pixel: number, size: number) =>
        Number.isFinite(pixel) && size ? Math.max(0, Math.min(1, pixel / size)) : .5;
      blend = `ZOOMBLEND(0.6,1.55,${normalized(point.x, area.clientWidth)},${normalized(point.y, area.clientHeight)},easeInOutSine)`;
    }
    timer = window.setTimeout(failLoad, 25000);
    try {
      clearFloorCursor();
      viewer.actions.loadscene(name, null, 'MERGE', blend);
    } catch { failLoad(); }
  }
  categorySelect.addEventListener('change', () => {
    stopGuide();
    const option = categorySelect.selectedOptions[0];
    const scene = option?.dataset.scene;
    if (!viewer || !option || !scene || loadingScene) return;
    if (scene !== readyScene) {
      requestedCategory = option;
      goToScene(scene);
      return;
    }
    if (activeCard) hideProduct(false);
    const { h, v } = categoryView(option);
    frameView(viewer, h, v, entryView.fov);
  });

  function clearFloorCursor() {
    hoverZone = '';
    const following = target.querySelector('[data-following]');
    following?.removeAttribute('data-following');
    following?.removeAttribute('data-hover');
    const cursor = viewer?.get('hotspot[walk_cursor]');
    if (cursor) {
      cursor.zone = '';
      cursor.visible = false;
    }
  }

  // Project a short segment of the aisle onto the screen. Its apparent direction
  // changes when visitors look around, including at exits offset around furniture.
  function orientArrow(instance: Viewer, direction: WalkDirection, button: HTMLElement) {
    const from = instance.spheretoscreen(direction.h, direction.v);
    const to = instance.spheretoscreen(direction.tipH, direction.tipV);
    if (Number.isFinite(from.x)) {
      button.style.setProperty('--walk-left', Math.round(8 - from.x) + 'px');
      button.style.setProperty('--walk-right', Math.round(area.clientWidth - 8 - from.x) + 'px');
      button.toggleAttribute('data-outside', from.x < 0 || from.x > area.clientWidth || from.y < 0 || from.y > area.clientHeight);
    }
    const angle = Math.atan2(to.x - from.x, from.y - to.y) * 180 / Math.PI;
    if (Number.isFinite(angle)) button.style.setProperty('--walk-angle', angle.toFixed(1) + 'deg');
    return from;
  }

  function orientWalkArrows() {
    if (!viewer || loadingScene) return;
    const labels: { button: HTMLElement; label: HTMLElement; x: number; y: number; distant: boolean }[] = [];
    const width = area.clientWidth, height = area.clientHeight;
    for (const direction of walkDirections) {
      const button = target.querySelector<HTMLElement>(`[data-walk="${direction.name}"]`);
      if (!button) continue;
      const { x, y } = orientArrow(viewer, direction, button);
      const label = button.querySelector<HTMLElement>('[data-walk-label]')!;
      if (!persistentLabels.matches) {
        label.style.removeProperty('--walk-label-offset');
        label.removeAttribute('data-leader');
      } else if (x >= 0 && x <= width && y >= 0 && y <= height) {
        labels.push({ button, label, x, y, distant: direction.distant });
      }
    }
    if (!labels.length) return;

    // Reserve space around each chevron and the viewer controls. Nearby aisles
    // get first choice of the available label positions as the camera turns.
    const frame = area.getBoundingClientRect();
    const brand = viewer.get('layer[store_brand]')?.sprite;
    const controls = [tools, ...area.querySelectorAll<HTMLElement>('.shop-map, .shop-dock, [data-fullscreen], [data-store-menu]')];
    if (brand) controls.push(brand);
    if (!guideButton.hidden) controls.push(guideButton);
    const occupied = controls.map(control => {
      const box = control.getBoundingClientRect();
      return { left: box.left - frame.left, right: box.right - frame.left, top: box.top - frame.top, bottom: box.bottom - frame.top };
    });
    const chevrons = labels.map(({ x, y }) => ({ left: x - 20, right: x + 20, top: y - 11, bottom: y + 11 }));
    const placements = labels.sort((a, b) => Number(a.distant) - Number(b.distant)).map(({ button, label, x, y }) => {
      const w = label.offsetWidth, h = label.offsetHeight;
      const left = Math.max(8, Math.min(width - 8 - w, x - w / 2));
      const halfButton = button.offsetHeight / 2;
      const above = y - halfButton - h, below = y + halfButton;
      const distance = (row: number) => Math.min(Math.abs(row - above), Math.abs(row - below));
      const edges = [...occupied, ...chevrons].flatMap(b => [b.top - h - 5, b.bottom + 5])
        .sort((a, b) => distance(a) - distance(b));
      const candidates = [above, below, ...edges].map(row => Math.max(4, Math.min(height - h - 4, row)));
      const clears = (row: number, boxes: typeof occupied) => boxes.every(b =>
        left + w + 3 <= b.left || left >= b.right + 3 || row + h + 3 <= b.top || row >= b.bottom + 3);
      const clearLabels = candidates.filter(row => clears(row, occupied));
      const top = clearLabels.find(row => clears(row, chevrons)) ?? clearLabels[0] ?? candidates[0];
      occupied.push({ left, right: left + w, top, bottom: top + h });
      const isBelow = top > y;
      const gap = isBelow ? top - below : above - top;
      return { label, offset: top - above, lineX: x - left, lineHeight: gap, isBelow };
    });
    for (const { label, offset, lineX, lineHeight, isBelow } of placements) {
      label.style.setProperty('--walk-label-offset', Math.round(offset) + 'px');
      if (lineHeight > 3) {
        label.dataset.leader = isBelow ? 'up' : 'down';
        label.style.setProperty('--walk-leader-x', Math.round(lineX) + 'px');
        label.style.setProperty('--walk-leader-height', Math.round(lineHeight) + 'px');
      } else label.removeAttribute('data-leader');
    }
  }

  function bindWalk(instance: Viewer, spot: SceneHotspot, destination: StoreScene) {
    spot.zorder = 3;
    const name = destination.name;
    const label = destination[labelKey];
    const button = (walkTemplate.content.firstElementChild as HTMLButtonElement).cloneNode(true) as HTMLButtonElement;
    button.dataset.walk = name;
    button.setAttribute('aria-label', label);
    button.querySelector('[data-walk-label]')!.textContent = label;
    const walk = () => { stopGuide(); goToScene(name, true); };
    const marker = () => target.querySelector(`[data-walk="${name}"]`);
    const highlight = (on: boolean) => marker()?.toggleAttribute('data-hover', on);
    spot.onclick = walk;
    spot.onover = () => highlight(true);
    spot.onout = () => highlight(false);
    const surveyedH = Number(spot.ath);
    const v = Number(spot.atv);
    const heading = Number(spot.bearing ?? surveyedH);
    const rad = Math.PI / 180;
    const radius = 1 / Math.tan(v * rad);
    const direction: WalkDirection = { name, distant: spot.reach === 'far', h: surveyedH, v, tipH: 0, tipV: 0 };
    const zoneName = 'aisle_' + name;
    const zone = window.matchMedia('(any-hover: hover)').matches ? instance.addhotspot(zoneName) : null;
    zone?.loadstyle('walk_zone');
    const extent = Number(spot.walkarea ?? 1);
    function position(h: number) {
      direction.h = spot.ath = h;
      const x = radius * Math.sin(h * rad) + .35 * Math.sin(heading * rad);
      const z = radius * Math.cos(h * rad) + .35 * Math.cos(heading * rad);
      direction.tipH = Math.atan2(x, z) / rad;
      direction.tipV = Math.atan2(1, Math.hypot(x, z)) / rad;
      if (zone) zone.points = [h - 6 * extent, v - 4 * extent, h + 6 * extent, v - 4 * extent,
        h + 9 * extent, v + 10 * extent, h - 9 * extent, v + 10 * extent];
    }
    if (readyScene === coatScene && !direction.distant) {
      // Keep both entrance branches within the initial vertical FOV on tall screens.
      // This moves only the floor glyph and its hit area. Travel bearings stay surveyed.
      direction.resize = () => {
        const ratio = Math.max(1, area.clientWidth - 88) / Math.max(1, area.clientHeight);
        const limit = Math.atan(Math.tan(initialFov * rad / 2) * ratio) / rad;
        position(Math.max(-limit, Math.min(limit, surveyedH)));
      };
      direction.resize();
    } else position(surveyedH);
    walkDirections.push(direction);
    orientArrow(instance, direction, button);
    spot.html = button.outerHTML;

    if (!zone) return;
    zone.onclick = walk;
    zone.onover = () => {
      if (!spot.visible || loadingScene || viewer !== instance || activeCard?.visible) return;
      hoverZone = zoneName;
      highlight(true);
      marker()?.setAttribute('data-following', '');
      instance.call(`track_walk_cursor(${zoneName},${heading})`);
    };
    zone.onout = () => {
      if (hoverZone === zoneName) clearFloorCursor();
      highlight(false);
    };
  }

  function updateProductMarkers() {
    if (!viewer || loadingScene || !productMarkers.size || !area.clientHeight) return;
    const halfFov = viewer.view.fov * Math.PI / 360;
    const diagonal = Math.atan(Math.tan(halfFov) * Math.hypot(1, area.clientWidth / area.clientHeight)) * 180 / Math.PI;
    for (const { spot } of productMarkers.values()) {
      if (!spot.sprite) continue;
      // The native action measures the shortest arc between both look directions, in degrees.
      const angle = viewer.actions.getlooktodistance(null, spot.ath, spot.atv);
      const scale = (1 - .52 * Math.min(1, angle / Math.max(1, diagonal))).toFixed(3);
      if (spot.sprite.style.getPropertyValue('--product-glyph-scale') !== scale) {
        spot.sprite.style.setProperty('--product-glyph-scale', scale);
      }
    }
  }

  function reserveTouchSpace() {
    // Leave space to drag the panorama around an open card on a small touch screen.
    const isolate = !!activeCard?.visible && area.clientWidth < 560 && persistentLabels.matches;
    for (const marker of productMarkers.values()) {
      const show = !isolate || marker === activeMarker;
      marker.spot.visible = marker.spot.enabled = show;
      if (marker.spot.sprite) marker.spot.sprite.inert = !show;
    }
  }

  function bindProductMarker(spot: SceneHotspot, coat: boolean, refid: string, product?: TourProduct) {
    const button = pinTemplate.content.firstElementChild!.cloneNode(true) as HTMLButtonElement;
    button.dataset.productMarker = spot.name;
    if (spot.name !== 'coat_pin') button.removeAttribute('data-pin');
    if (!coat && product) {
      button.removeAttribute('aria-label');
      button.setAttribute('aria-controls', 'catalog-dialog');
      const label = document.createElement('span');
      label.className = 'sr';
      label.append(root.dataset.productLabel + ' · ');
      const name = document.createElement('span');
      name.lang = product.language;
      name.textContent = product.name;
      label.append(name);
      button.append(label);
    }
    const marker = { spot, coat, product, refid };
    productMarkers.set(spot.name, marker);
    spot.html = button.outerHTML;
    spot.onclick = () => {
      stopGuide();
      const trigger = spot.sprite?.querySelector<HTMLButtonElement>('[data-product-marker]');
      if (trigger) showProduct(trigger, marker);
    };
  }

  function populateProducts(instance: Viewer) {
    if (!manifest || !readyScene || loadingScene || populatedScene === readyScene || instance.get('xml.scene') !== readyScene) return;
    populatedScene = readyScene;
    for (const [i, entry] of (manifest.scenes[readyScene] || []).entries()) {
      const product = manifest.products[entry.refid];
      const coat = product.sku.toUpperCase() === 'WCOAT030' || entry.refid.toUpperCase() === 'WCOAT030';
      if (coat && readyScene === coatScene) {
        const original = productMarkers.get('coat_pin');
        if (original) original.product = product;
        continue;
      }
      const spot = instance.addhotspot('product_' + readyScene + '_' + i, 'css3d');
      spot.loadstyle('coat_anchor');
      Object.assign(spot, { ath: entry.ath, atv: entry.atv, width: 44, height: 44, capture: true, zorder: 2 });
      bindProductMarker(spot, coat, entry.refid, product);
    }
    const choices = new Map<string, string>();
    for (const { refid, product } of productMarkers.values()) {
      const name = product?.name || cardTemplate.content.querySelector('#coat-title')!.textContent;
      const sku = product?.sku || refid;
      choices.set(refid, name + ' · ' + sku);
    }
    productSelect.length = 1;
    for (const [refid, label] of [...choices].sort((a, b) => a[1].localeCompare(b[1], lang))) {
      const option = new Option(label, refid);
      option.lang = manifest.products[refid]?.language || 'en';
      productSelect.add(option);
    }
    productControl.hidden = choices.size < 2;
    if (guideButton.hidden) root.dispatchEvent(new CustomEvent('store-ready', { detail: manifest }));
    guideButton.hidden = false;
    guideButton.setAttribute('aria-disabled', 'false');
    reserveTouchSpace();
    requestAnimationFrame(updateProductMarkers);
  }

  function nearestMarker(refid: string) {
    const distance = ({ spot }: ProductMarker) => viewer!.actions.getlooktodistance(null, spot.ath, spot.atv);
    const matches = [...productMarkers.values()].filter(marker => marker.refid === refid);
    return matches.sort((a, b) => distance(a) - distance(b))[0];
  }

  productSelect.addEventListener('change', () => {
    const refid = productSelect.value;
    stopGuide();
    if (!viewer || !refid) return;
    const nearest = nearestMarker(refid);
    if (nearest) showProduct(productSelect, nearest);
  });

  function bindScene(instance: Viewer) {
    const current = instance.get('xml.scene');
    if (!current || readyScene === current || (loadingScene && loadingScene !== current)) return;
    readyScene = current;
    loadingScene = '';
    const scenes = instance.scene.getArray();
    categorySelect.value = (requestedCategory || [...categorySelect.options].find(option => option.dataset.scene === current))?.value || '';
    requestedCategory = undefined;
    categorySelect.disabled = false;
    const pin = instance.get('hotspot[coat_pin]');
    const card = instance.get('hotspot[coat_card]');
    if (pin && card) {
      // The trousers and coat share the entrance mannequin. Keep its original gallery reachable.
      pin.zorder = 4;
      card.zorder = 5;
      bindProductMarker(pin, true, 'WCOAT030');
      card.html = cardTemplate.innerHTML;
    }
    populateProducts(instance);
    requestAnimationFrame(updateProductMarkers);
    walkDirections = [];
    for (const spot of [...instance.hotspot.getArray()]) {
      if (!spot.linkedscene || spot.isblending) continue;
      const destination = scenes.find(scene => scene.name === spot.linkedscene);
      if (!destination) continue;
      bindWalk(instance, spot, destination);
    }
    requestAnimationFrame(orientWalkArrows);
    location.hidden = help.hidden = tools.hidden = false;
    status.textContent = '';
  }

  function sizeCard() {
    if (!viewer || !area.clientHeight) return;
    const card = activeCard;
    if (!card) return;
    if (photoTrigger) {
      const width = Math.min(680, area.clientWidth - 24);
      const height = Math.min(580, area.clientHeight - 32);
      const anchor = viewer.spheretoscreen(card.ath, card.atv);
      Object.assign(card, {
        width, height, edge: 'center', scale: 1,
        ox: area.clientWidth / 2 - anchor.x, oy: area.clientHeight / 2 - anchor.y,
      });
      return;
    }
    const compact = area.clientWidth < 560;
    // Leave the map beside the card, or above it on portrait phones.
    const mapAbove = area.clientWidth < 480 && area.clientHeight >= 416;
    card.width = compact ? Math.min(280, area.clientWidth - 24) : Math.min(460, area.clientWidth - 260);
    card.height = Math.min(compact ? 240 : 280, Math.floor(area.clientHeight / 2) - (mapAbove ? 94 : 36));
    card.edge = 'bottom';
    card.ox = 0;
    card.oy = -26;
    // A krpano billboard stays level and follows the spherical anchor at every viewing angle.
    card.distorted = false;
    card.zoom = false;
    scaleCard();
  }

  function scaleCard() {
    if (!activeCard || !viewer || photoTrigger) return;
    activeCard.scale = Math.tan(referenceFov * Math.PI / 360) / Math.tan(viewer.view.fov * Math.PI / 360);
  }

  function selectionState(scope: ParentNode | undefined, refid: string) {
    const button = scope?.querySelector<HTMLButtonElement>('[data-select-item]');
    if (!button) return;
    const selected = selectedItems.has(refid);
    button.setAttribute('aria-pressed', String(selected));
    button.textContent = (selected ? button.dataset.selectionOn : button.dataset.selectionOff) || '';
  }

  function openPhoto(trigger: HTMLButtonElement) {
    const sheet = trigger.closest<HTMLElement>('.scene-coat');
    const image = trigger.parentElement?.querySelector('img');
    if (!sheet || !image || !activeCard?.visible || !activeCard.sprite?.contains(sheet) || photoTrigger) return;
    const enlarged = photoTemplate.content.firstElementChild!.cloneNode(true) as HTMLButtonElement;
    const fullImage = enlarged.querySelector('img')!;
    fullImage.src = image.currentSrc || image.src;
    fullImage.alt = image.alt;
    photoTrigger = trigger;
    trigger.setAttribute('aria-expanded', 'true');
    sheet.append(enlarged);
    sizeCard();
    enlarged.focus({ preventScroll: true });
  }

  function closePhoto(restoreFocus = false) {
    if (!photoTrigger) return;
    const trigger = photoTrigger;
    photoTrigger = undefined;
    trigger.closest('.scene-coat')?.querySelector('[data-photo-collapse]')?.remove();
    trigger.setAttribute('aria-expanded', 'false');
    sizeCard();
    if (restoreFocus) trigger.focus({ preventScroll: true });
  }

  function showProduct(trigger: HTMLElement, marker: ProductMarker | undefined, onShown?: () => void) {
    if (!viewer || loadingScene || !marker || (trigger instanceof HTMLButtonElement && productTrigger === trigger && activeCard)) return;
    closePhoto();
    const original = marker.spot.name === 'coat_pin';
    const name = original ? 'coat_card' : 'product_card_' + readyScene;
    let card = viewer.get(`hotspot[${name}]`);
    if (!card) {
      if (original) return;
      card = viewer.addhotspot(name, 'css3d');
      card.loadstyle('coat_anchor');
      Object.assign(card, { distorted: true, visible: false, capture: true, zorder: 5 });
    }
    if (activeCard) activeCard.visible = false;
    cancelCameraMove();
    for (const { spot } of productMarkers.values()) spot.sprite?.querySelector('button')?.setAttribute('aria-expanded', 'false');
    if (!original) {
      selectionState(marker.coat ? cardTemplate.content : catalogTemplate.content, marker.refid);
      card.ath = marker.spot.ath;
      card.atv = marker.spot.atv;
      card.html = marker.coat ? cardTemplate.innerHTML : productCardHtml(catalogTemplate, marker.product!);
    }
    activeCard = card;
    activeMarker = marker;
    reserveTouchSpace();
    clearFloorCursor();
    productTrigger = trigger;
    productSelect.value = marker.refid;
    categorySelect.value = '';
    if (trigger === productSelect) {
      area.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
    referenceFov = Math.max(viewer.view.fovmin, Math.min(viewer.view.fov, area.clientWidth < 560 ? 60 : 50));
    sizeCard();
    const currentViewer = viewer;
    frameView(currentViewer, card.ath, card.atv, referenceFov, () => {
      if (viewer !== currentViewer || activeCard !== card || activeMarker !== marker) return;
      card.visible = true;
      marker.spot.sprite?.querySelector('button')?.setAttribute('aria-expanded', 'true');
      reserveTouchSpace();
      requestAnimationFrame(() => {
        if (activeCard !== card || activeMarker !== marker || productTrigger !== trigger || !card.visible) return;
        selectionState(card.sprite, marker.refid);
        if (onShown) onShown();
        else card.sprite?.querySelector<HTMLButtonElement>('[data-product-close]')?.focus({ preventScroll: true });
      });
    });
  }

  function hideProduct(restoreFocus = true) {
    if (!activeCard) return;
    closePhoto();
    cancelCameraMove();
    activeCard.visible = false;
    activeCard = undefined;
    activeMarker = undefined;
    reserveTouchSpace();
    productSelect.value = '';
    for (const { spot } of productMarkers.values()) spot.sprite?.querySelector('button')?.setAttribute('aria-expanded', 'false');
    const pinBox = productTrigger?.getBoundingClientRect();
    const stageBox = area.getBoundingClientRect();
    const pinInView = pinBox && pinBox.width > 0 && pinBox.left < stageBox.right &&
      pinBox.right > stageBox.left && pinBox.top < stageBox.bottom && pinBox.bottom > stageBox.top;
    if (restoreFocus) (productTrigger instanceof HTMLButtonElement && !pinInView ? area : productTrigger)?.focus({ preventScroll: true });
    productTrigger = undefined;
  }

  function stopGuide(message = '') {
    if (!guide) return;
    window.clearTimeout(guide.timer);
    guide.cardFade?.cancel();
    guide = undefined;
    cancelCameraMove();
    if (activeCard && !activeCard.visible) hideProduct(false);
    const returnFocus = document.activeElement === guideButton;
    guideButton.setAttribute('aria-pressed', 'false');
    if (returnFocus && !guideButton.getClientRects().length) {
      area.querySelector<HTMLButtonElement>('[data-store-menu]')?.focus({ preventScroll: true });
    }
    // Keep keyboard focus when the visitor stops between two panoramas.
    guideButton.setAttribute('aria-disabled', String(!!loadingScene));
    guideLabel.textContent = guideButton.dataset.startLabel!;
    if (!loadingScene) status.textContent = message;
  }

  function guideDelay(run: GuidedVisit, ms: number, next: () => void) {
    if (guide !== run) return;
    run.timer = window.setTimeout(() => { if (guide === run) next(); }, ms);
  }

  function afterSceneSettles(run: GuidedVisit, scene: string, next: () => void) {
    if (guide !== run || !viewer) return;
    // In a multiresolution tour, tiles can be ready while the old panorama is still blending out.
    if (loadingScene || viewer.hotspot.getArray().some(spot => spot.isblending)) {
      guideDelay(run, 100, () => afterSceneSettles(run, scene, next));
    } else if (readyScene === scene) next();
    else stopGuide(guideButton.dataset.unavailableLabel);
  }

  function fadeGuidedCard(run: GuidedVisit, opening: boolean) {
    const sheet = activeCard?.sprite?.querySelector<HTMLElement>('[role="dialog"]');
    if (reducedMotion.matches || !sheet) return 0;
    const duration = 240;
    run.cardFade?.cancel();
    run.cardFade = sheet.animate({ opacity: opening ? [0, 1] : [1, 0] },
      { duration, easing: 'ease-in-out', fill: 'forwards' });
    return duration;
  }

  function presentGuidedProduct(run: GuidedVisit, marker: ProductMarker, next: () => void) {
    showProduct(guideButton, marker, () => {
      if (guide !== run) return;
      fadeGuidedCard(run, true);
      status.textContent = marker.product?.name || marker.refid;
      const leave = () => guideDelay(run, fadeGuidedCard(run, false), () => {
        hideProduct(false);
        run.cardFade?.cancel();
        run.cardFade = undefined;
        next();
      });
      // Give the visitor five seconds with the photo, including on a slow connection.
      let waitingForPhoto = true;
      const startReading = () => {
        if (guide !== run || !waitingForPhoto) return;
        waitingForPhoto = false;
        window.clearTimeout(run.timer);
        guideDelay(run, 5000, leave);
      };
      const photo = activeCard?.sprite?.querySelector<HTMLImageElement>('[data-product-image], .gallery-photos img');
      if (photo && !photo.complete) {
        guideDelay(run, 5000, startReading);
        photo.decode().then(startReading, startReading);
      } else startReading();
    });
  }

  function visitGuideStop(run: GuidedVisit, index: number) {
    if (guide !== run || !viewer) return;
    const step = guidedRoute[index];
    const next = () => visitGuideStop(run, index + 1);
    const arrive = () => {
      if (guide !== run || !viewer) return;
      if (index === guidedRoute.length - 1) {
        frameView(viewer, entryView.h, entryView.v, entryView.fov,
          () => stopGuide(guideButton.dataset.finishedLabel));
        return;
      }
      if (!step.refid) { guideDelay(run, 450, next); return; }
      const marker = nearestMarker(step.refid);
      if (!marker) { stopGuide(guideButton.dataset.unavailableLabel); return; }
      presentGuidedProduct(run, marker, next);
    };
    if (step.scene === readyScene) { arrive(); return; }
    const exit = viewer.get(`hotspot[walk_${step.scene}]`);
    if (index > 0 && !exit?.visible) { stopGuide(guideButton.dataset.unavailableLabel); return; }
    // Turn towards the aisle at eye level before walking through its native transition.
    const h = exit?.ath ?? viewer.view.hlookat;
    frameView(viewer, h, Math.min(exit?.atv ?? 7, 12), initialFov, () => {
      goToScene(step.scene, !!exit?.visible);
      guideDelay(run, 180, () => afterSceneSettles(run, step.scene, arrive));
    });
  }

  guideButton.addEventListener('click', () => {
    if (guide) {
      stopGuide();
      hideProduct(false);
      return;
    }
    if (!viewer || !manifest || loadingScene) return;
    hideProduct(false);
    cancelCameraMove();
    const run: GuidedVisit = {};
    guide = run;
    guideButton.setAttribute('aria-pressed', 'true');
    guideLabel.textContent = guideButton.dataset.stopLabel!;
    guideButton.focus({ preventScroll: true });
    status.textContent = '';
    afterSceneSettles(run, readyScene, () => visitGuideStop(run, 0));
  });
  root.addEventListener('focusin', event => {
    // Let visitors explore a product or the controls at their own pace with the keyboard.
    if (guide && event.target instanceof HTMLElement && event.target !== guideButton && !event.target.hasAttribute('data-fullscreen') &&
        event.target.matches('button, a[href], input, select')) stopGuide();
  });

  // showModal() would put the dialog in the browser top layer, outside the viewer.
  function showStoreIntro(host: HTMLElement, proceed: () => void) {
    enterStore = proceed;
    window.clearTimeout(timer);
    status.textContent = '';
    host.classList.add('store-intro-layer');
    host.append(intro);
    // Match native modal isolation, leaving already inert elements untouched.
    for (let branch: HTMLElement | null = intro; branch?.parentElement; branch = branch.parentElement) {
      for (const sibling of branch.parentElement.children) {
        if (sibling !== branch && sibling instanceof HTMLElement && !sibling.inert) {
          sibling.inert = true;
          introInert.push(sibling);
        }
      }
      if (branch.parentElement === document.body) break;
    }
    intro.setAttribute('aria-modal', 'true');
    introCopy.tabIndex = 0;
    intro.show();
    intro.scrollTop = introCopy.scrollTop = 0;
    area.scrollIntoView({ block: 'center', behavior: 'instant' });
  }
  function restoreIntro() {
    if (!enterStore) return;
    enterStore = undefined;
    intro.close();
    intro.removeAttribute('aria-modal');
    introCopy.removeAttribute('tabindex');
    root.insertBefore(intro, status);
    for (const sibling of introInert) sibling.inert = false;
    introInert.length = 0;
  }
  function dismissIntro() {
    if (enterStore) { stop(); return; }
    intro.close();
    open.focus({ preventScroll: true });
  }
  intro.addEventListener('cancel', event => {
    event.preventDefault();
    dismissIntro();
  });
  dismiss.addEventListener('click', dismissIntro);
  enter.addEventListener('click', () => {
    if (!intro.open) return;
    if (enterStore) {
      const proceed = enterStore;
      restoreIntro();
      proceed();
      return;
    }
    intro.close();
    void start();
  });
  function fixedControl(event: Event) {
    return event.target instanceof Element && event.target.closest('.store-fixed-ui, [data-demo-intro]');
  }
  target.addEventListener('click', event => {
    if (!(event.target instanceof Element) || fixedControl(event)) return;
    stopGuide();
    const photo = event.target.closest<HTMLButtonElement>('[data-photo-expand]');
    if (photo) { openPhoto(photo); return; }
    if (event.target.closest('[data-photo-collapse]')) { closePhoto(true); return; }
    const selectItem = event.target.closest<HTMLButtonElement>('[data-select-item]');
    if (selectItem && activeMarker && activeCard?.visible && activeCard.sprite?.contains(selectItem)) {
      const { refid } = activeMarker;
      if (selectedItems.has(refid)) selectedItems.delete(refid);
      else selectedItems.add(refid);
      selectionState(activeCard.sprite, refid);
      return;
    }
    const destination = event.target.closest<HTMLButtonElement>('[data-walk]')?.dataset.walk;
    if (destination) { goToScene(destination, true); return; }
    const pin = event.target.closest<HTMLButtonElement>('[data-product-marker]');
    if (pin && productMarkers.has(pin.dataset.productMarker!)) showProduct(pin, productMarkers.get(pin.dataset.productMarker!));
    else if (event.target.closest('[data-product-close]')) hideProduct();
  });

  function stop(message = '') {
    stopGuide();
    closePhoto();
    cancelCameraMove();
    session++;
    window.clearTimeout(timer);
    productTrigger = undefined;
    activeCard = undefined;
    activeMarker = undefined;
    manifestRequest?.abort();
    manifestRequest = undefined;
    manifest = undefined;
    populatedScene = '';
    productMarkers.clear();
    selectedItems.clear();
    requestedCategory = undefined;
    categorySelect.value = '';
    productControl.hidden = true;
    productSelect.length = 1;
    readyScene = loadingScene = cameFrom = '';
    clearFloorCursor();
    walkDirections = [];
    viewer = undefined;
    restoreIntro();
    if (root.hasAttribute('data-store-ui')) root.dispatchEvent(new CustomEvent('store-reset'));
    if (target.firstChild) window.removepano?.(target);
    target.replaceChildren();
    panel.hidden = tools.hidden = help.hidden = location.hidden = guideButton.hidden = true;
    open.hidden = false;
    status.textContent = message;
    open.focus({ preventScroll: true });
  }

  function failLoad() {
    stop(root.dataset.failure);
  }

  async function start(internalIntro = false) {
    const attempt = ++session;
    const failed = () => {
      if (attempt !== session) return;
      failLoad();
    };
    const loadCatalog = () => {
      manifestRequest = new AbortController();
      void fetchProductManifest(manifestRequest.signal, lang).then(data => {
        if (attempt !== session) return;
        manifest = data;
        if (viewer) populateProducts(viewer);
      }).catch(() => { /* The XML tour and its coat gallery also work without the catalog. */ });
    };
    open.hidden = true;
    panel.hidden = false;
    area.focus({ preventScroll: true });
    status.textContent = root.dataset.loading || '';
    timer = window.setTimeout(failed, 25000);
    try {
      const graphics = document.createElement('canvas').getContext('webgl');
      if (!graphics) { failed(); return; }
      graphics.getExtension('WEBGL_lose_context')?.loseContext();
      if (!internalIntro) loadCatalog();
      await loadViewer();
      if (attempt !== session) return;
      if (!window.embedpano) { failed(); return; }
      window.embedpano({
        target, id: 'virtualshop-krpano', xml: null,
        passQueryParameters: false, mwheel: true, capturetouch: true, focus: false,
        onready(instance) {
          if (attempt !== session) return;
          instance.events.addListener('onnewscene', () => {
            if (attempt !== session) return;
            entryView = { h: instance.view.hlookat, v: instance.view.vlookat, fov: instance.view.fov };
            if (requestedCategory?.dataset.scene === instance.get('xml.scene')) {
              const { h, v } = categoryView(requestedCategory);
              instance.actions.lookat(h, v, entryView.fov);
            }
            if (!cameFrom) return;
            const back = instance.get(`hotspot[walk_${cameFrom}]`);
            if (back) instance.view.hlookat = Number(back.bearing ?? back.ath) + 180;
            cameFrom = '';
          });
          instance.events.addListener('onloadcomplete', () => {
            if (attempt !== session || !instance.get('xml.scene')) return;
            viewer = instance;
            window.clearTimeout(timer);
            bindScene(instance);
          });
          instance.events.addListener('onresize', sizeCard);
          instance.events.addListener('onresize', () => {
            if (viewer !== instance || loadingScene) return;
            for (const direction of walkDirections) direction.resize?.();
            orientWalkArrows();
          });
          instance.events.addListener('onviewchanged', orientWalkArrows);
          instance.events.addListener('onviewchanged', updateProductMarkers);
          instance.events.addListener('onviewchanged', scaleCard);
          instance.events.addListener('onresize', updateProductMarkers);
          instance.events.addListener('onresize', reserveTouchSpace);
          instance.events.addListener('onloaderror|onxmlerror', failed);
          if (!internalIntro) {
            instance.actions.loadpano('/tour/shop.xml');
            return;
          }
          // Load the XML, catalogue and first tiles only after explicit entry.
          const layer = instance.addlayer('store_intro');
          layer.setvars({
            parent: 'OVERLAY', align: 'center', width: '100%', height: '100%', zorder: 200,
            capture: true, capturewheel: true, capturefocus: false, handcursor: false,
            onloaded() {
              if (attempt !== session || enterStore) return;
              showStoreIntro(layer.htmlelement, () => {
                instance.removelayer('store_intro');
                area.focus({ preventScroll: true });
                status.textContent = root.dataset.loading || '';
                timer = window.setTimeout(failed, 25000);
                loadCatalog();
                instance.actions.loadpano('/tour/shop.xml');
              });
            },
            type: 'html',
          });
        },
      });
    } catch { failed(); }
  }

  function manualCameraInput(event?: Event) {
    if (event && fixedControl(event)) return;
    stopGuide();
    if (activeCard && !activeCard.visible) hideProduct(false);
    else cancelCameraMove();
    categorySelect.value = '';
  }
  area.addEventListener('pointerdown', manualCameraInput, { capture: true });
  area.addEventListener('wheel', manualCameraInput, { capture: true, passive: true });
  categorySelect.addEventListener('focus', () => {
    const option = categorySelect.selectedOptions[0];
    if (!viewer || !option?.value || moving) return;
    const { h, v } = categoryView(option);
    if (viewer.actions.getlooktodistance(null, h, v) > 1) categorySelect.value = '';
  });

  function move(command: string | undefined) {
    if (!viewer) return;
    manualCameraInput();
    const view = viewer.view;
    switch (command) {
      case 'left': view.hlookat -= 12; break;
      case 'right': view.hlookat += 12; break;
      case 'up': view.vlookat = Math.max(-90, view.vlookat - 10); break;
      case 'down': view.vlookat = Math.min(90, view.vlookat + 10); break;
      case 'in': view.fov = Math.max(view.fovmin, view.fov - 8); break;
      case 'out': view.fov = Math.min(view.fovmax, view.fov + 8); break;
    }
  }
  const keyCommands: Record<string, string> = {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
    '+': 'in', '=': 'in', '-': 'out',
  };
  area.addEventListener('keydown', event => {
    if (event.defaultPrevented || fixedControl(event) || event.target instanceof HTMLInputElement) return;
    if (event.altKey || event.ctrlKey || event.metaKey || !keyCommands[event.key]) return;
    event.preventDefault();
    move(keyCommands[event.key]);
  });
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || panel.hidden) return;
    if (enterStore && event.key === 'Tab') {
      event.preventDefault();
      const stops = introCopy.scrollHeight > introCopy.clientHeight ? [introCopy, enter, dismiss] : [enter, dismiss];
      const index = stops.findIndex(node => node === document.activeElement);
      stops[(index + (event.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
      return;
    }
    if (event.key !== 'Escape' || !(event.target instanceof Node)) return;
    if (enterStore) { event.preventDefault(); dismissIntro(); return; }
    if (!panel.contains(event.target) && !(activeCard && (event.target === productTrigger || root.contains(event.target)))) return;
    event.preventDefault();
    if (photoTrigger) closePhoto(true);
    else if (guide) { stopGuide(); hideProduct(false); }
    else if (activeCard) hideProduct();
    else stop();
  }, true);
  tools.addEventListener('click', event => {
    const button = event.target instanceof Element && event.target.closest<HTMLButtonElement>('button');
    if (button) move(button.dataset.command);
  });
  open.addEventListener('click', () => {
    if (root.hasAttribute('data-store-ui')) void start(true);
    else intro.showModal();
  });
  open.hidden = false;
}
