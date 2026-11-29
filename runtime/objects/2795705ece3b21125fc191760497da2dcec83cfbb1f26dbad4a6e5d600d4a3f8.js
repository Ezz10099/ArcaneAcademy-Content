import { project as yassa, entry as yassaEntry } from '../battle/yssa-battle-rig.js';
import { project as briar, entry as briarEntry } from '../battle/briar-guard-battle-rig.js';
import { samplePose, getPartTransforms, getAnchor } from '../battle/stage1-rig-core.js';

const sources = { yassa: [yassa, yassaEntry], briarGuard: [briar, briarEntry] };
const imageCache = new Map();
const mounted = new WeakSet();
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function loadImages(family, project) {
  if (!imageCache.has(family)) {
    const promise = Promise.all(project.art.map(part => new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = part.src;
    })));
    imageCache.set(family, promise);
    promise.catch(() => imageCache.delete(family));
  }
  return imageCache.get(family);
}

function idleBounds(project, entry) {
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (let f = 0; f <= project.durationFrames; f += 1) {
    for (const tr of getPartTransforms(project, samplePose(project, entry.states.idle.clip, f))) {
      const angle = tr.angle * Math.PI / 180, c = Math.cos(angle), s = Math.sin(angle);
      for (const x of [-tr.originX * tr.width, (1-tr.originX)*tr.width])
        for (const y of [-tr.originY*tr.height, (1-tr.originY)*tr.height]) {
          const px = tr.x + x*c - y*s, py = tr.y + x*s + y*c;
          left = Math.min(left, px); right = Math.max(right, px);
          top = Math.min(top, py); bottom = Math.max(bottom, py);
        }
    }
  }
  return {left, right, top, bottom};
}

async function mount(host) {
  const family = host.dataset.idleRig, source = sources[family];
  if (!source || mounted.has(host) || reduced()) return;
  mounted.add(host);
  const [project, entry] = source;
  try {
    const images = await loadImages(family, project);
    if (!host.isConnected || reduced()) return;
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.className = 'skeletal-idle-showcase';
    canvas.setAttribute('aria-hidden', 'true');
    const fallback = host.querySelector('img');
    const bounds = idleBounds(project, entry);
    const width = bounds.right-bounds.left, height = bounds.bottom-bounds.top;
    const pad = 12, scale = 2;
    canvas.width = Math.ceil((width+2*pad)*scale);
    canvas.height = Math.ceil((height+2*pad)*scale);
    let previous = null, frame = 0;
    function draw() {
      const pose = samplePose(project, entry.states.idle.clip, frame);
      ctx.setTransform(1,0,0,1,0,0);
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.setTransform(scale,0,0,scale,(pad-bounds.left)*scale,(pad-bounds.top)*scale);
      getPartTransforms(project, pose).forEach((tr,i) => {
        ctx.save(); ctx.translate(tr.x,tr.y); ctx.rotate(tr.angle*Math.PI/180);
        ctx.drawImage(images[i],-tr.originX*tr.width,-tr.originY*tr.height,tr.width,tr.height);
        ctx.restore();
      });
      if (family === 'yassa') {
        const a = getAnchor(project,pose,entry.anchors.bowTop), b = getAnchor(project,pose,entry.anchors.bowBot);
        ctx.strokeStyle = '#b1e7f8'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke();
      }
    }
    draw();
    host.append(canvas);
    if (fallback) fallback.style.visibility = 'hidden';
    function tick(now) {
      if (!host.isConnected) return;
      if (reduced()) {canvas.remove(); if (fallback) fallback.style.visibility = ''; mounted.delete(host); return;}
      if (!document.hidden && previous !== null && now-previous >= 1000/project.fps) {
        frame = (frame + Math.min(100,now-previous)*project.fps/1000) % project.durationFrames;
        previous = now; draw();
      } else if (previous === null || document.hidden) previous = now;
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  } catch { mounted.delete(host); /* Keep the original static artwork on decode failure. */ }
}

export function mountIdleShowcases(root) {
  for (const host of root.querySelectorAll('[data-idle-rig]')) void mount(host);
}
