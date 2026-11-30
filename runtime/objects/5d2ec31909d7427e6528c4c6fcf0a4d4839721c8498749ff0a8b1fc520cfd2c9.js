// Arcane ribbons, portals and particles from the approved combat preview.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const smoothstep = value => {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};

export function drawEchoGatherCue(ctx, echoFront, elapsedTime) {
  let charge = 0;
  let isSurge = false;
  if (echoFront.state === 'attack') {
    const f = echoFront.frame;
    if (f >= 3 && f <= 14.3) charge = f < 11 ? smoothstep((f - 3) / 8) : 1 - (f - 11) / 3.5 * 0.15;
  } else if (echoFront.state === 'surge') {
    isSurge = true;
    const f = echoFront.frame;
    if (f >= 3 && f <= 12.3) charge = smoothstep((f - 3) / 6);
    else if (f >= 15 && f <= 23.3) charge = smoothstep((f - 15) / 5) * 1.1;
    else if (f >= 26 && f <= 35.3) charge = smoothstep((f - 26) / 6) * 1.35;
  }
  if (charge <= 0.02) return;

  const pos = echoFront.getWorldAnchor('attack');
  const r = 6 + charge * 11;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Soft radiant bloom
  const g = ctx.createRadialGradient(pos.x, pos.y, 1, pos.x, pos.y, r * 2.2);
  g.addColorStop(0, `rgba(240, 253, 255, ${clamp(0.85 * charge, 0, 0.95)})`);
  g.addColorStop(0.35, isSurge ? `rgba(167, 139, 250, ${clamp(0.55 * charge, 0, 0.75)})` : `rgba(86, 204, 242, ${clamp(0.55 * charge, 0, 0.75)})`);
  g.addColorStop(1, 'rgba(99, 102, 241, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, r * 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Rotating crystalline arcane sigil ring
  ctx.translate(pos.x, pos.y);
  ctx.rotate(elapsedTime * 5.2);
  ctx.strokeStyle = `rgba(186, 230, 253, ${clamp(0.75 * charge, 0, 0.9)})`;
  ctx.lineWidth = 1.25;
  const d = r * 0.85;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = i * (Math.PI / 2);
    const x = Math.cos(a) * d, y = Math.sin(a) * d;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();

  // Counter-rotating inner star
  ctx.rotate(-elapsedTime * 9.5);
  ctx.strokeStyle = `rgba(224, 242, 254, ${clamp(0.8 * charge, 0, 0.95)})`;
  ctx.beginPath();
  ctx.moveTo(-d * 0.55, 0); ctx.lineTo(d * 0.55, 0);
  ctx.moveTo(0, -d * 0.55); ctx.lineTo(0, d * 0.55);
  ctx.stroke();

  // Converging energy sparks pulling into claw
  for (let i = 0; i < 4; i++) {
    const pAng = i * (Math.PI / 2) + elapsedTime * 3.2;
    const dist = (1 - ((elapsedTime * 3.5 + i * 0.25) % 1)) * r * 1.9;
    ctx.fillStyle = '#e0f7ff';
    ctx.beginPath();
    ctx.arc(Math.cos(pAng) * dist, Math.sin(pAng) * dist, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawArcStunHalo(ctx, pos, timeSec) {
  ctx.save();
  ctx.translate(pos.x, pos.y - 6);
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.38)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(0, 0, 20, 6, 0, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 3; i++) {
    const ang = timeSec * 4.8 + i * (Math.PI * 2 / 3);
    const sx = Math.cos(ang) * 20;
    const sy = Math.sin(ang) * 6;
    const depth = 0.75 + 0.35 * Math.sin(ang);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(depth, depth);
    ctx.fillStyle = '#fef08a';
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 6;
    // Crisp 4-point star
    ctx.beginPath();
    ctx.moveTo(0, -4.5); ctx.lineTo(1.4, -1.4); ctx.lineTo(4.5, 0);
    ctx.lineTo(1.4, 1.4); ctx.lineTo(0, 4.5); ctx.lineTo(-1.4, 1.4);
    ctx.lineTo(-4.5, 0); ctx.lineTo(-1.4, -1.4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

export function createArcEffects(impact) {
  const particles = [];
  const effects = [];
  const projectiles = [];

  function spawnParticles(x, y, count, opts) {
    for (let i = 0; i < count; i++) {
      const ang = (opts.baseAngle || 0) + (Math.random() - 0.5) * (opts.spread || Math.PI * 2);
      const spd = (opts.minSpd || 40) + Math.random() * ((opts.maxSpd || 150) - (opts.minSpd || 40));
      particles.push({
        x: x + (Math.random() - 0.5) * (opts.jitter || 6),
        y: y + (Math.random() - 0.5) * (opts.jitter || 6),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        drag: opts.drag ?? 0.92,
        gravity: opts.gravity ?? 0,
        size: (opts.minSize || 1.6) + Math.random() * ((opts.maxSize || 4.2) - (opts.minSize || 1.6)),
        shape: opts.shape || 'shard', // 'shard' | 'spark' | 'smoke'
        color: Array.isArray(opts.color) ? opts.color[i % opts.color.length] : (opts.color || '#c4b5fd'),
        t: 0,
        dur: (opts.minDur || 0.22) + Math.random() * ((opts.maxDur || 0.45) - (opts.minDur || 0.22)),
        rot: ang
      });
    }
  }

  function spawnCrescentSlash(x, y, opts) {
    effects.push({
      type: 'crescent',
      x, y,
      radius: opts.radius || 46,
      thickness: opts.thickness || 15,
      startAng: opts.startAng ?? -1.35,
      endAng: opts.endAng ?? 0.85,
      rot: opts.rot || 0,
      outerColor: opts.outerColor || '#7c3aed',
      midColor: opts.midColor || '#c084fc',
      coreColor: opts.coreColor || '#faf5ff',
      riftLine: !!opts.riftLine,
      t: 0,
      dur: opts.dur || 0.28
    });
  }

  function spawnImpactBurst(x, y, color, coreColor, scale) {
    effects.push({
      type: 'impact_burst',
      x, y, color, coreColor: coreColor || '#ffffff', scale: scale || 1.0,
      t: 0, dur: 0.26 * (scale || 1.0)
    });
    spawnParticles(x, y, Math.round(12 * (scale || 1)), {
      minSpd: 70 * (scale || 1), maxSpd: 210 * (scale || 1),
      minSize: 2.0, maxSize: 4.8 * (scale || 1),
      color: [coreColor || '#ffffff', color, '#818cf8'],
      shape: 'shard', drag: 0.89, minDur: 0.2, maxDur: 0.42
    });
  }

  function spawnRiftPortal(x, y, scale) {
    effects.push({
      type: 'rift_portal',
      x, y, scale: scale || 1.0, t: 0, dur: 0.34
    });
    spawnParticles(x, y, 10, {
      minSpd: 25, maxSpd: 95, minSize: 1.8, maxSize: 4.0,
      color: ['#e879f9', '#a855f7', '#f5d0fe'],
      shape: 'shard', drag: 0.91, jitter: 16
    });
  }

  function spawnGroundDust(x, y, dir, intensity) {
    const n = Math.round(8 * (intensity || 1));
    spawnParticles(x, y - 2, n, {
      baseAngle: dir > 0 ? -0.35 : Math.PI + 0.35,
      spread: 1.1,
      minSpd: 28 * (intensity || 1), maxSpd: 95 * (intensity || 1),
      minSize: 4.0, maxSize: 8.5 * (intensity || 1),
      color: ['rgba(148,163,184,0.45)', 'rgba(100,116,139,0.35)'],
      shape: 'smoke', drag: 0.90, gravity: -18, minDur: 0.28, maxDur: 0.48
    });
  }

  function spawnUpdraftPulse(x, y, color) {
    effects.push({
      type: 'updraft',
      x, y, color: color || '#56ccf2', t: 0, dur: 0.42
    });
    spawnParticles(x, y, 12, {
      baseAngle: -Math.PI / 2, spread: 1.2,
      minSpd: 55, maxSpd: 140, minSize: 1.8, maxSize: 3.8,
      color: ['#e0f7ff', '#56ccf2', '#a5b4fc'],
      shape: 'shard', drag: 0.94, jitter: 28, minDur: 0.28, maxDur: 0.52
    });
  }

  function spawnMuzzleFlash(x, y, isFinale) {
    effects.push({
      type: 'muzzle',
      x, y, isFinale: !!isFinale, t: 0, dur: isFinale ? 0.24 : 0.18
    });
  }

  function spawnProjectile(startPos, targetPoint, isFinale, onArrive) {
    spawnMuzzleFlash(startPos.x, startPos.y, isFinale);
    const endPos = targetPoint();
    projectiles.push({
      sx: startPos.x, sy: startPos.y,
      x: startPos.x, y: startPos.y,
      tx: endPos.x, ty: endPos.y,
      targetPoint, onArrive,
      isFinale: !!isFinale,
      t: 0,
      dur: isFinale ? 0.24 : 0.20,
      trail: []
    });
  }

  function drawProjectiles(ctx) {
    for (const p of projectiles) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Tapered energy ribbon trail
      if (p.trail.length >= 2) {
        for (let i = 1; i < p.trail.length; i++) {
          const a = p.trail[i - 1];
          const b = p.trail[i];
          const frac = i / p.trail.length;
          ctx.strokeStyle = p.isFinale
            ? `rgba(216, 180, 254, ${frac * 0.72})`
            : `rgba(86, 204, 242, ${frac * 0.65})`;
          ctx.lineWidth = (p.isFinale ? 9.5 : 6.2) * frac;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();

          // Inner white core filament
          ctx.strokeStyle = `rgba(240, 253, 255, ${frac * 0.65})`;
          ctx.lineWidth = (p.isFinale ? 3.0 : 2.0) * frac;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }

      // Multi-faceted crystalline lance head
      const angle = Math.atan2(p.ty - p.sy, p.tx - p.sx);
      ctx.translate(p.x, p.y);
      ctx.rotate(angle);
      const sz = p.isFinale ? 1.42 : 1.05;

      const halo = ctx.createRadialGradient(0, 0, 1, 0, 0, 22 * sz);
      halo.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      halo.addColorStop(0.35, p.isFinale ? 'rgba(216, 180, 254, 0.7)' : 'rgba(86, 204, 242, 0.65)');
      halo.addColorStop(1, 'rgba(99, 102, 241, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 22 * sz, 0, Math.PI * 2);
      ctx.fill();

      // Outer crystal fin
      ctx.fillStyle = p.isFinale ? '#e879f9' : '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(18 * sz, 0);
      ctx.lineTo(1 * sz, -6.5 * sz);
      ctx.lineTo(-14 * sz, 0);
      ctx.lineTo(1 * sz, 6.5 * sz);
      ctx.closePath();
      ctx.fill();

      // Razor bright white core
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(14 * sz, 0);
      ctx.lineTo(1 * sz, -2.8 * sz);
      ctx.lineTo(-9 * sz, 0);
      ctx.lineTo(1 * sz, 2.8 * sz);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
  }

  /* ===== Layered Tapered Crescent Slashes, Rift Portals, Bursts & Particles ===== */
  function drawTaperedArc(ctx, r, thickness, a0, a1, steps) {
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const frac = i / steps;
      const ang = a0 + (a1 - a0) * frac;
      const w = Math.sin(frac * Math.PI) * thickness;
      const x = Math.cos(ang) * (r + w * 0.55);
      const y = Math.sin(ang) * (r + w * 0.55);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (let i = steps; i >= 0; i--) {
      const frac = i / steps;
      const ang = a0 + (a1 - a0) * frac;
      const w = Math.sin(frac * Math.PI) * thickness;
      const x = Math.cos(ang) * (r - w * 0.45);
      const y = Math.sin(ang) * (r - w * 0.45);
      ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function drawEffects(ctx) {
    for (const fx of effects) {
      const u = clamp(fx.t / fx.dur, 0, 1);
      const fade = 1 - u;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      if (fx.type === 'crescent') {
        ctx.translate(fx.x, fx.y);
        ctx.rotate(fx.rot);
        // Animated whip sweep: leading tip reaches endAng fast, tail catches up
        const head = fx.startAng + (fx.endAng - fx.startAng) * smoothstep(Math.min(1, u * 2.8));
        const tail = fx.startAng + (fx.endAng - fx.startAng) * smoothstep(Math.max(0, (u - 0.16) / 0.84));
        const r = fx.radius + u * 10;
        const th = fx.thickness * (1 - u * 0.55);

        if (head - tail > 0.05) {
          // Outer glow ribbon
          ctx.fillStyle = fx.outerColor;
          ctx.globalAlpha = fade * 0.48;
          drawTaperedArc(ctx, r, th * 1.7, tail, head, 18);
          ctx.fill();

          // Mid saturated energy crescent
          ctx.fillStyle = fx.midColor;
          ctx.globalAlpha = fade * 0.85;
          drawTaperedArc(ctx, r + 1.5, th, tail, head, 18);
          ctx.fill();

          // Razor-white leading edge
          ctx.fillStyle = fx.coreColor;
          ctx.globalAlpha = fade * 0.95;
          drawTaperedArc(ctx, r + th * 0.28, th * 0.32, tail + (head - tail) * 0.15, head, 16);
          ctx.fill();
        }

        // Lingering dimensional rift hairline crack
        if (fx.riftLine) {
          ctx.strokeStyle = fx.coreColor;
          ctx.globalAlpha = fade * 0.55;
          ctx.lineWidth = 1.4 * fade;
          ctx.beginPath();
          ctx.moveTo(Math.cos(fx.startAng) * r * 0.8, Math.sin(fx.startAng) * r * 0.8);
          ctx.lineTo(Math.cos(fx.endAng) * r * 1.05, Math.sin(fx.endAng) * r * 1.05);
          ctx.stroke();
        }
      } else if (fx.type === 'impact_burst') {
        ctx.translate(fx.x, fx.y);
        const sc = fx.scale;
        // Core bloom flash
        const flashA = clamp(1 - u * 2.2, 0, 1);
        if (flashA > 0) {
          const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 26 * sc);
          g.addColorStop(0, `rgba(255,255,255,${flashA})`);
          g.addColorStop(0.45, fx.color);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = flashA * 0.85;
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, 26 * sc, 0, Math.PI * 2);
          ctx.fill();
        }
        // Expanding crisp shockwave ring
        ctx.strokeStyle = fx.color;
        ctx.globalAlpha = fade * 0.78;
        ctx.lineWidth = (2.6 * fade + 0.5) * sc;
        ctx.beginPath();
        ctx.arc(0, 0, (6 + smoothstep(u) * 28) * sc, 0, Math.PI * 2);
        ctx.stroke();

        // 4-point impact cross flare
        ctx.fillStyle = fx.coreColor;
        ctx.globalAlpha = fade * 0.9;
        const len = (14 + u * 24) * sc;
        const wid = (2.6 * fade) * sc;
        ctx.rotate(0.45);
        for (let i = 0; i < 2; i++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(-len, 0); ctx.lineTo(0, -wid); ctx.lineTo(len, 0); ctx.lineTo(0, wid);
          ctx.closePath();
          ctx.fill();
        }
      } else if (fx.type === 'rift_portal') {
        ctx.translate(fx.x, fx.y);
        const sc = fx.scale;
        const w = (10 + Math.sin(u * Math.PI) * 18) * sc;
        const h = (56 + u * 18) * sc;
        const g = ctx.createRadialGradient(0, 0, 1, 0, 0, h * 0.65);
        g.addColorStop(0, `rgba(250, 232, 255, ${fade * 0.85})`);
        g.addColorStop(0.4, `rgba(192, 132, 252, ${fade * 0.55})`);
        g.addColorStop(1, 'rgba(88, 28, 135, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, w * 1.4, h * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(240, 171, 252, ${fade * 0.88})`;
        ctx.lineWidth = 2.0 * fade;
        ctx.beginPath();
        ctx.moveTo(0, -h * 0.65);
        ctx.quadraticCurveTo(w * 0.45, 0, 0, h * 0.65);
        ctx.quadraticCurveTo(-w * 0.45, 0, 0, -h * 0.65);
        ctx.stroke();
      } else if (fx.type === 'muzzle') {
        ctx.translate(fx.x, fx.y);
        const sc = fx.isFinale ? 1.45 : 1.0;
        ctx.strokeStyle = fx.isFinale ? '#e879f9' : '#7dd3fc';
        ctx.globalAlpha = fade * 0.85;
        ctx.lineWidth = 2.2 * fade;
        ctx.beginPath();
        ctx.ellipse(0, 0, (4 + u * 10) * sc, (10 + u * 22) * sc, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (fx.type === 'updraft') {
        ctx.translate(fx.x, fx.y);
        for (let k = 0; k < 2; k++) {
          const uk = clamp((u - k * 0.14) / 0.86, 0, 1);
          if (uk <= 0) continue;
          ctx.strokeStyle = fx.color;
          ctx.globalAlpha = (1 - uk) * 0.72;
          ctx.lineWidth = 2.0 * (1 - uk);
          ctx.beginPath();
          ctx.ellipse(0, -uk * 26, 20 + uk * 30, 6 + uk * 5, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Particles
    for (const pt of particles) {
      const u = clamp(pt.t / pt.dur, 0, 1);
      const fade = 1 - u;
      ctx.save();
      if (pt.shape !== 'smoke') ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = fade * (pt.shape === 'smoke' ? 0.5 : 0.92);
      ctx.translate(pt.x, pt.y);
      ctx.fillStyle = pt.color;
      if (pt.shape === 'shard') {
        ctx.rotate(Math.atan2(pt.vy, pt.vx));
        const len = pt.size * (1.8 + fade);
        const wid = pt.size * 0.55;
        ctx.beginPath();
        ctx.moveTo(len, 0); ctx.lineTo(0, -wid); ctx.lineTo(-len * 0.7, 0); ctx.lineTo(0, wid);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, pt.size * (0.7 + u * 0.9), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function update(simDt) {
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      p.t += simDt;
      const u = clamp(p.t / p.dur, 0, 1);
      const endPos = p.targetPoint();
      p.tx = endPos.x; p.ty = endPos.y;
      p.x = p.sx + (p.tx - p.sx) * u;
      p.y = p.sy + (p.ty - p.sy) * u;
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 10) p.trail.shift();
      if (Math.random() < 0.65) {
        spawnParticles(p.x, p.y, 1, {
          minSpd: 18, maxSpd: 65, minSize: 1.4, maxSize: 2.8,
          color: p.isFinale ? ['#f0abfc', '#e0f7ff'] : ['#7dd3fc', '#e0f7ff'],
          shape: 'shard', drag: 0.90, minDur: 0.14, maxDur: 0.28
        });
      }
      if (u >= 1) {
        spawnImpactBurst(p.tx, p.ty, p.isFinale ? '#e879f9' : '#56ccf2', '#ffffff', p.isFinale ? 1.55 : 1.05);
        impact(p.isFinale ? 8.2 : 4.2, p.isFinale ? 75 : 40);
        p.onArrive?.();
        projectiles.splice(i, 1);
      }
    }

    for (let i = effects.length - 1; i >= 0; i--) {
      effects[i].t += simDt;
      if (effects[i].t >= effects[i].dur) effects.splice(i, 1);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.t += simDt;
      pt.vx *= Math.pow(pt.drag, simDt * 60);
      pt.vy = pt.vy * Math.pow(pt.drag, simDt * 60) + pt.gravity * simDt;
      pt.x += pt.vx * simDt;
      pt.y += pt.vy * simDt;
      if (pt.t >= pt.dur) particles.splice(i, 1);
    }
  }

  return {
    spawnParticles, spawnCrescentSlash, spawnImpactBurst, spawnRiftPortal,
    spawnGroundDust, spawnUpdraftPulse, spawnProjectile, update,
    draw(ctx) { drawProjectiles(ctx); drawEffects(ctx); },
    active: () => particles.length || effects.length || projectiles.length,
  };
}
