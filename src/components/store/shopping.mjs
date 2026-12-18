import { translate } from './labels.mjs';
import { installMiniMap, renderPlan } from './floor.mjs';
import { installFullscreen } from './fullscreen.mjs';

const lang = document.documentElement.lang;
const t = translate(lang);
const tour = document.querySelector('[data-tour]');
tour.setAttribute('data-store-ui', '');
const panel = tour.querySelector('[data-panel]');
const tools = tour.querySelector('[data-tools]');
const sceneSelect = tour.querySelector('[data-category-select]');
const productSelect = tour.querySelector('[data-product-select]');
const guide = tour.querySelector('[data-guide-toggle]');
const frame = tour.querySelector('.tour-frame');
const amount = new Intl.NumberFormat(lang, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const featured = ['WCOAT030', 'HBAG007', 'DRESS037', 'SHOES033', 'DRESS002', 'WPANTS004', 'SHOES001', 'MHBAG011'];
const prices = {
  WCOAT030: 290, HBAG007: 145, DRESS037: 195, SHOES033: 180,
  DRESS002: 215, WPANTS004: 125, SHOES001: 165, MHBAG011: 245,
};
const colorNames = {
  WCOAT030: 'camel', HBAG007: 'green', DRESS037: 'floral', SHOES033: 'yellow',
  DRESS002: 'ivory', WPANTS004: 'green', SHOES001: 'black', MHBAG011: 'black',
};
const departments = {
  coats: { pattern: /^WCOAT/, price: 245, scene: 'p04' },
  bags: { pattern: /^M?HBAG/, price: 125, scene: 'p06' },
  dresses: { pattern: /^DRESS/, price: 155, scene: 'p11' },
  shoes: { pattern: /^SHOES/, price: 145, scene: 'p13' },
  tops: { pattern: /^(MSWEATER|WSHIRT)/, price: 85, scene: 'p04' },
  trousers: { pattern: /^WPANTS/, price: 105, scene: 'p11' },
};
const symbols = {
  menu: '<path d="M3 5h18M3 12h18M3 19h18"/>',
  catalogue: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  favorites: '<path d="M20.2 4.8a5.5 5.5 0 0 0-7.8 0l-.4.5-.5-.5a5.5 5.5 0 0 0-7.8 7.8L12 21l8.2-8.4a5.5 5.5 0 0 0 0-7.8Z"/>',
  cart: '<path d="M4 7h16l1 14H3L4 7Z M8 9V6a4 4 0 1 1 8 0v3"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  search: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  locate: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  share: '<path d="M12 15V2m-5 5 5-5 5 5M5 11H3v10h18V11h-2"/>',
  expandMap: '<path d="M14 4h6v6m0-6-7 7M10 20H4v-6m0 6 7-7"/>',
  fullscreen: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
  exitFullscreen: '<path d="M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5"/>',
  back: '<path d="m10 5-7 7 7 7M3 12h18"/>',
  next: '<path d="m14 5 7 7-7 7M21 12H3"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  zoom: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M7 10h6M10 7v6"/>',
};

function icon(name) {
  return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${symbols[name]}</svg>`;
}

function html(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function departmentOf(id) {
  return Object.keys(departments).find(key => departments[key].pattern.test(id));
}

function makeProducts(manifest) {
  const items = new Map();
  for (const id of new Set([...featured, ...Object.keys(manifest.products)])) {
    const data = manifest.products[id];
    const group = departmentOf(id);
    if (!data || !group || !/^[A-Z]+[0-9]{3}$/.test(id) || !/^\/tour\/products\/[a-z0-9]+\.webp$/.test(data.image)) continue;
    const scenes = Object.keys(manifest.scenes).filter(scene => manifest.scenes[scene].some(p => p.refid === id));
    const sizes = group === 'bags' ? ['one'] : group === 'shoes' ? ['36','37','38','39','40','41'] : ['XS','S','M','L','XL'];
    const base = colorNames[id] || 'displayed';
    const price = prices[id] || departments[group].price + (Number(id.slice(-3)) % 6) * 10;
    items.set(id, {
      id, group, price, sizes, scenes, colors: [base, 'navy'], sku: data.sku,
      image: data.image, name: data.name, description: data.description || '',
    });
  }
  return items;
}

let products = new Map();
let favorites = new Set();
let cart = [];
let receipt = 0;
let view = '';
let previous = 'catalogue';
let detail;
let filter = 'all';
let order = 'featured';
let query = '';
const stored = 'vs-demo-bag-v1';

function readBag() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(stored));
    if (!saved) return;
    favorites = new Set(saved.favorites.filter(id => products.has(id)));
    cart = saved.cart.filter(item => {
      const product = products.get(item.id);
      return product && product.sizes.includes(item.size) && product.colors.includes(item.color)
        && Number.isInteger(item.qty) && item.qty > 0 && item.qty <= 9;
    });
  } catch { /* A private browser may not allow session storage. */ }
}

function quantity() {
  return cart.reduce((count, item) => count + item.qty, 0);
}

function total() {
  return cart.reduce((sum, item) => sum + products.get(item.id).price * item.qty, 0);
}

function refresh() {
  try {
    sessionStorage.setItem(stored, JSON.stringify({ cart, favorites: [...favorites] }));
  } catch { /* Keep the selection in memory for this visit. */ }
  for (const badge of document.querySelectorAll('[data-count]')) {
    badge.textContent = badge.dataset.count === 'cart' ? quantity() : favorites.size;
  }
  updatePreview();
}

function changeLine(index, changes) {
  const current = cart[index] || { qty: 0 };
  const next = { ...current, ...changes };
  const same = cart.find(item => item !== current && item.id === next.id && item.size === next.size && item.color === next.color);
  if (same) {
    if (same.qty + next.qty > 9) return false;
    same.qty += next.qty;
    if (index >= 0) cart.splice(index, 1);
  } else if (index < 0) {
    cart.push(next);
  } else {
    cart[index] = next;
  }
  refresh();
  return true;
}

const dock = document.createElement('nav');
dock.className = 'shop-dock';
dock.setAttribute('aria-label', t.demo);
const dialog = document.createElement('dialog');
dialog.className = 'shop-sheet';
dialog.setAttribute('aria-labelledby', 'shop-title');
dialog.setAttribute('aria-modal', 'true');
const photo = document.createElement('dialog');
photo.className = 'shop-zoom';
photo.setAttribute('aria-modal', 'true');
photo.setAttribute('aria-label', t.zoom);
const enlarged = tour.querySelector('[data-photo-template]').content.firstElementChild.cloneNode(true);
photo.append(enlarged);

// OVERLAY is relative to the viewer, independent of the current spherical view.
// Only the controls occupy touch targets. The rest of the layer lets the user pan.
function fixedLayer(viewer, name, zorder) {
  return new Promise(resolve => {
    const layer = viewer.get('global').addlayer(name);
    layer.setvars({
      parent: 'OVERLAY', keep: true, align: 'center', width: '100%', height: '100%', zorder,
      capture: true, capturewheel: true, capturefocus: false, handcursor: false,
      onloaded() {
        layer.sprite.classList.add('store-layer');
        layer.htmlelement.classList.add('store-fixed-ui', name);
        resolve(layer.htmlelement);
      },
      type: 'html',
    });
  });
}

// A native showModal() would lift the window out of the viewer. Keep a local
// backdrop and isolate the other branches for keyboard and screen-reader users.
const inactive = [];
let photoTrigger;
let sheetTrigger;
function openWindow(box) {
  if (!photo.open && !dialog.open) {
    for (let branch = box.parentElement; branch && branch !== document.body; branch = branch.parentElement) {
      for (const sibling of branch.parentElement.children) {
        if (sibling !== branch && sibling instanceof HTMLElement && !sibling.inert) {
          sibling.inert = true;
          inactive.push(sibling);
        }
      }
    }
  }
  box.show();
}

function closeWindow() {
  const trigger = photo.open ? photoTrigger : sheetTrigger;
  if (photo.open) {
    photo.close();
    dialog.inert = false;
    photoTrigger.setAttribute('aria-expanded', 'false');
    photoTrigger = undefined;
  } else {
    dialog.close();
    sheetTrigger = undefined;
    view = '';
  }
  if (!dialog.open) {
    for (const element of inactive) element.inert = false;
    inactive.length = 0;
  }
  trigger?.focus({ preventScroll: true });
}

function openPhoto(button) {
  const image = button.parentElement.querySelector('img');
  if (!image || !photo.isConnected || photo.open) return;
  if (guide.getAttribute('aria-pressed') === 'true') guide.click();
  photoTrigger = button;
  button.setAttribute('aria-expanded', 'true');
  const full = enlarged.querySelector('img');
  full.src = image.currentSrc || image.src;
  full.alt = image.alt;
  dialog.inert = true;
  openWindow(photo);
  enlarged.focus({ preventScroll: true });
}
enlarged.addEventListener('click', closeWindow);
tour.addEventListener('click', event => {
  const trigger = event.target.closest('[data-photo-expand]');
  if (!trigger || !photo.isConnected) return;
  event.stopPropagation();
  openPhoto(trigger);
}, true);
window.addEventListener('keydown', event => {
  const box = photo.open ? photo : dialog;
  if (!box.open || event.isComposing) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    closeWindow();
  } else if (event.key === 'Tab') {
    const items = [...box.querySelectorAll('button:enabled, input:enabled, select:enabled, a[href]')]
      .filter(item => item.getClientRects().length);
    const first = items[0], last = items.at(-1);
    const active = document.activeElement;
    if (!items.includes(active) || active === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }
}, true);

function tabs() {
  return ['catalogue','favorites','cart'].map(key => `
    <button type="button" data-shop="${key}" aria-current="${view === key}">
      ${icon(key)}<span>${t[key]}</span>
      ${key === 'catalogue' ? '' : `<span class="shop-count" data-count="${key}">${key === 'cart' ? quantity() : favorites.size}</span>`}
    </button>`).join('');
}

function like(id) {
  const active = favorites.has(id);
  return `<button type="button" class="shop-icon shop-heart" data-shop="heart" data-id="${id}" aria-label="${active ? t.unsave : t.save}" aria-pressed="${active}">${icon('favorites')}</button>`;
}

function card(product) {
  return `<article class="shop-card">
    <button type="button" data-shop="product" data-id="${product.id}">
      <span class="shop-photo"><img loading="lazy" src="${product.image}" alt=""></span>
      <span class="shop-name">${html(product.name)}</span>
      <strong>${amount.format(product.price)}</strong>
    </button>
    ${like(product.id)}
  </article>`;
}

function empty(label) {
  return `<div class="shop-empty">${icon(view)}<p>${label}</p>
    <button type="button" class="shop-action" data-shop="reset">${view === 'catalogue' ? t.reset : t.browse}${icon('next')}</button></div>`;
}

function normalized(value) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

function updateGrid() {
  const results = [...products.values()].filter(product => {
    const searchable = [product.id, product.sku, product.name, t[product.group]].join(' ');
    return (filter === 'all' || product.group === filter) && normalized(searchable).includes(normalized(query.trim()));
  });
  if (order !== 'featured') {
    results.sort((a,b) => order === 'low' ? a.price - b.price : b.price - a.price);
  }
  dialog.querySelector('[data-results]').textContent = results.length;
  dialog.querySelector('.shop-grid').innerHTML = results.length ? results.map(card).join('') : empty(t.noResult);
}

function catalogue() {
  return `<div class="shop-filters">
    <label>${icon('search')}<input type="search" aria-label="${t.search}" placeholder="${t.search}" value="${html(query)}"></label>
    <select aria-label="${t.order}" data-sort>${options(['featured','low','high'],order)}</select>
    <div class="shop-tags">${['all', ...Object.keys(departments)].map(group =>
      `<button type="button" data-shop="filter" data-group="${group}" aria-pressed="${filter === group}">${t[group]}</button>`).join('')}</div>
  </div><div class="shop-grid"></div>`;
}

function options(values, selected) {
  return values.map(value => `<option value="${value}" ${selected === value ? 'selected' : ''}>${t[value] || value}</option>`).join('');
}

function variants(item, index = '') {
  const product = products.get(item.id);
  return `<div class="shop-variants">
    <label>${product.group === 'shoes' ? t.shoeSize : t.size}
      <select data-variant="size" data-line="${index}" ${product.sizes.length === 1 ? 'disabled' : ''}>${options(product.sizes, item.size)}</select>
    </label>
    <label>${t.color}<select data-variant="color" data-line="${index}">${options(product.colors, item.color)}</select></label>
  </div>`;
}

function productView() {
  const product = products.get(detail.id);
  const similar = [...products.values()].filter(p => p.group === product.group && p.id !== detail.id).slice(0, 3);
  const angles = product.id === 'WCOAT030' ? ['front', 'side', 'back'] : [];
  return `<div class="shop-detail">
    <div class="shop-main-photo">
      <button type="button" data-shop="zoom" aria-label="${t.zoom}" aria-expanded="false"><img src="${product.image}" alt="${html(product.name)}">${icon('zoom')}</button>
      ${like(product.id)}
    </div>
    ${angles.length ? `<div class="shop-angles">${angles.map(angle =>
      `<button type="button" data-shop="angle" data-angle="${angle}" aria-pressed="${angle === 'front'}">${t[angle === 'back' ? 'rear' : angle]}</button>`
    ).join('')}</div>` : ''}
    <div class="shop-line"><span>${html(product.sku)}</span><strong>${amount.format(product.price)}</strong></div>
    <h3>${html(product.name)}</h3>
    ${variants(detail)}
    <p data-colour-note ${detail.color === 'navy' ? '' : 'hidden'}>${t.sample}</p>
    <button type="button" data-shop="add" class="shop-action">${icon('cart')}${t.add}</button>
    <div class="shop-detail-links">
      <button type="button" data-shop="locate">${icon('locate')}${t.locate}</button>
      <button type="button" data-shop="share" aria-label="${t.share}" title="${t.share}">${icon('share')}</button>
    </div>
    <p role="status" data-share-status></p>
    ${product.description ? `<p>${html(product.description)}</p>` : ''}
    <h4>${t.more}</h4>
    <div class="shop-grid">${similar.map(card).join('')}</div>
  </div>`;
}

function listLine(item, index, review) {
  const product = products.get(item.id);
  return `<article class="shop-row">
    <img src="${product.image}" alt="">
    <div>
      <h3>${html(product.name)}</h3>
      ${review ? `<p>${t[item.size] || item.size} · ${t[item.color]} × ${item.qty}</p>` : variants(item, index)}
      <div class="shop-line">
        ${review ? '' : `<div class="shop-step" aria-label="${t.quantity}">
          <button type="button" data-shop="minus" data-line="${index}" aria-label="${t.less}" ${item.qty === 1 ? 'disabled' : ''}>${icon('minus')}</button>
          ${item.qty}
          <button type="button" data-shop="plus" data-line="${index}" aria-label="${t.moreQty}" ${item.qty === 9 ? 'disabled' : ''}>${icon('plus')}</button>
        </div>`}
        <strong>${amount.format(product.price * item.qty)}</strong>
      </div>
    </div>
    ${review ? '' : `<button type="button" class="shop-icon" data-shop="remove" data-line="${index}" aria-label="${t.remove}">${icon('close')}</button>`}
  </article>`;
}

function checkoutBar() {
  const review = view === 'review';
  return `<footer class="shop-summary">
    <div class="shop-line"><span>${t.shipping}</span><span>${t.free}</span></div>
    <div class="shop-line"><strong>${t.total}</strong><strong>${amount.format(total())}</strong></div>
    <button type="button" class="shop-action" data-shop="${review ? 'confirm' : 'review'}">${review ? t.confirm : t.checkout}${icon('next')}</button>
    <p>${t.notice}</p>
  </footer>`;
}

function confirmation() {
  return `<div class="shop-empty">${icon('check')}<h3>${amount.format(receipt)}</h3><p>${t.simulation}</p>
    <button type="button" class="shop-action" data-shop="close">${t.continue}${icon('next')}</button></div>`;
}

function floorPlan() {
  return renderPlan({ viewer: document.getElementById('virtualshop-krpano'), t, sceneSelect, icon, html });
}

function show(next, preserve = false) {
  const scroll = preserve ? dialog.querySelector('.shop-body')?.scrollTop || 0 : 0;
  const opener = preserve ? document.activeElement : null;
  if (guide.getAttribute('aria-pressed') === 'true') guide.click();
  view = next;
  const canGoBack = view === 'product' || view === 'review';
  const hasTotal = (view === 'cart' || view === 'review') && cart.length;
  let title = t[next];
  let body;
  switch (view) {
    case 'catalogue':
      title += ' <small aria-live="polite" data-results></small>';
      body = catalogue();
      break;
    case 'favorites':
      title += ' <small>' + favorites.size + '</small>';
      body = favorites.size ? `<div class="shop-grid">${[...favorites].map(id => card(products.get(id))).join('')}</div>` : empty(t.emptyFavorites);
      break;
    case 'product': body = productView(); break;
    case 'cart':
    case 'review':
      title += ' <small>' + quantity() + '</small>';
      body = cart.length ? cart.map((item,index) => listLine(item,index,view === 'review')).join('') : empty(t.emptyCart);
      break;
    case 'success': body = confirmation(); break;
    case 'floor': title = t.floorTitle; body = floorPlan(); break;
  }
  dialog.dataset.view = view;
  dialog.innerHTML = `<header>
      ${canGoBack ? `<button type="button" class="shop-icon" data-shop="back" aria-label="${t.back}">${icon('back')}</button>` : ''}
      <h2 id="shop-title" tabindex="-1">${title}</h2>
      <button type="button" class="shop-icon" data-shop="close" aria-label="${t.close}">${icon('close')}</button>
    </header>
    <div class="shop-body">${body}</div>
    ${hasTotal ? checkoutBar() : `<nav class="shop-tabs" aria-label="${t.demo}">${tabs()}</nav>`}`;
  if (view === 'catalogue') updateGrid();
  if (!dialog.open) {
    sheetTrigger = document.activeElement;
    openWindow(dialog);
  }
  if (view === 'floor') tour.dispatchEvent(new Event('store-plan-open'));
  dialog.querySelector('.shop-body').scrollTop = scroll;
  let focus;
  if (opener?.dataset.line) {
    const action = opener.dataset.shop ? 'data-shop="' + opener.dataset.shop + '"' : 'data-variant="' + opener.dataset.variant + '"';
    focus = dialog.querySelector(`[${action}][data-line="${opener.dataset.line}"]:not(:disabled)`);
  }
  (focus || dialog.querySelector('h2')).focus({ preventScroll: true });
}

function openProduct(id, source) {
  if (source !== 'product') previous = source;
  const product = products.get(id);
  detail = { id, size: product.sizes.includes('M') ? 'M' : product.sizes[0], color: product.colors[0], qty: 1 };
  show('product');
}

function goTo(scene, product) {
  const viewer = document.getElementById('virtualshop-krpano');
  if (!viewer || sceneSelect.disabled) {
    closeWindow();
    tour.querySelector('[data-status]').textContent = t.locateError;
    return;
  }
  closeWindow();
  const area = tour.querySelector('[data-area]');
  area.focus({ preventScroll: true });
  area.scrollIntoView({ block: 'center', behavior: 'instant' });
  // Drive the tour's own transition and framing logic for all 13 scenes.
  if (viewer.get('xml.scene') !== scene || !product) {
    let option = [...sceneSelect.options].find(o => o.dataset.scene === scene);
    if (!option) {
      option = new Option(scene.toUpperCase(), scene);
      option.dataset.scene = scene;
      option.hidden = true;
      sceneSelect.add(option);
    }
    sceneSelect.value = option.value;
    sceneSelect.dispatchEvent(new Event('change'));
  }
  if (!product) return;
  const start = performance.now();
  function focusProduct() {
    if (performance.now() - start > 25000 || !viewer.isConnected) {
      tour.querySelector('[data-status]').textContent = t.locateError;
      return;
    }
    if (sceneSelect.disabled) {
      requestAnimationFrame(focusProduct);
      return;
    }
    if (viewer.get('xml.scene') !== scene) return;
    productSelect.value = product.id;
    if (productSelect.value === product.id) productSelect.dispatchEvent(new Event('change'));
  }
  focusProduct();
}

function updatePreview() {
  const product = products.get(productSelect.value);
  if (!product) return;
  for (const bar of tour.querySelectorAll('.scene-coat .card-selection')) {
    if (bar.dataset.article !== product.id) {
      bar.dataset.article = product.id;
      bar.querySelector('strong').textContent = amount.format(product.price);
    }
    const heart = bar.querySelector('[data-shop="heart"]');
    const saved = favorites.has(product.id);
    heart.setAttribute('aria-pressed', String(saved));
    heart.setAttribute('aria-label', saved ? t.unsave : t.save);
  }
}

async function copyProduct() {
  const url = new URL(location.pathname, location.origin);
  url.hash = 'product=' + detail.id;
  const status = dialog.querySelector('[data-share-status]');
  try {
    await navigator.clipboard.writeText(url.href);
    status.textContent = t.copied;
  } catch {
    status.textContent = url.href;
  }
}

function onAction(event) {
  const button = event.target.closest('button[data-shop]');
  if (!button || !dialog.isConnected) return;
  const { shop, id, scene, group } = button.dataset;
  const index = Number(button.dataset.line);
  switch (shop) {
    case 'close': closeWindow(); break;
    case 'back':
      if (view === 'review') show('cart');
      else if (previous === 'tour') closeWindow();
      else show(previous);
      break;
    case 'product':
      openProduct(id || productSelect.value, dialog.open ? view : 'tour');
      break;
    case 'reset':
      query = '';
      filter = 'all';
      order = 'featured';
      show('catalogue');
      break;
    case 'filter':
      filter = group;
      for (const tag of dialog.querySelectorAll('[data-group]')) {
        tag.setAttribute('aria-pressed', String(tag === button));
      }
      updateGrid();
      break;
    case 'heart': {
      const productId = id || productSelect.value;
      if (favorites.has(productId)) favorites.delete(productId);
      else favorites.add(productId);
      refresh();
      if (dialog.open && view === 'favorites') show('favorites', true);
      else {
        const saved = favorites.has(productId);
        button.setAttribute('aria-pressed', String(saved));
        button.setAttribute('aria-label', saved ? t.unsave : t.save);
      }
      break;
    }
    case 'add':
      if (changeLine(-1, detail)) show('cart');
      else dialog.querySelector('[data-share-status]').textContent = t.limit;
      break;
    case 'remove':
      cart.splice(index, 1);
      refresh();
      show('cart', true);
      break;
    case 'plus':
    case 'minus':
      changeLine(index, { qty: cart[index].qty + (shop === 'plus' ? 1 : -1) });
      show('cart', true);
      break;
    case 'confirm':
      receipt = total();
      cart = [];
      refresh();
      show('success');
      break;
    case 'locate': {
      const product = products.get(detail.id);
      const current = document.getElementById('virtualshop-krpano').get('xml.scene');
      const preferred = departments[product.group].scene;
      const destination = [current, preferred].find(s => product.scenes.includes(s)) || product.scenes[0];
      goTo(destination, product);
      break;
    }
    case 'move': goTo(scene); break;
    case 'share': void copyProduct(); break;
    case 'angle': {
      const angle = button.dataset.angle;
      dialog.querySelector('.shop-main-photo img').src = '/media/wcoat030-' + angle + '.webp';
      for (const option of dialog.querySelectorAll('[data-angle]')) {
        option.setAttribute('aria-pressed', String(option === button));
      }
      break;
    }
    case 'zoom': openPhoto(button); break;
    default: show(shop);
  }
}

dialog.addEventListener('input', event => {
  if (event.target.type !== 'search') return;
  query = event.target.value;
  updateGrid();
});
dialog.addEventListener('change', event => {
  const field = event.target;
  if (field.hasAttribute('data-sort')) {
    order = field.value;
    updateGrid();
    return;
  }
  const { variant, line } = field.dataset;
  if (!variant) return;
  if (view === 'product') {
    detail[variant] = field.value;
    dialog.querySelector('[data-colour-note]').hidden = detail.color !== 'navy';
  } else if (changeLine(Number(line), { [variant]: field.value })) {
    show('cart', true);
  } else {
    field.value = cart[Number(line)][variant];
    dialog.querySelector('.shop-summary p').textContent = t.limit;
  }
});
// A downward pull on the title bar dismisses the mobile sheet. Dragging the
// contents themselves is reserved for native scrolling and the interactive map.
let pull;
dialog.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'touch' || !event.isPrimary || event.target.closest('button') ||
      !event.target.closest('header') || !matchMedia('(max-width: 880px)').matches) return;
  pull = { id: event.pointerId, y: event.clientY };
  dialog.setPointerCapture(event.pointerId);
});
dialog.addEventListener('pointermove', event => {
  if (pull?.id === event.pointerId) dialog.style.translate = '0 ' + Math.max(0, event.clientY - pull.y) + 'px';
});
function release(event) {
  if (pull?.id !== event.pointerId) return;
  dialog.style.removeProperty('translate');
  if (event.type === 'pointerup' && event.clientY - pull.y > 64) closeWindow();
  pull = undefined;
}
dialog.addEventListener('pointerup', release);
dialog.addEventListener('pointercancel', release);

function openSharedProduct() {
  const shared = new URLSearchParams(location.hash.slice(1)).get('product');
  if (dialog.isConnected && products.has(shared)) {
    if (photo.open) closeWindow();
    openProduct(shared, 'tour');
  }
}

// The same buttons form a disclosure on phones and the fixed toolbar elsewhere.
function installMenu(controls) {
  const button = document.createElement('button');
  const links = document.createElement('div');
  links.id = 'store-links';
  links.append(dock, guide);
  button.type = 'button';
  button.dataset.storeMenu = '';
  button.setAttribute('aria-controls', links.id);
  controls.append(button, links);

  const controller = new AbortController();
  const options = { signal: controller.signal, capture: true };
  const phone = matchMedia('(max-width: 520px)');
  const isOpen = () => button.getAttribute('aria-expanded') === 'true';
  function setOpen(open) {
    button.setAttribute('aria-expanded', String(open));
    button.innerHTML = open ? icon('close') + t.close : icon('menu') + t.menu;
  }
  function closeOutside(event) {
    if (isOpen() && !links.contains(event.target) && !button.contains(event.target)) setOpen(false);
  }
  setOpen(false);
  button.addEventListener('click', () => setOpen(!isOpen()));
  links.addEventListener('click', event => {
    if (!isOpen() || !event.target.closest('button')) return;
    setOpen(false);
    // A sheet opened from the menu should return to its visible trigger.
    if (dock.contains(event.target)) button.focus({ preventScroll: true });
  });
  document.addEventListener('pointerdown', closeOutside, options);
  document.addEventListener('focusin', closeOutside, options);
  window.addEventListener('keydown', event => {
    if (isOpen() && event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      button.focus({ preventScroll: true });
    }
  }, options);
  phone.addEventListener('change', () => setOpen(false), options);
  return () => {
    controller.abort();
    button.remove();
    links.remove();
  };
}

const observer = new MutationObserver(updatePreview);
async function init(viewer, data) {
  // Share the validated, localized catalogue with the panorama hotspots.
  products = makeProducts(data);
  readBag();
  const [controls, windows] = await Promise.all([
    fixedLayer(viewer, 'store_controls', 20),
    fixedLayer(viewer, 'store_windows', 30),
  ]);
  if (!viewer.isConnected) return;
  dock.innerHTML = tabs();
  controls.append(tools);
  const removeMenu = installMenu(controls);
  const removeMap = installMiniMap({ viewer, controls, t, icon });
  const removeFullscreen = installFullscreen({ frame, controls, t, icon });
  tour.addEventListener('store-reset', () => {
    removeMenu();
    removeMap();
    removeFullscreen();
  }, { once: true });
  windows.append(dialog, photo);
  windows.addEventListener('click', event => {
    if (event.target === windows) closeWindow();
  });
  observer.observe(tour.querySelector('[data-viewer]'), {
    childList: true, subtree: true, attributes: true, attributeFilter: ['aria-expanded'],
  });
  updatePreview();
  openSharedProduct();
}

tour.addEventListener('click', onAction);
window.addEventListener('hashchange', openSharedProduct);
let activeViewer;
tour.addEventListener('store-reset', () => {
  observer.disconnect();
  activeViewer = undefined;
  if (photo.open) closeWindow();
  if (dialog.open) closeWindow();
  panel.append(guide, tools);
  dialog.remove();
  photo.remove();
  dock.remove();
});

// The native popup remains a krpano hotspot. Only its action strip is replaced.
for (const template of tour.querySelectorAll('[data-card-template], [data-catalog-card-template]')) {
  const actions = template.content.querySelector('.card-selection');
  actions.innerHTML = `<strong></strong>${like('')}<button type="button" class="select-item" data-shop="product">${t.view}</button>`;
}
tour.addEventListener('store-ready', event => {
  const viewer = document.getElementById('virtualshop-krpano');
  if (!viewer || activeViewer === viewer) return;
  activeViewer = viewer;
  init(viewer, event.detail).catch(error => {
    if (viewer !== activeViewer) return;
    console.error(error);
    tour.querySelector('[data-status]').textContent = t.locateError;
  });
});
const disclosure = document.createElement('p');
disclosure.textContent = t.notice;
tour.querySelector('.demo-intro-copy').append(disclosure);
tour.querySelector('[data-enter-demo]').addEventListener('click', () => {
  requestAnimationFrame(() => frame.scrollIntoView({ block: 'center', behavior: 'instant' }));
});
