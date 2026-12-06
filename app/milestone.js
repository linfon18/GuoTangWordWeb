import { save, state } from './store.js';
import { playCue } from './sound.js';

const colors = ['#ffb725', '#ff674e', '#30b8d6', '#f6e2a0', '#50c9ab'];
let cleanup;

export function clearMilestone() {
  cleanup?.();
  cleanup = undefined;
}

export function showMilestone(lesson) {
  if (!lesson?.earnedFestival || lesson.festivalPlayed || lesson.celebrated) return;
  lesson.festivalPlayed = true;
  if (lesson.finishedOn) lesson.celebrated = true;
  else delete lesson.earnedFestival;
  save();
  clearMilestone();
  playCue('milestone-25');

  const notice = document.createElement('div');
  notice.className = 'study-milestone';
  notice.setAttribute('role', 'status');
  document.body.append(notice);
  notice.textContent = '25 个词，达成！';
  const reduce = state.settings.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const timer = setTimeout(clearMilestone, reduce ? 2200 : 2600);
  let stopConfetti;
  cleanup = () => {
    clearTimeout(timer);
    stopConfetti?.();
    notice.remove();
  };
  if (!reduce) stopConfetti = confetti();
}

export function confetti(parent = document.body) {
  if (typeof Animation !== 'function' || typeof KeyframeEffect !== 'function') return;
  const canvas = document.createElement('canvas');
  canvas.className = 'study-confetti';
  canvas.setAttribute('aria-hidden', 'true');
  const context = canvas.getContext('2d');
  if (!context) return;
  parent.append(canvas);

  const strips = Array.from({ length: 65 }, () => Array.from({ length: 5 }, Math.random));
  const timing = new Animation(new KeyframeEffect(null, [], {
    duration: 1650, easing: 'cubic-bezier(.25,.12,.25,1)'
  }), document.timeline);
  timing.play();
  let frame = requestAnimationFrame(draw);
  function stop() {
    cancelAnimationFrame(frame);
    timing.cancel();
    canvas.remove();
    canvas.width = canvas.height = 0;
  }
  function draw() {
    if (timing.playState === 'finished' || !canvas.isConnected) return stop();
    const { clientWidth: width, clientHeight: height } = canvas;
    const scale = Math.min(2, devicePixelRatio || 1);
    const pixelWidth = Math.round(width * scale);
    const pixelHeight = Math.round(height * scale);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, width, height);
    const size = Math.min(1, width / 240, height / 240);
    const progress = timing.effect.getComputedTiming().progress || 0;
    for (const [index, [reach, thickness, lift, rotation, delay]] of strips.entries()) {
      const t = (progress - delay * .18) / .82;
      if (t <= 0 || t >= 1) continue;
      const direction = index % 2 ? -1 : 1;
      const x = width * ((direction === 1 ? -.03 : 1.03) + direction * t * (reach * .55 + .38));
      const y = height * (.7 - thickness * .1 - (lift + 1.2) * t + 1.8 * t * t);
      context.save();
      context.translate(x, y);
      context.rotate((rotation * 360 + 480 * t * direction) * Math.PI / 180);
      context.fillStyle = colors[index % colors.length];
      context.globalAlpha = Math.min(1, (1 - t) * 4);
      context.beginPath();
      if (index % 4) {
        const halfWidth = (thickness + 1.5) * size;
        if (context.roundRect) context.roundRect(-halfWidth, -5 * size, 2 * halfWidth, 10 * size, 1.3 * size);
        else context.rect(-halfWidth, -5 * size, 2 * halfWidth, 10 * size);
      } else {
        const tip = 5 * size;
        context.moveTo(0, -tip);
        context.quadraticCurveTo(0, 0, tip, 0);
        context.quadraticCurveTo(0, 0, 0, tip);
        context.quadraticCurveTo(0, 0, -tip, 0);
        context.quadraticCurveTo(0, 0, 0, -tip);
      }
      context.fill();
      context.restore();
    }
    frame = requestAnimationFrame(draw);
  }
  return stop;
}
