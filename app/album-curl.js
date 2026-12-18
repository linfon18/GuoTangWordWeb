const strips = 96;
const float = Math.fround;

function paintPaper(context, edition, ink, width, height) {
  const horizontal = y => { context.moveTo(0, y); context.lineTo(width, y); };
  const vertical = x => { context.moveTo(x, 0); context.lineTo(x, height); };
  context.save();
  context.strokeStyle = ink;
  context.globalAlpha = 33 / 255;
  context.lineWidth = .68;
  context.beginPath();
  if (edition === 'primary') {
    for (let y = 22; y < height; y += 56) {
      for (let offset = 0; offset < 32; offset += 8) horizontal(y + offset);
    }
  } else if (['junior', 'cet6', 'ielts'].includes(edition)) {
    for (let offset = 0; offset < 70; offset += 10) {
      context.moveTo(.62 * width + offset, 0);
      context.bezierCurveTo(.51 * width + offset, .17 * height, .85 * width, .10 * height + offset, width, .23 * height + offset);
      context.moveTo(0, .77 * height + offset);
      context.quadraticCurveTo(.28 * width - offset, .78 * height + offset, .43 * width - offset, height);
    }
  } else if (['postgrad', 'tem8', 'senior'].includes(edition)) {
    for (let y = 18; y < height; y += 17) horizontal(y);
    vertical(16);
  } else {
    for (let y = 8; y < height; y += 14) horizontal(y);
    for (let x = 8; x < width; x += 14) vertical(x);
  }
  context.stroke();
  if (edition === 'primary') {
    context.beginPath();
    vertical(19);
    context.globalAlpha = 1;
    context.strokeStyle = '#d84e422b';
    context.lineWidth = 1;
    context.stroke();
  }
  context.beginPath();
  context.moveTo(.12 * width, .42 * height);
  context.bezierCurveTo(.25 * width, .82 * height, .63 * width, .20 * height, .72 * width, .55 * height);
  context.quadraticCurveTo(.81 * width, .72 * height, .93 * width, .72 * height);
  context.strokeStyle = ink;
  context.globalAlpha = 71 / 255;
  context.lineWidth = 1.4;
  context.setLineDash([2, 5]);
  context.stroke();
  context.restore();
}

export function drawAlbumPaper(inner) {
  const canvas = inner.querySelector('.album-paper');
  const width = inner.clientWidth;
  const height = inner.clientHeight;
  if (!width || !height) return;
  const ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const context = canvas.getContext('2d');
  if (!context) return;
  context.scale(canvas.width / width, canvas.height / height);
  paintPaper(context, inner.parentElement.dataset.edition, getComputedStyle(inner).color, width, height);
}

function project(x, fold, radius) {
  const distance = float(x - fold);
  if (distance <= 0) return x;
  if (distance > Math.PI * radius) return float(fold - float(distance - float(float(Math.PI) * radius)));
  return float(fold + float(radius * float(Math.sin(float(distance / radius)))));
}

