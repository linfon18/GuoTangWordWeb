export function createBookBackdrop(paint, title, unit, dark) {
  const layer = document.createElement('div');
  layer.className = 'book-backdrop';
  Object.assign(layer.style, { position: 'absolute', inset: '0' });
  const solid = document.createElement('div');
  Object.assign(solid.style, { position: 'absolute', left: '0', top: '0', transformOrigin: '0 0' });
  const patch = document.createElement('canvas');
  const tiles = Array.from({ length: 5 }, () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    Object.assign(canvas.style, { position: 'absolute', left: '0', top: '0', transformOrigin: '0 0' });
    return canvas;
  });
  layer.append(solid, ...tiles);
  paint.insertBefore(layer, paint.lastChild);
  const pixels = title.getContext('2d').getImageData(0, 0, title.width, title.height).data;
  const fill = [...pixels.subarray(0, 3)];
  solid.style.background = `rgb(${fill.join(',')})`;
  const ink = [title.width, title.height, 0, 0];
  // Keep every nonuniform interior pixel; the four outer tiles include the frame.
  for (let y = 18; y < title.height - 18; y++) for (let x = 18; x < title.width - 18; x++) {
    const i = (y * title.width + x) * 4;
    if (fill.some((value, c) => value !== pixels[i + c])) {
      ink[0] = Math.min(ink[0], x - 2); ink[1] = Math.min(ink[1], y - 2);
      ink[2] = Math.max(ink[2], x + 3); ink[3] = Math.max(ink[3], y + 3);
    }
  }
  const color = argb => {
    const hex = (argb >>> 0).toString(16).padStart(8, '0');
    return `#${hex.slice(2)}${hex.slice(0, 2)}`;
  };
  return {
    draw(layout, shadowSigma) {
      const { x, y, width: w, height: h } = layout;
      const padding = Math.ceil(3 * shadowSigma + Math.max(Math.abs(layout.shadow[1]), Math.abs(layout.shadow[2]))) + 4;
      const edge = Math.ceil(4 * shadowSigma + 10);
      // Stretch only whole pixels from uniform strips, preserving the corner phase.
      const stretchX = Math.max(0, Math.floor(w) - (2 * edge + 1));
      const stretchY = Math.max(0, Math.floor(h) - (2 * edge + 1));
      const smallWidth = w - stretchX, smallHeight = h - stretchY;
      const left = Math.floor(x) - padding, top = Math.floor(y) - padding;
      const cw = Math.ceil(smallWidth) + padding * 2 + 3;
      const ch = Math.ceil(smallHeight) + padding * 2 + 5;
      if (patch.width !== cw) patch.width = cw;
      if (patch.height !== ch) patch.height = ch;
      const context = patch.getContext('2d');
      context.clearRect(0, 0, cw, ch);
      context.shadowColor = color(dark ? -1124073472 : 2031030296);
      context.shadowBlur = 2 * shadowSigma;
      context.shadowOffsetX = layout.shadow[1];
      context.shadowOffsetY = layout.shadow[2];
      context.fillStyle = color(dark ? -13488336 : -1186086);
      const px = x - left, py = y - top;
      context.beginPath();
      context.roundRect(px, py, smallWidth, smallHeight, 5);
      context.fill();
      context.shadowColor = 'transparent';
      context.fillStyle = color(dark ? -11713216 : -924470);
      context.beginPath();
      context.roundRect(px + 1, py + 3, smallWidth + 1, smallHeight + 1, 5);
      context.fill();
      const mx = padding + Math.min(edge, Math.floor(smallWidth / 2));
      const my = padding + Math.min(edge, Math.floor(smallHeight / 2));
      const sx = [0, mx, mx + 1, cw], sy = [0, my, my + 1, ch];
      const dx = [left, left + mx, left + mx + 1 + stretchX, left + cw + stretchX];
      const dy = [top, top + my, top + my + 1 + stretchY, top + ch + stretchY];
      const hole = [Math.ceil(x + 18 * w / title.width), Math.ceil(y + 18 * h / title.height),
        Math.floor(x + w - 18 * w / title.width), Math.floor(y + h - 18 * h / title.height)];
      Object.assign(solid.style, {
        width: `${hole[2] - hole[0]}px`, height: `${hole[3] - hole[1]}px`,
        transform: `matrix(${1 / unit},0,0,${1 / unit},${hole[0] / unit},${hole[1] / unit})`
      });
      const boxes = [
        [left, top, dx[3], hole[1]], [left, hole[3], dx[3], dy[3]],
        [left, hole[1], hole[0], hole[3]], [hole[2], hole[1], dx[3], hole[3]],
        [Math.max(hole[0], Math.floor(x + ink[0] * w / title.width)),
          Math.max(hole[1], Math.floor(y + ink[1] * h / title.height)),
          Math.min(hole[2], Math.ceil(x + ink[2] * w / title.width)),
          Math.min(hole[3], Math.ceil(y + ink[3] * h / title.height))]
      ];
      for (const [index, canvas] of tiles.entries()) {
        const [tx, ty, right, bottom] = boxes[index];
        const tw = Math.max(1, right - tx), th = Math.max(1, bottom - ty);
        if (canvas.width !== tw) canvas.width = tw;
        if (canvas.height !== th) canvas.height = th;
        Object.assign(canvas.style, {
          width: `${tw}px`, height: `${th}px`,
          transform: `matrix(${1 / unit},0,0,${1 / unit},${tx / unit},${ty / unit})`
        });
        const ctx = canvas.getContext('2d');
        ctx.setTransform(1, 0, 0, 1, -tx, -ty);
        ctx.clearRect(tx, ty, tw, th);
        if (index < 4) for (let row = 0; row < 3; row++) for (let column = 0; column < 3; column++) {
          ctx.drawImage(patch, sx[column], sy[row], sx[column + 1] - sx[column], sy[row + 1] - sy[row],
            dx[column], dy[row], dx[column + 1] - dx[column], dy[row + 1] - dy[row]);
        }
        ctx.translate(x, y);
        ctx.drawImage(title, 0, 0, w, h);
      }
    },
    stop() {
      for (const canvas of [patch, ...tiles]) canvas.width = canvas.height = 0;
      layer.remove();
    }
  };
}
