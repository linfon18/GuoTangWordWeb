export function setupGuideTransition(panel, enabled) {
  const scene = panel.closest('.guide-content');
  const timing = { duration: 310, easing: 'cubic-bezier(.2,.6,.25,1)' };
  const leaving = new Set();
  const listeners = new AbortController();
  let current;

  const bounds = node => {
    const rect = node.getBoundingClientRect();
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  };
  const layoutBounds = node => {
    const rect = bounds(node);
    const style = getComputedStyle(node);
    const matrix = new DOMMatrixReadOnly(style.transform === 'none' ? undefined : style.transform);
    const scales = !style.scale || style.scale === 'none' ? [1, 1] : style.scale.split(' ').map(Number);
    const x = (scales[0] || 1) * matrix.a, y = (scales[1] || scales[0] || 1) * matrix.d;
    const origin = style.transformOrigin.split(' ').map(parseFloat);
    return {
      left: rect.left + origin[0] * (x - 1) - matrix.e * (scales[0] || 1),
      top: rect.top + origin[1] * (y - 1) - matrix.f * (scales[1] || scales[0] || 1),
      width: rect.width / Math.abs(x), height: rect.height / Math.abs(y)
    };
  };
  const restore = () => {
    const running = current;
    if (!running) return;
    current = undefined;
    running.animations.forEach(animation => animation.cancel());
    panel.style.cssText = running.style;
    scene.style.cssText = running.sceneStyle;
    for (const item of running.children) item.node.style.cssText = item.style;
    running.slot.remove();
  };
  const discard = snapshot => {
    if (!leaving.delete(snapshot)) return;
    snapshot.animations.forEach(animation => animation.cancel());
    snapshot.retire?.();
    snapshot.layer.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
    for (const canvas of snapshot.layer.querySelectorAll('canvas')) canvas.width = canvas.height = 0;
    for (const image of snapshot.layer.querySelectorAll('img')) image.removeAttribute('src');
    snapshot.layer.remove();
  };
  const settle = () => {
    restore();
    for (const snapshot of leaving) discard(snapshot);
  };
  const hidden = () => { if (document.hidden) settle(); };
  document.addEventListener('visibilitychange', hidden, { signal: listeners.signal });
  window.addEventListener('pagehide', settle, { signal: listeners.signal });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  reduced.addEventListener('change', () => { if (reduced.matches) settle(); }, { signal: listeners.signal });

  function capture(retire) {
    if (!enabled() || document.hidden || !panel.isConnected || !panel.offsetWidth || !panel.offsetHeight) {
      settle();
      retire?.();
      return null;
    }
    const from = layoutBounds(panel);
    const origin = bounds(scene);
    const children = [...panel.children].map(node => ({
      node, rect: layoutBounds(node), opacity: getComputedStyle(node).opacity
    }));
    restore();
    const layer = document.createElement('div');
    layer.className = 'guide-demo-outgoing';
    layer.inert = true;
    layer.setAttribute('aria-hidden', 'true');
    for (const item of children) {
      const { node, rect, opacity } = item;
      node.removeAttribute('id');
      for (const child of node.querySelectorAll('[id]')) child.removeAttribute('id');
      Object.assign(node.style, {
        position: 'absolute', margin: '0', left: `${rect.left - origin.left}px`,
        top: `${rect.top - origin.top}px`, width: `${rect.width}px`, height: `${rect.height}px`,
        opacity
      });
      layer.append(node);
    }
    scene.append(layer);
    const snapshot = { from, scene: origin, layer, children, retire, animations: [] };
    leaving.add(snapshot);
    return snapshot;
  }

  function play(snapshot) {
    if (!snapshot || !leaving.has(snapshot)) return;
    if (!enabled() || document.hidden || !panel.isConnected) {
      discard(snapshot);
      return;
    }
    const visual = bounds(panel);
    const to = layoutBounds(panel);
    const origin = bounds(scene);
    const style = panel.style.cssText;
    const sceneStyle = scene.style.cssText;
    const children = [...panel.children].map(node => ({
      node, rect: bounds(node), opacity: getComputedStyle(node).opacity, style: node.style.cssText
    }));
    const slot = document.createElement('div');
    slot.className = 'guide-demo-slot';
    slot.setAttribute('aria-hidden', 'true');
    Object.assign(slot.style, { width: `${to.width}px`, height: `${to.height}px`, flex: 'none', margin: 'auto' });
    panel.before(slot);
    Object.assign(panel.style, {
      position: 'absolute', margin: '0', left: `${to.left - origin.left}px`,
      top: `${to.top - origin.top}px`, width: `${to.width}px`, height: `${to.height}px`,
      minHeight: '0', overflow: 'hidden'
    });
    // ChangeBounds keeps the final child layout while the parent's edges move.
    for (const { node, rect } of children) Object.assign(node.style, {
      position: 'absolute', margin: '0', left: `${rect.left - visual.left}px`, top: `${rect.top - visual.top}px`,
      width: `${rect.width}px`, height: `${rect.height}px`
    });
    const from = snapshot.from;
    const animations = [panel.animate([
      { left: `${from.left - snapshot.scene.left}px`, top: `${from.top - snapshot.scene.top}px`,
        width: `${from.width}px`, height: `${from.height}px` },
      { left: `${to.left - origin.left}px`, top: `${to.top - origin.top}px`,
        width: `${to.width}px`, height: `${to.height}px` }
    ], timing)];
    if (snapshot.scene.height !== origin.height) {
      Object.assign(scene.style, { height: `${origin.height}px`, minHeight: '0', clipPath: 'inset(0)' });
      animations.push(scene.animate([
        { height: `${snapshot.scene.height}px` }, { height: `${origin.height}px` }
      ], timing));
    }
    for (const { node, opacity } of children) {
      animations.push(node.animate([{ opacity: 0 }, { opacity }], timing));
    }
    for (const { node, opacity } of snapshot.children) {
      snapshot.animations.push(node.animate([{ opacity }, { opacity: 0 }], { ...timing, fill: 'forwards' }));
    }
    const running = { style, sceneStyle, children, slot, animations };
    current = running;
    Promise.all(animations.map(animation => animation.finished)).then(() => {
      if (current === running) restore();
    }, () => {});
    Promise.all(snapshot.animations.map(animation => animation.finished)).then(() => discard(snapshot), () => {});
  }

  return {
    capture, play, settle,
    destroy() { settle(); listeners.abort(); }
  };
}