function paintCurl(context, bitmap, progress, forwards, width, height) {
  const curl = forwards ? float(progress) : float(1 - float(progress));
  if (curl >= float(.9999)) return;
  // Match AlbumPager's float operations in the physical pixel coordinate system.
  const radius = float(width * float(float(float(Math.sin(curl * Math.PI)) * float(.13)) + float(.035)));
  const fold = float(width - float(float(float(float(3.3) * radius) + width) * curl));
  const shadowX = float(fold + radius);
  if (curl > float(.005) && shadowX > 0 && shadowX < width) {
    const end = float(shadowX + float(float(.9) * radius));
    const shadow = context.createLinearGradient(shadowX, 0, end, 0);
    shadow.addColorStop(0, '#0e0e1474');
    shadow.addColorStop(1, '#0000');
    context.fillStyle = shadow;
    context.fillRect(shadowX, 0, end - shadowX, height);
  }

  const strip = float(width / strips);
  for (let i = 0; i < strips; i++) {
    const startX = float(i * strip), endX = float((i + 1) * strip);
    const middle = float(float(startX + endX) * .5);
    const angle = Math.max(0, Math.min(float(Math.PI), float(float(middle - fold) / radius)));
    const left = project(startX, fold, radius), right = project(endX, fold, radius);
    if (Math.max(left, right) < 0) continue;
    const lift = float(float(float(Math.sin(angle)) * height) * float(.009));
    const x = Math.min(left, right), y = float(-lift);
    const w = float(Math.max(left, right) + float(.7)) - x;
    const h = float(height + float(lift * float(.55))) - y;
    if (angle < Math.PI / 2) {
      const start = Math.round(float(float(i * bitmap.width) / strips));
      const end = Math.round(float(float((i + 1) * bitmap.width) / strips));
      if (end > start) context.drawImage(bitmap, start, 0, end - start, bitmap.height, x, y, w, h);
      if (angle > 0) {
        context.fillStyle = `rgb(0 0 0 / ${Math.trunc(Math.sin(angle) * 28) / 255})`;
        context.fillRect(x, y, w, h);
      }
    } else {
      const tone = Math.trunc(Math.abs(Math.cos(angle)) * 37 + 207);
      context.fillStyle = `rgb(${tone} ${tone - 5} ${tone - 16})`;
      context.fillRect(x, y, w, h);
    }
  }
}

function paintText(context, element, origin) {
  const text = element.firstChild;
  if (text?.nodeType !== Node.TEXT_NODE || !text.length) return;
  const style = getComputedStyle(element);
  context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  context.fillStyle = style.color;
  context.textBaseline = 'alphabetic';
  const range = document.createRange();
  const lines = [];
  let start = 0;
  for (const char of text.data) {
    const end = start + char.length;
    range.setStart(text, start);
    range.setEnd(text, end);
    const rect = range.getBoundingClientRect();
    const last = lines.at(-1);
    if (last && Math.abs(last.top - rect.top) < 1) last.text += char;
    else lines.push({ text: char, top: rect.top, left: rect.left, height: rect.height });
    start = end;
  }
  const { fontBoundingBoxAscent, fontBoundingBoxDescent } = context.measureText('Ag');
  const baseline = (line, size) => Number.isFinite(fontBoundingBoxAscent + fontBoundingBoxDescent)
    ? (line.height + fontBoundingBoxAscent - fontBoundingBoxDescent) / 2 : size * .85;
  for (const line of lines) {
    context.fillText(line.text, line.left - origin.left, line.top - origin.top + baseline(line, parseFloat(style.fontSize)));
  }
}

function paintPhoto(context, photo, origin, ink) {
  const style = getComputedStyle(photo);
  const rect = photo.getBoundingClientRect();
  const width = parseFloat(style.width);
  const height = parseFloat(style.height);
  const padding = parseFloat(style.paddingLeft);
  const angle = parseFloat(style.getPropertyValue('--photo-angle'));
  context.save();
  context.translate(rect.left + rect.width / 2 - origin.left, rect.top + rect.height / 2 - origin.top);
  context.rotate(angle * Math.PI / 180);
  context.shadowColor = '#0003';
  context.shadowBlur = 4;
  context.shadowOffsetY = 2;
  context.fillStyle = '#fff';
  context.fillRect(-width / 2, -height / 2, width, height);
  context.shadowColor = 'transparent';
  const picture = photo.querySelector('img');
  if (picture?.complete && picture.naturalWidth) {
    const scale = Math.min((width - 2 * padding) / picture.naturalWidth, (height - 2 * padding) / picture.naturalHeight);
    const w = picture.naturalWidth * scale;
    const h = picture.naturalHeight * scale;
    context.filter = getComputedStyle(picture).filter;
    context.drawImage(picture, -w / 2, -h / 2, w, h);
    context.filter = 'none';
  }
  if (photo.matches('button')) {
    context.translate(0, -height / 2 - 1);
    context.rotate(5 * Math.PI / 180);
    context.globalAlpha = 207 / 255;
    context.fillStyle = ink;
    context.fillRect(-21.5, -4, 43, 8);
    context.globalAlpha = 1;
    context.beginPath();
    context.rect(-21.5, -4, 43, 8);
    context.clip();
    context.beginPath();
    for (let x = -29; x < 26; x += 7) {
      context.moveTo(x, -4);
      context.lineTo(x + 8, 4);
    }
    context.lineWidth = 2;
    context.strokeStyle = '#ffffff80';
    context.stroke();
  }
  context.restore();
}

