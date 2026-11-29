// Canvas drawing from the approved Yassa and Briar preview, in preview-scale
// coordinates relative to each rig's ground anchor. Phaser owns placement.
const GROUND_Y = 0;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function isYassaDrawing(yassa) {
  if (yassa.state === 'attack') return yassa.frame >= 3.2 && yassa.frame < 15.0;
  if (yassa.state === 'skill') return yassa.frame >= 3.5 && yassa.frame < 19.0;
  if (yassa.state === 'ultimate') {
    return yassa.frame >= 3.2 && yassa.frame < 16.0;
  }
  return false;
}

function drawYassaBowstringAndNockedArrow(ctx, yassa, stringVibration) {
  const bt = yassa.anchor('bowTop');
  const bb = yassa.anchor('bowBot');
  const dh = yassa.anchor('drawHand');

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (isYassaDrawing(yassa)) {
    ctx.strokeStyle = 'rgba(205, 240, 255, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(bt.x, bt.y);
    ctx.lineTo(dh.x, dh.y);
    ctx.lineTo(bb.x, bb.y);
    ctx.stroke();

    const restX = (bt.x + bb.x) * 0.5;
    const restY = (bt.y + bb.y) * 0.5;
    const ang = Math.atan2(restY - dh.y, restX - dh.x);
    const tipX = restX + Math.cos(ang) * 14;
    const tipY = restY + Math.sin(ang) * 14;

    const isHeavy = yassa.state === 'skill';
    if (yassa.state === 'ultimate') {
      const fanAlpha = clamp((yassa.frame - 6) / 6, 0, 1);
      // Fan of 6 shimmering frost arrows nocked together before simultaneous release!
      const spreadAngles = [-0.22, -0.13, -0.04, 0.04, 0.13, 0.22];
      const len = Math.hypot(tipX - dh.x, tipY - dh.y);
      for (let i = 0; i < 6; i++) {
        const a = ang + spreadAngles[i] * fanAlpha;
        const tx = dh.x + Math.cos(a) * len;
        const ty = dh.y + Math.sin(a) * len;
        drawCryoArrow(ctx, dh.x, dh.y, tx, ty, i === 2 || i === 3 ? 0.96 : 0.78 * fanAlpha, false);
      }
    } else {
      drawCryoArrow(ctx, dh.x, dh.y, tipX, tipY, 0.96, isHeavy);
    }

    // Subtle charge glow at arrowhead during Shatter Arrow hold (f=10..19)
    if (yassa.state === 'skill' && yassa.frame >= 10) {
      const charge = clamp((yassa.frame - 10) / 8, 0, 1);
      const r = 6 + charge * 9;
      const g = ctx.createRadialGradient(tipX, tipY, 1, tipX, tipY, r);
      g.addColorStop(0, `rgba(220, 252, 255, ${0.55 * charge})`);
      g.addColorStop(1, 'rgba(86, 204, 242, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(tipX, tipY, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const midX = (bt.x + bb.x) * 0.5;
    const midY = (bt.y + bb.y) * 0.5;
    const vibOffset = stringVibration > 0.01 ? Math.sin(stringVibration * 32) * stringVibration * 4.5 : 0;
    ctx.strokeStyle = 'rgba(185, 224, 246, 0.55)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(bt.x, bt.y);
    if (Math.abs(vibOffset) > 0.1) {
      ctx.quadraticCurveTo(midX + vibOffset, midY, bb.x, bb.y);
    } else {
      ctx.lineTo(bb.x, bb.y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawCryoArrow(ctx, x0, y0, x1, y1, alpha, heavy = false) {
  const ang = Math.atan2(y1 - y0, x1 - x0);
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = heavy ? 'rgba(110, 232, 255, 0.52)' : 'rgba(86, 204, 242, 0.36)';
  ctx.lineWidth = heavy ? 5.6 : 4.0;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();

  ctx.strokeStyle = '#ecfbff';
  ctx.lineWidth = heavy ? 2.3 : 1.7;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();

  const hs = heavy ? 1.3 : 1.0;
  ctx.fillStyle = heavy ? '#a6f3ff' : '#7ce8ff';
  ctx.beginPath();
  ctx.moveTo(x1 + c * 6 * hs, y1 + s * 6 * hs);
  ctx.lineTo(x1 - c * 4 * hs - s * 3.5 * hs, y1 - s * 4 * hs + c * 3.5 * hs);
  ctx.lineTo(x1 - c * 2 * hs, y1 - s * 2 * hs);
  ctx.lineTo(x1 - c * 4 * hs + s * 3.5 * hs, y1 - s * 4 * hs - c * 3.5 * hs);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#9ee8ff';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(x0 + c * 4, y0 + s * 4);
  ctx.lineTo(x0 - c * 3 - s * 3, y0 - s * 3 + c * 3);
  ctx.moveTo(x0 + c * 4, y0 + s * 4);
  ctx.lineTo(x0 - c * 3 + s * 3, y0 - s * 3 - c * 3);
  ctx.stroke();
  ctx.restore();
}

function drawProjectiles(ctx, projectiles) {
  for (const p of projectiles) {
    const heavy = p.kind === 'shatter' || p.kind === 'ult_finisher';
    const len = heavy ? 46 : 38;
    const x0 = p.x - Math.cos(p.angle) * len;
    const y0 = p.y - Math.sin(p.angle) * len;
    const trailLen = heavy ? 74 : 56;
    const tx0 = p.x - Math.cos(p.angle) * trailLen;
    const ty0 = p.y - Math.sin(p.angle) * trailLen;
    const grd = ctx.createLinearGradient(tx0, ty0, p.x, p.y);
    grd.addColorStop(0, 'rgba(86, 204, 242, 0)');
    grd.addColorStop(1, heavy ? 'rgba(170, 244, 255, 0.56)' : 'rgba(140, 232, 255, 0.4)');
    ctx.save();
    ctx.strokeStyle = grd;
    ctx.lineWidth = heavy ? 4.2 : 2.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tx0, ty0);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.restore();
    drawCryoArrow(ctx, x0, y0, p.x, p.y, 1.0, heavy);
  }
}

function drawYassaFlowingIce(ctx, yassa, layer) {
  if (yassa.state !== 'ultimate') return;
  const f = yassa.frame;
  // Flows up around her body during draw (f=1..16), surges on release (f=16..20), then dissolves cleanly by f=31!
  const fadeIn = clamp((f - 0.5) / 4.5, 0, 1);
  const fadeOut = f > 19 ? clamp(1 - (f - 19) / 11.5, 0, 1) : 1;
  const alpha = fadeIn * fadeOut;
  if (alpha <= 0.01) return;

  const hurt = yassa.anchor('hurt');
  const cx = hurt.x;
  const baseY = GROUND_Y - 4;
  const topY = hurt.y - 54;
  const height = baseY - topY;
  const tFlow = f * 0.24;
  const releaseSurge = f >= 16 ? clamp(1 - (f - 16) / 6.0, 0, 1) : 0;
  const expand = 1.0 + (f > 16 ? clamp((f - 16) / 14, 0, 1) * 0.36 : 0);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft swirling cold mist at her feet (back layer)
  if (layer === 'back') {
    const mist = ctx.createRadialGradient(cx, baseY - 24, 6, cx, baseY - 36, 74 * expand);
    mist.addColorStop(0, `rgba(110, 224, 255, ${0.22 * alpha})`);
    mist.addColorStop(0.55, `rgba(74, 188, 240, ${0.11 * alpha})`);
    mist.addColorStop(1, 'rgba(74, 188, 240, 0)');
    ctx.fillStyle = mist;
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 34, 68 * expand, 78, 0, 0, Math.PI * 2);
    ctx.fill();

    // Grounded frost swirl ring under feet
    ctx.strokeStyle = `rgba(154, 236, 255, ${0.42 * alpha})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(cx, GROUND_Y + 2, (46 + Math.sin(tFlow) * 4) * expand, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 3 helical flowing ice ribbons spiraling continuously from feet -> torso -> shoulders -> bow!
  const ribbons = [
    { phase: 0.0,               radiusX: 44, speed: 1.0,  turns: 2.1, width: 5.2, tint: '126, 232, 255' },
    { phase: Math.PI * 0.68,    radiusX: 36, speed: 1.18, turns: 2.3, width: 3.8, tint: '198, 246, 255' },
    { phase: Math.PI * 1.36,    radiusX: 50, speed: 0.88, turns: 1.85,width: 3.0, tint: '86, 204, 242'  },
  ];

  const steps = 42;
  for (const r of ribbons) {
    let seg = [];
    const flushSegment = () => {
      if (seg.length < 2) { seg = []; return; }
      // Outer soft ice glow stream
      ctx.beginPath();
      ctx.moveTo(seg[0].x, seg[0].y);
      for (let k = 1; k < seg.length; k++) ctx.lineTo(seg[k].x, seg[k].y);
      ctx.strokeStyle = `rgba(${r.tint}, ${(0.28 + 0.16 * releaseSurge) * alpha})`;
      ctx.lineWidth = (r.width + 4.5) * (0.7 + 0.3 * seg[Math.floor(seg.length / 2)].env);
      ctx.stroke();

      // Crisp bright flowing ice core ribbon
      ctx.beginPath();
      ctx.moveTo(seg[0].x, seg[0].y);
      for (let k = 1; k < seg.length; k++) ctx.lineTo(seg[k].x, seg[k].y);
      ctx.strokeStyle = `rgba(232, 252, 255, ${(0.68 + 0.24 * releaseSurge) * alpha})`;
      ctx.lineWidth = Math.max(1.2, r.width * 0.42);
      ctx.stroke();
      seg = [];
    };

    for (let s = 0; s <= steps; s++) {
      const u = s / steps; // 0 = feet, 1 = above shoulders
      // Taper ribbon smoothly at bottom and top
      const env = Math.sin(u * Math.PI);
      const ang = r.phase + u * Math.PI * 2 * r.turns - tFlow * r.speed;
      const depth = Math.sin(ang); // < 0 is BEHIND Yassa, >= 0 is IN FRONT of Yassa!
      const inLayer = layer === 'back' ? depth < 0 : depth >= 0;
      if (inLayer && env > 0.08) {
        const radX = r.radiusX * (0.72 + 0.34 * Math.sin(u * Math.PI * 0.9)) * expand;
        // Slight forward sweep toward bow on release
        const x = cx + Math.cos(ang) * radX + releaseSurge * u * 18;
        const y = baseY - u * height + Math.sin(ang) * 7;
        seg.push({ x, y, env });
      } else {
        flushSegment();
      }
    }
    flushSegment();
  }

  // Flowing crystalline ice shards riding along the spiral stream!
  for (let i = 0; i < 10; i++) {
    const u = ((f * 0.055 + i * 0.19) % 1.0);
    const env = Math.sin(u * Math.PI);
    const ang = i * 1.45 + u * Math.PI * 4.0 - tFlow * 1.15;
    const depth = Math.sin(ang);
    const inLayer = layer === 'back' ? depth < 0 : depth >= 0;
    if (!inLayer || env < 0.15) continue;
    const radX = (36 + (i % 3) * 9) * expand;
    const sx = cx + Math.cos(ang) * radX + releaseSurge * u * 20;
    const sy = baseY - u * height + Math.sin(ang) * 7;
    const sz = (2.6 + (i % 3) * 1.1) * env;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ang + 0.6);
    ctx.fillStyle = `rgba(225, 251, 255, ${0.82 * env * alpha})`;
    ctx.beginPath();
    ctx.moveTo(0, -sz * 1.5);
    ctx.lineTo(sz * 0.75, 0);
    ctx.lineTo(0, sz * 1.5);
    ctx.lineTo(-sz * 0.75, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function drawBriarShieldBarrier(ctx, briar) {
  if (briar.state !== 'ultimate') return;
  const f = briar.frame;
  // Fortify ward active f=3..20, then bursts on Shield Ram f=20..26
  if (f < 3 || f > 27) return;
  const sh = briar.anchor('shield');
  const isFortify = f <= 18;
  const alpha = isFortify
    ? clamp((f - 3) / 3, 0, 1) * (0.72 + 0.18 * Math.sin(f * 0.7))
    : clamp(1 - (f - 18) / 8, 0, 1);
  if (alpha <= 0.02) return;

  ctx.save();
  // Curved glowing cyan-emerald rune ward hugging the front of Briar's upright shield
  const wx = sh.x - 12;
  const wy = sh.y - 4;
  ctx.strokeStyle = `rgba(116, 242, 232, ${0.82 * alpha})`;
  ctx.lineWidth = isFortify ? 3.0 : 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(wx + 24, wy, 48, Math.PI * 0.72, Math.PI * 1.28);
  ctx.stroke();

  // Secondary outer thorn-rune ward arc
  ctx.strokeStyle = `rgba(146, 238, 146, ${0.46 * alpha})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(wx + 20, wy, 56, Math.PI * 0.76, Math.PI * 1.24);
  ctx.stroke();

  // Grounded fortify anchor ring under Briar's feet during Phase 1
  if (isFortify) {
    ctx.strokeStyle = `rgba(116, 242, 232, ${0.38 * alpha})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, GROUND_Y + 2, 54 + Math.sin(f * 0.5) * 4, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawEffects(ctx, effects) {
  for (const fx of effects) {
    const t = clamp(fx.elapsed / fx.dur, 0, 1);
    const inv = 1 - t;
    ctx.save();
    ctx.translate(fx.x, fx.y);
    if (fx.kind === 'frost' || fx.kind === 'shatter') {
      const big = fx.kind === 'shatter';
      ctx.strokeStyle = `rgba(124, 232, 255, ${inv * 0.78})`;
      ctx.lineWidth = big ? 2.4 : 1.7;
      ctx.beginPath();
      ctx.arc(0, 0, 6 + t * (big ? 34 : 22), 0, Math.PI * 2);
      ctx.stroke();
      const count = big ? 6 : 4;
      ctx.strokeStyle = `rgba(225, 250, 255, ${inv * 0.88})`;
      ctx.lineWidth = big ? 2.0 : 1.5;
      for (let i = 0; i < count; i++) {
        const a = (i * Math.PI * 2) / count + 0.35;
        const r0 = 4 + t * 12;
        const r1 = (big ? 14 : 10) + t * (big ? 30 : 20);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
        ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.stroke();
      }
    } else if (fx.kind === 'fortify_pulse') {
      ctx.strokeStyle = `rgba(116, 242, 232, ${inv * 0.85})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 10 + t * 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(150, 240, 150, ${inv * 0.6})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 16 + t * 44, Math.PI * 0.65, Math.PI * 1.35);
      ctx.stroke();
    } else if (fx.kind === 'dust') {
      ctx.fillStyle = `rgba(180, 200, 230, ${inv * 0.35})`;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.ellipse(i * (10 + t * 18), -t * 5, 10 + t * 8, 4 + t * 3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const big = fx.kind === 'surge_finisher';
      ctx.strokeStyle = `rgba(255, 214, 140, ${inv * 0.78})`;
      ctx.lineWidth = big ? 2.6 : 2.0;
      ctx.beginPath();
      ctx.arc(0, 0, 6 + t * (big ? 32 : 22), 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(170, 245, 165, ${inv * 0.82})`;
      ctx.lineWidth = big ? 2.8 : 2.2;
      ctx.beginPath();
      ctx.arc(4, 0, 14 + t * (big ? 18 : 12), Math.PI * 0.65, Math.PI * 1.35);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawReaction(ctx, actor) {
  // Light hit pulse
  if (actor.flashAlpha > 0.01) {
    const hurt = actor.anchor('hurt');
    ctx.save();
    ctx.globalAlpha = actor.flashAlpha * 0.32;
    const radGrd = ctx.createRadialGradient(hurt.x, hurt.y, 4, hurt.x, hurt.y, 44);
    radGrd.addColorStop(0, actor.flashColor);
    radGrd.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = radGrd;
    ctx.beginPath();
    ctx.arc(hurt.x, hurt.y, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Light Stun halo above head
  if (actor.state === 'stun') {
    const top = actor.anchor('stunHalo');
    ctx.save();
    ctx.strokeStyle = 'rgba(242, 201, 76, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(top.x, top.y, 18, 5.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const a = actor.stunClock * 4.2 + (i * Math.PI * 2) / 3;
      const sx = top.x + Math.cos(a) * 18;
      const sy = top.y + Math.sin(a) * 5.5;
      ctx.fillStyle = '#ffe58f';
      ctx.beginPath();
      ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

let textureId = 0;
const pixelRatio = 2;

function makeCanvas(scene, width, height) {
  const key = 'arcane-stage2-vfx-' + ++textureId;
  const texture = scene.textures.createCanvas(key, width * pixelRatio, height * pixelRatio);
  const ctx = texture.context;
  function paint(draw) {
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    draw(ctx);
    texture.refresh();
  }
  return {key, paint};
}

function createRigLayer(scene, body, width, height, left, top, index) {
  const {key, paint} = makeCanvas(scene, width, height);
  const image = scene.add.image(0, 0, key).setOrigin(0);
  body.addAt(image, index);
  image.once('destroy', () => scene.textures.remove(key));
  return (draw, scale, mirror, x = 0, y = 0) => {
    image.setVisible(Boolean(draw));
    if (!draw) return;
    image.setPosition((left + x) * scale * mirror, (top + y) * scale)
      .setScale(scale * mirror / pixelRatio, scale / pixelRatio);
    paint(ctx => {
      ctx.translate(-left - x, -top - y);
      draw(ctx);
    });
  };
}

export function createStage2RigVfx(scene, body, family, depthScale) {
  const isYassa = family === 'yssa';
  const paintBack = isYassa && createRigLayer(scene, body, 224, 228, -112, -195, 0);
  const paintFront = createRigLayer(scene, body, 234, 228, -115, -195, body.length);
  const paintBow = isYassa && createRigLayer(scene, body, 152, 146, -76, -73, body.length - 1);
  let vibration = 0;
  let stunClock = 0;
  let flash = 0;
  let flashColor = '#fff';
  return {
    release() { vibration = 1; },
    flash(alpha, color) { flash = alpha; flashColor = color; },
    advance(dt) {
      stunClock += dt / 1000;
      vibration = Math.max(0, vibration - dt * 0.0065);
      flash = Math.max(0, flash - dt * 0.0052);
    },
    render(frame, state, anchor, mirror) {
      if (state !== 'stun') stunClock = 0;
      const actor = {frame, state, anchor, stunClock, flashAlpha: flash, flashColor};
      const ultimate = state === 'ultimate';
      if (isYassa) {
        const top = anchor('bowTop');
        const bottom = anchor('bowBot');
        paintBack(ultimate ? ctx => drawYassaFlowingIce(ctx, actor, 'back') : null, depthScale, mirror);
        paintBow(ctx => drawYassaBowstringAndNockedArrow(ctx, actor, vibration), depthScale, mirror,
          (top.x + bottom.x) / 2, (top.y + bottom.y) / 2);
      }
      if (!ultimate && state !== 'stun' && !flash) {
        paintFront(null, depthScale, mirror);
        return;
      }
      paintFront(ctx => {
        if (isYassa) drawYassaFlowingIce(ctx, actor, 'front');
        else drawBriarShieldBarrier(ctx, actor);
        drawReaction(ctx, actor);
      }, depthScale, mirror);
    },
  };
}

export function createCryoProjectile(scene, heavy) {
  const key = heavy ? 'arcane-preview-cryo-heavy' : 'arcane-preview-cryo';
  if (!scene.textures.exists(key)) {
    const texture = scene.textures.createCanvas(key, 88 * pixelRatio, 22 * pixelRatio);
    const ctx = texture.context;
    ctx.scale(pixelRatio, pixelRatio);
    drawProjectiles(ctx, [{x: 78, y: 11, angle: 0, kind: heavy ? 'shatter' : 'basic'}]);
    texture.refresh();
  }
  return scene.add.image(0, 0, key).setOrigin(78 / 88, 0.5);
}

export function createStage2Impact(scene, x, y, kind, depthScale) {
  const {key, paint} = makeCanvas(scene, 140, 140);
  const image = scene.add.image(x, y, key).setDepth(2080).setScale(depthScale / pixelRatio)
    .setName('stage2-' + kind);
  image.once('destroy', () => scene.textures.remove(key));
  const effect = {x: 70, y: 70, kind, elapsed: 0, dur: kind === 'shatter' || kind === 'surge_finisher' ? 360 : 260};
  return {image, effect, paint: () => paint(ctx => drawEffects(ctx, [effect]))};
}
