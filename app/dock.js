import { state } from './store.js';
import { setupDockGlass } from './map-glass.js';

export function setupDock(element, portrait) {
  const tabs = [...element.querySelectorAll('a')];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let selected = -1;
  let drag;
  let suppressClick = false;
  let enabled = false;
  let glass;

  function refreshGlass() {
    glass?.stop();
    glass = enabled && portrait.matches ? setupDockGlass(element.parentElement) : undefined;
  }

  function position(value) {
    element.style.setProperty('--dock-position', value);
  }

  function track(clientX) {
    const { left, width } = element.getBoundingClientRect();
    const value = Math.max(0, Math.min(tabs.length - 1, (clientX - left) / (width / tabs.length) - .5));
    position(value);
    return value;
  }

  function endDrag() {
    if (!drag) return;
    const { tab, id, active } = drag;
    drag = undefined;
    element.removeAttribute('data-dragging');
    if (tab.hasPointerCapture(id)) tab.releasePointerCapture(id);
    if (active) position(selected);
  }

  element.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    const tab = event.target.closest('a');
    if (!tab || !element.hasAttribute('data-dock') || !portrait.matches ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    drag = { tab, id: event.pointerId, x: event.clientX, y: event.clientY, active: false };
    tab.setPointerCapture(event.pointerId);
  });
  element.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = Math.abs(event.clientX - drag.x);
    if (!drag.active && dx > 8 && dx > Math.abs(event.clientY - drag.y)) {
      drag.active = true;
      element.setAttribute('data-dragging', '');
    }
    if (drag.active) track(event.clientX);
  });
  element.addEventListener('dragstart', event => {
    if (drag) event.preventDefault();
  });
  element.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    const target = drag.active ? Math.round(track(event.clientX)) : selected;
    suppressClick = drag.active;
    // Preserve the lifted position until the new page selects its tab.
    if (target !== selected) drag.active = false;
    endDrag();
    if (target !== selected) {
      position(target);
      tabs[target].click();
    }
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    element.addEventListener(type, event => {
      if (drag?.id === event.pointerId) endDrag();
    });
  }
  element.addEventListener('click', event => {
    if (suppressClick && event.detail > 0) {
      suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
    }
  }, true);
  portrait.addEventListener('change', () => {
    endDrag();
    refreshGlass();
  });
  window.addEventListener('pagehide', () => {
    endDrag();
    glass?.stop();
    glass = undefined;
  });
  window.addEventListener('pageshow', refreshGlass);

  return (index, visible) => {
    endDrag();
    enabled = visible;
    element.toggleAttribute('data-dock', enabled);
    refreshGlass();
    element.toggleAttribute('data-dock-motion', !state.settings.reduceMotion && !reducedMotion.matches);
    tabs.forEach((tab, i) => {
      if (i === index) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    });
    selected = index;
    position(index);
  };
}
