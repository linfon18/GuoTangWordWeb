const width = 340;
const height = 150;

const night = {
  sky: [1450560, 5329797, 11766173], hills: 4871022, shore: 3161945, water: [4611196, 2506585],
  walls: 11051953, roofs: 6372690, beacon: 16767873, windows: 16770193, hull: 2568779, bank: 2370872
};
const day = {
  sky: [8506854, 16113056, 16769461], hills: 10337950, shore: 6720633, water: [11131606, 6269106],
  walls: 16509900, roofs: 12081220, beacon: 7445402, windows: 6127490, hull: 10116676, bank: 11371105
};

function paintHarbor(ctx, isNight, daylight) {
  const palette = isNight ? night : day;
  const monochrome = daylight === .5;
  const color = (rgb, alpha = 1) => {
    let red = (rgb >> 16) & 255;
    let green = (rgb >> 8) & 255;
    let blue = rgb & 255;
    if (monochrome) red = green = blue = Math.round(.213 * red + .715 * green + .072 * blue);
    return `rgba(${red},${green},${blue},${alpha})`;
  };
  const argb = value => color(value, (value >>> 24) / 255);
  function path(fill, draw) {
    ctx.beginPath();
    draw();
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function polygon(rgb, x, y, ...vertices) {
    path(color(rgb), () => {
      ctx.moveTo(x, y);
      for (let i = 0; i < vertices.length; i += 2) ctx.lineTo(vertices[i], vertices[i + 1]);
    });
  }
  function circle(fill, x, y, radius) {
    path(fill, () => ctx.arc(x, y, radius, 0, Math.PI * 2));
  }
  function gradient(colors, left, top, right, bottom, fillBottom = bottom) {
    const fill = ctx.createLinearGradient(left, top, right, bottom);
    colors.forEach((rgb, i) => fill.addColorStop(i / (colors.length - 1), color(rgb)));
    ctx.fillStyle = fill;
    ctx.fillRect(0, top, width, fillBottom - top);
  }

  gradient(palette.sky, 120, 0, 180, 116, height);
  if (isNight) {
    const stars = [[16, 27, 1], [92, 20, 1], [175, 29, 1], [204, 17, 2],
      [222, 37, 1], [277, 16, 2], [303, 35, 1], [322, 13, 1]];
    stars.forEach(([x, y, radius]) => circle(argb(-536870913), x, y, radius));
    path(color(16774335), () => {
      ctx.moveTo(255, 17);
      ctx.quadraticCurveTo(245, 31, 261, 36);
      ctx.bezierCurveTo(238, 49, 233, 19, 255, 17);
    });
  } else {
    circle(argb(822083583), 78, 29, 19);
    circle(color(16773807), 78, 29, 13);
    for (const [x, y, scale] of [[24, 27, 1], [115, 18, .68], [277, 32, .83]]) {
      ctx.save();
      ctx.translate(x + (daylight - .5) * 16, y);
      ctx.scale(scale, scale);
      path(argb(-989855745), () => {
        ctx.moveTo(0, 8);
        ctx.bezierCurveTo(-2, 2, 7, -1, 13, 3);
        ctx.bezierCurveTo(18, -9, 28, -6, 31, 5);
        ctx.quadraticCurveTo(40, 3, 39, 10);
      });
      ctx.restore();
    }
  }

  path(color(palette.hills), () => {
    ctx.moveTo(0, 73);
    ctx.quadraticCurveTo(48, 50, 110, 78);
    ctx.quadraticCurveTo(165, 46, 216, 60);
    ctx.quadraticCurveTo(276, 75, 340, 50);
    ctx.lineTo(340, 150);
    ctx.lineTo(0, 150);
  });
  polygon(palette.shore, 0, 68, 26, 68, 65, 76, 93, 75, 141, 87, 216, 88, 256, 78, 297, 77, 340, 62, 340, 108, 0, 108);
  gradient(palette.water, 100, 89, 100, 150);
  ctx.beginPath();
  ctx.strokeStyle = argb(isNight ? 989855743 : 2013265919);
  ctx.lineWidth = .95;
  for (let i = 0; i < 21; i++) {
    const x = ((isNight ? 1 - daylight : daylight) - .5) * 5 + (i * 61) % 327;
    const y = (i * 17) % 41 + 94;
    ctx.moveTo(x, y);
    ctx.lineTo(x + 3 + i % 11, y);
  }
  ctx.stroke();

  polygon(palette.walls, 25, 71, 28, 43, 34, 43, 38, 74);
  polygon(palette.roofs, 26, 61, 36, 61, 35, 55, 27, 55);
  ctx.fillStyle = color(palette.beacon);
  ctx.fillRect(27, 38, 8, 7);
  polygon(palette.roofs, 24, 38, 31, 32, 38, 38);
  if (isNight) {
    path(argb(822077089), () => {
      ctx.moveTo(34, 40);
      ctx.lineTo(98, 32);
      ctx.lineTo(98, 47);
    });
  }
  for (const [x, y] of [[262, 72], [278, 70], [293, 67]]) {
    ctx.fillStyle = color(palette.walls);
    ctx.fillRect(x, y, 14, 9);
    polygon(palette.roofs, x - 2, y, x + 6, y - 6, x + 16, y);
    path(color(palette.windows), () => ctx.ellipse(x + 8.5, y + 4, 1.5, 2, 0, 0, Math.PI * 2));
  }

  const boat = daylight * 12 + 263;
  polygon(palette.hull, boat - 12, 110, boat + 14, 110, boat + 9, 114, boat - 8, 114);
  ctx.beginPath();
  ctx.strokeStyle = color(palette.hull);
  ctx.moveTo(boat, 109);
  ctx.lineTo(boat, 90);
  ctx.stroke();
  polygon(palette.walls, boat - 1, 91, boat - 1, 108, boat - 11, 108);
  polygon(palette.roofs, boat + 2, 97, boat + 2, 108, boat + 9, 108);
  path(color(palette.bank), () => {
    ctx.moveTo(0, 138);
    ctx.quadraticCurveTo(174, 130, 340, 137);
    ctx.lineTo(340, 150);
    ctx.lineTo(0, 150);
  });
}

export function drawHarbor(canvas, theme) {
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;
  const daylight = theme === 'light' ? 1 : theme === 'dark' ? 0 : .5;
  ctx.save();
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  if (daylight < 1) paintHarbor(ctx, true, daylight);
  if (daylight > 0) {
    ctx.beginPath();
    ctx.rect(0, 0, daylight * width, height);
    ctx.clip();
    paintHarbor(ctx, false, daylight);
  }
  ctx.restore();
}

export function changeHarbor(scene, theme, motion) {
  const background = scene.querySelector('canvas');
  const puppet = scene.querySelector('img');
  const previous = scene.querySelector('.harbor-previous');
  previous?.remove();
  for (const animation of puppet.getAnimations?.() || []) animation.cancel();
  if (motion && puppet.animate) {
    const old = background.cloneNode();
    old.className = 'harbor-previous';
    old.getContext('2d').drawImage(background, 0, 0);
    scene.insertBefore(old, puppet);
    const easing = 'cubic-bezier(.34,0,.18,1)';
    const fade = old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 720, easing });
    fade.finished.then(() => old.remove(), () => old.remove());
    puppet.animate([{ translate: '0 101px' }, { translate: '0 0' }], { duration: 780, easing });
  }
  scene.dataset.themeChoice = theme;
  puppet.src = `assets/Art/puppet-${{ system: 'S', light: 'G', dark: 'P' }[theme]}.webp`;
  drawHarbor(background, theme);
}