function snapshot(sheet, bitmap, width, height) {
  const unit = devicePixelRatio || 1;
  const nativeWidth = Math.round(width * unit), nativeHeight = Math.round(height * unit);
  const scale = Math.min(1, float(1100 / Math.max(nativeWidth, nativeHeight)));
  bitmap.width = Math.max(1, Math.round(float(nativeWidth * scale)));
  bitmap.height = Math.max(1, Math.round(float(nativeHeight * scale)));
  const context = bitmap.getContext('2d');
  context.scale(unit * scale, unit * scale);
  const origin = sheet.getBoundingClientRect();
  const paper = getComputedStyle(sheet);
  context.fillStyle = paper.backgroundColor;
  context.fillRect(0, 0, width, height);
  context.save();
  context.translate(0, -sheet.scrollTop);
  paintPaper(context, sheet.dataset.edition, paper.color, width, sheet.firstElementChild.clientHeight);
  context.restore();
  for (const photo of sheet.querySelectorAll('.album-photo')) paintPhoto(context, photo, origin, paper.color);
  for (const stamp of sheet.querySelectorAll('.album-caption canvas')) {
    const { left, top, width, height } = stamp.getBoundingClientRect();
    const size = Math.min(width, height);
    context.drawImage(stamp, left - origin.left + (width - size) / 2, top - origin.top + (height - size) / 2, size, size);
  }
  for (const element of sheet.querySelectorAll('.album-sheet-index, .album-caption :is(strong, h2, small), .album-empty')) {
    paintText(context, element, origin);
  }
}

export function createAlbumCurl(pager, sheet, forwards) {
  const surface = document.createElement('canvas');
  const context = surface.getContext('2d');
  if (!context) return null;
  const bitmap = document.createElement('canvas');
  surface.className = 'album-curl';
  surface.setAttribute('aria-hidden', 'true');
  pager.append(surface);
  sheet.classList.add('album-leaf-curling');
  let width = 0;
  let height = 0;
  let progress = 0;
  let dirty = true;
  let density = 0;

  function render(value) {
    progress = value;
    const nextWidth = pager.clientWidth;
    const nextHeight = pager.clientHeight;
    const nextDensity = devicePixelRatio || 1;
    if (!nextWidth || !nextHeight) return;
    if (dirty || width !== nextWidth || height !== nextHeight || density !== nextDensity) {
      width = nextWidth;
      height = nextHeight;
      density = nextDensity;
      snapshot(sheet, bitmap, width, height);
      // The APK limits its snapshot, while painting the curl at the view's full resolution.
      surface.width = Math.max(1, Math.round(width * density));
      surface.height = Math.max(1, Math.round(height * density));
      dirty = false;
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, surface.width, surface.height);
    paintCurl(context, bitmap, value, forwards, surface.width, surface.height);
  }

  const refresh = () => {
    dirty = true;
    render(progress);
  };
  sheet.addEventListener('album-content', refresh);
  sheet.addEventListener('load', refresh, true);
  sheet.addEventListener('scroll', refresh);
  return {
    render,
    stop() {
      sheet.removeEventListener('album-content', refresh);
      sheet.removeEventListener('load', refresh, true);
      sheet.removeEventListener('scroll', refresh);
      sheet.classList.remove('album-leaf-curling');
      surface.remove();
      surface.width = surface.height = bitmap.width = bitmap.height = 0;
    }
  };
}
