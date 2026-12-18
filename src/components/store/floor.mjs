// CAMERA 01–13 in the original Fashion Store scene, in millimetres (X, Y).
// Orthographic camera looks down, with +X up and -Y right. Last column is
// each panorama's zero heading on the map (sources/fashion-store-releve.md).
const bounds = { x: 18250, y: 24900, width: 29800, height: 17880 };
const cameras = [
  [13648, 26134.2, 0], [21344.8, 26554.9, 180], [17170.2, 28663.8, 0],
  [20522.3, 29715.6, 180], [18210.8, 31342.8, 0], [17428.2, 34208.1, 90],
  [19843.6, 35576.7, 90], [17621.3, 22432.1, -90], [21904.7, 22594.5, 180],
  [22252.4, 19739.5, 180], [21822.5, 15458, -90], [19819.4, 14758.1, -90],
  [16829.6, 17832.6, -90],
].map(([x, y, heading], i) => {
  const num = String(i + 1).padStart(2, '0');
  const left = 50 + 100 * (bounds.y - y) / bounds.width;
  const top = 50 + 100 * (bounds.x - x) / bounds.height;
  return { scene: 'p' + num, num, heading, position: `left:${left}%;top:${top}%` };
});

const planImage = '/tour/fashion-store.webp';

function sceneLabel(viewer, scene) {
  return viewer.get(`scene[${scene}].label_${document.documentElement.lang}`);
}

function direction(viewer, heading) {
  const angle = heading + viewer.get('view.hlookat');
  const arc = viewer.get('view.hfov');
  return `--heading:${angle}deg;--arc:${arc}deg`;
}

export function installMiniMap({ viewer, controls, t, icon }) {
  const map = document.createElement('button');
  map.type = 'button';
  map.className = 'shop-map';
  map.dataset.shop = 'floor';
  map.setAttribute('aria-haspopup', 'dialog');
  map.title = t.expandMap;
  map.innerHTML = `<img src="${planImage}" width="2400" height="1440" alt="" draggable="false">
    ${cameras.map(c => `<span class="map-point" data-scene="${c.scene}" style="${c.position}"></span>`).join('')}
    <span class="map-position"></span><span class="map-expand">${icon('expandMap')}</span>`;
  const position = map.querySelector('.map-position');
  const cone = document.createElement('span');
  cone.className = 'map-cone';
  controls.append(map);
  let camera;
  let previous;
  function update() {
    const scene = viewer.get('xml.scene');
    if (camera?.scene !== scene) {
      const next = cameras.find(c => c.scene === scene);
      if (!next) return;
      camera = next;
      map.querySelector(`[data-scene="${scene}"]`).append(cone);
      position.textContent = scene.toUpperCase();
      map.setAttribute('aria-label', `${t.expandMap} · ${t.current} · ${position.textContent} · ${sceneLabel(viewer, scene)}`);
    }
    if (!camera) return;
    const style = direction(viewer, camera.heading);
    if (style === previous) return;
    cone.style.cssText = style;
    previous = style;
  }
  const events = viewer.get('events');
  const changes = ['onnewscene', 'onviewchanged', 'onresize'];
  for (const event of changes) events.addListener(event, update);
  update();
  return () => {
    for (const event of changes) events.removeListener(event, update);
    map.remove();
  };
}

export function renderPlan({ viewer, t, sceneSelect, icon, html }) {
  const current = viewer.get('xml.scene');
  const markers = cameras.map(({ scene, num, position, heading }) => {
    const label = sceneLabel(viewer, scene);
    const cone = current === scene
      ? `<span class="shop-cone" aria-hidden="true" style="${direction(viewer, heading)}"></span>` : '';
    return `<button type="button" data-shop="move" data-scene="${scene}" aria-current="${current === scene}"
      title="${html(label)}" aria-label="${t.viewpoint} ${num} · ${html(label)}"
      style="${position}">${cone}<span>${num}</span></button>`;
  });
  return `<div class="shop-floor">
      <img src="${planImage}" width="2400" height="1440" alt="${html(t.floorImage)}" draggable="false">
      ${markers.join('')}
    </div>
    <p class="shop-here">${icon('locate')}${t.current} · ${current.toUpperCase()} · ${html(sceneLabel(viewer, current))}</p>
    <div class="shop-stops">${[...sceneSelect.options].filter(o => o.dataset.scene && !o.hidden).map(o =>
      `<button type="button" data-shop="move" data-scene="${o.dataset.scene}"><span>${o.dataset.scene.toUpperCase()}</span>${html(o.textContent)}${icon('next')}</button>`
    ).join('')}</div>`;
}

// The sheet can stay open while the last camera easing finishes.
const tour = document.querySelector('[data-tour]');
let unbind;
tour.addEventListener('store-plan-open', () => {
  unbind?.();
  const viewer = document.getElementById('virtualshop-krpano');
  const cone = tour.querySelector('.shop-cone');
  if (!cone) return;
  const { heading } = cameras.find(c => c.scene === viewer.get('xml.scene'));
  const events = viewer.get('events');
  const sheet = cone.closest('dialog');
  const update = () => {
    if (!cone.isConnected || !sheet.open) return unbind?.();
    cone.style.cssText = direction(viewer, heading);
  };
  unbind = () => {
    events.removeListener('onviewchanged', update);
    sheet.removeEventListener('close', unbind);
    unbind = undefined;
  };
  sheet.addEventListener('close', unbind);
  events.addListener('onviewchanged', update);
});
tour.addEventListener('store-reset', () => unbind?.());
