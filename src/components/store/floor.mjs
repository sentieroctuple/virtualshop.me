// CAMERA 01–13 in the original Fashion Store scene, in millimetres (X, Y).
// Orthographic camera looks down, with +X up and -Y right. Last column is
// each panorama's zero heading on the map (sources/fashion-store-releve.md).
const cameras = [
  [13648, 26134.2, 0], [21344.8, 26554.9, 180], [17170.2, 28663.8, 0],
  [20522.3, 29715.6, 180], [18210.8, 31342.8, 0], [17428.2, 34208.1, 90],
  [19843.6, 35576.7, 90], [17621.3, 22432.1, -90], [21904.7, 22594.5, 180],
  [22252.4, 19739.5, 180], [21822.5, 15458, -90], [19819.4, 14758.1, -90],
  [16829.6, 17832.6, -90],
];
const bounds = { x: 18250, y: 24900, width: 29800, height: 17880 };

function direction(viewer, heading) {
  const angle = heading + viewer.get('view.hlookat');
  const arc = viewer.get('view.hfov');
  return `--heading:${angle}deg;--arc:${arc}deg`;
}

export function renderPlan({ viewer, t, sceneSelect, icon, html }) {
  const current = viewer.get('xml.scene');
  const markers = cameras.map(([x, y, heading], i) => {
    const num = String(i + 1).padStart(2, '0');
    const scene = 'p' + num;
    const left = 50 + 100 * (bounds.y - y) / bounds.width;
    const top = 50 + 100 * (bounds.x - x) / bounds.height;
    const label = viewer.get(`scene[${scene}].label_${document.documentElement.lang}`);
    const cone = current === scene
      ? `<span class="shop-cone" aria-hidden="true" style="${direction(viewer, heading)}"></span>` : '';
    return `<button type="button" data-shop="move" data-scene="${scene}" aria-current="${current === scene}"
      title="${html(label)}" aria-label="${t.viewpoint} ${num} · ${html(label)}"
      style="left:${left}%;top:${top}%">${cone}<span>${num}</span></button>`;
  });
  return `<div class="shop-floor">
      <img src="/tour/fashion-store.webp" width="2400" height="1440" alt="${html(t.floorImage)}" draggable="false">
      ${markers.join('')}
    </div>
    <p class="shop-here">${icon('locate')}${t.current} · ${current.toUpperCase()} · ${html(viewer.get(`scene[${current}].label_${document.documentElement.lang}`))}</p>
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
  const heading = cameras[Number(viewer.get('xml.scene').slice(1)) - 1][2];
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
