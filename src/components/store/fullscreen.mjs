// Expand the existing frame so krpano keeps the same scene, view and layers.
export function installFullscreen({ frame, controls, t, icon }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.fullscreen = '';
  controls.append(button);

  const expanded = () => document.fullscreenElement === frame || frame.classList.contains('is-expanded');
  const outside = [];
  function sync() {
    const active = expanded();
    const key = active ? 'exitFullscreen' : 'fullscreen';
    button.setAttribute('aria-pressed', String(active));
    button.setAttribute('aria-label', t[key]);
    button.title = t[key];
    button.innerHTML = icon(key) + '<span>' + t[key] + '</span>';
  }
  function expandInPage() {
    // Browsers without element fullscreen can still use the full visible viewport.
    for (let branch = frame; branch && branch !== document.body; branch = branch.parentElement) {
      for (const sibling of branch.parentElement.children) {
        if (sibling !== branch && sibling instanceof HTMLElement && !sibling.inert) {
          sibling.inert = true;
          outside.push(sibling);
        }
      }
    }
    frame.classList.add('is-expanded');
    sync();
  }
  function exit() {
    if (document.fullscreenElement === frame) {
      document.exitFullscreen().catch(sync);
    }
    frame.classList.remove('is-expanded');
    for (const element of outside) element.inert = false;
    outside.length = 0;
    sync();
  }
  async function toggle() {
    if (expanded()) return exit();
    if (!frame.requestFullscreen || !document.fullscreenEnabled) return expandInPage();
    try {
      await frame.requestFullscreen();
      if (!button.isConnected) exit();
    } catch {
      if (button.isConnected && !document.fullscreenElement) expandInPage();
    }
  }
  function onKey(event) {
    // The shop handles Escape in an open dialog first.
    if (event.key !== 'Escape' || event.defaultPrevented || !expanded()) return;
    event.preventDefault();
    exit();
  }
  button.addEventListener('click', toggle);
  document.addEventListener('fullscreenchange', sync);
  window.addEventListener('keydown', onKey, true);
  sync();
  return () => {
    document.removeEventListener('fullscreenchange', sync);
    window.removeEventListener('keydown', onKey, true);
    if (expanded()) exit();
    button.remove();
  };
}
