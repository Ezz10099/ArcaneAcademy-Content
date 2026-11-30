// Layered fire and frost effects from the approved combat preview.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function drawStar4(ctx, cx, cy, r, coreCol, glowCol) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = glowCol;
  ctx.globalAlpha = 0.55;
  ctx.beginPath(); ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = coreCol;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.32;
    const ang = (i * Math.PI) / 4;
    if (i === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
    else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawFireCharge(ctx, actor, nowMs) {
  const pyreth = actor.family === 'pyreth' ? actor : {};
  const varkai = actor.family === 'denmother-varkai' ? actor : {};
  const originX = 0, groundY = 0, scale = 1;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // Pyreth Cast Charge (Spiral fire wisps + Arcane rune ring)
  if ((pyreth.state === 'attack' && pyreth.frame >= 1 && pyreth.frame < 14.5) ||
      (pyreth.state === 'ignite' && pyreth.frame >= 1 && pyreth.frame < 13.5) ||
      (pyreth.state === 'conflagration' && pyreth.frame >= 1 && pyreth.frame < 18.5)) {
    const p = pyreth.getWorldAnchor('attack');
    const sx = originX + p.x * scale;
    const sy = groundY + p.y * scale;
    const peak = pyreth.state === 'conflagration' ? 18 : pyreth.state === 'ignite' ? 13 : 14;
    const ch = clamp(pyreth.frame / peak, 0, 1);

    // Core glow
    const r = ((pyreth.state === 'conflagration' ? 18 : 11) + (pyreth.state === 'conflagration' ? 24 : 13) * ch) * scale;
    const g = ctx.createRadialGradient(sx, sy, 1, sx, sy, r);
    g.addColorStop(0, `rgba(255, 251, 224, ${(0.75 * ch).toFixed(3)})`);
    g.addColorStop(0.45, `rgba(249, 115, 22, ${(0.44 * ch).toFixed(3)})`);
    g.addColorStop(1, 'rgba(234, 88, 12, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();

    // Converging spiral fire wisps
    const wispCount = pyreth.state === 'conflagration' ? 7 : 5;
    for (let k = 0; k < wispCount; k++) {
      const a = nowMs * 0.011 + (k * Math.PI * 2) / wispCount;
      const dist = ((1 - ch) * 26 + 6) * scale;
      const wx = sx + Math.cos(a) * dist;
      const wy = sy + Math.sin(a) * dist;
      ctx.fillStyle = `rgba(253, 186, 116, ${(0.7 * ch).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(wx, wy, 2.2 * scale, 0, Math.PI * 2); ctx.fill();
    }

    // Conflagration ground arcane fire sigil
    if (pyreth.state === 'conflagration') {
      const gx = originX + pyreth.x * scale;
      const sigR = (42 + 26 * ch) * scale;
      ctx.strokeStyle = `rgba(251, 146, 60, ${(0.58 * ch).toFixed(3)})`;
      ctx.lineWidth = 2 * scale;
      ctx.beginPath();
      ctx.ellipse(gx, groundY, sigR, sigR * 0.22, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Varkai Winter Howl breath gather & antler frost aura
  if (varkai.state === 'howl' && varkai.frame >= 2 && varkai.frame < 16) {
    const m = varkai.getWorldAnchor('howl');
    const sx = originX + m.x * scale;
    const sy = groundY + m.y * scale;
    const ch = clamp(varkai.frame / 15, 0, 1);
    const r = (12 + 18 * ch) * scale;
    const g = ctx.createRadialGradient(sx, sy, 1, sx, sy, r);
    g.addColorStop(0, `rgba(240, 249, 255, ${(0.72 * ch).toFixed(3)})`);
    g.addColorStop(0.5, `rgba(56, 189, 248, ${(0.38 * ch).toFixed(3)})`);
    g.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawFireStunHalo(ctx, head, nowMs) {
  const ov = head;
  const ox = ov.x;
  const oy = ov.y;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.34)';
  ctx.lineWidth = 1.4 * 1;
  ctx.beginPath();
  ctx.ellipse(ox, oy, 24 * 1, 7 * 1, 0, 0, Math.PI * 2);
  ctx.stroke();
  for (let k = 0; k < 3; k++) {
    const a = nowMs * 0.006 + (k * Math.PI * 2) / 3;
    const sx = ox + Math.cos(a) * 24 * 1;
    const sy = oy + Math.sin(a) * 7 * 1;
    drawStar4(ctx, sx, sy, 4.8 * 1, '#fef08a', '#f59e0b');
  }
  ctx.restore();
}

export function createFireEffects(shake) {
  const floorLights = [];
  function addFloorLight(x, radius, r, g, b, alpha, lifeMs = 260) {
    floorLights.push({ x, radius, r, g, b, alpha, life: 0, maxLife: lifeMs });
  }

  const vfx = {
    projectiles: [],
    lances: [],
    pillars: [],
    frostWaves: [],
    rings: [],
    slashes: [],
    particles: [],
    dust: [],
  };

  function spawnParticle(opts) {
    vfx.particles.push({
      x: opts.x, y: opts.y,
      vx: opts.vx || 0, vy: opts.vy || 0,
      drag: opts.drag ?? 0.94,
      gravity: opts.gravity ?? 80,
      size: opts.size || 2.5,
      endSize: opts.endSize ?? 0.4,
      life: 0, maxLife: opts.maxLife || 260,
      core: opts.core || '#fffbeb',
      glow: opts.glow || '#f97316',
      shape: opts.shape || 'dot', // 'dot' | 'spark' | 'shard' | 'flake'
      rot: opts.rot ?? Math.random() * Math.PI * 2,
      vrot: opts.vrot ?? (Math.random() - 0.5) * 8,
    });
  }

  function spawnFootDust(x, dir) {
    for (let i = 0; i < 3; i++) {
      vfx.dust.push({
        x: x + (Math.random() - 0.5) * 10,
        y: -2,
        vx: dir * (18 + Math.random() * 26),
        vy: -8 - Math.random() * 14,
        r: 3 + Math.random() * 3.5,
        life: 0, maxLife: 240 + Math.random() * 100,
      });
    }
  }

  function spawnLandingDust(x) {
    for (let i = 0; i < 10; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      vfx.dust.push({
        x: x + (Math.random() - 0.5) * 32,
        y: -3,
        vx: side * (32 + Math.random() * 58),
        vy: -14 - Math.random() * 24,
        r: 5 + Math.random() * 6,
        life: 0, maxLife: 320 + Math.random() * 140,
      });
    }
  }

  function spawnShockRing(x, y, maxR, color, lineW = 3, lifeMs = 240, tiltY = 1.0) {
    vfx.rings.push({ x, y, maxR, color, lineW, life: 0, maxLife: lifeMs, tiltY });
  }

  function spawnEmberBolt(fromPt, toPt, onArrive, targetPoint) {
    vfx.projectiles.push({
      x: fromPt.x, y: fromPt.y,
      startX: fromPt.x, startY: fromPt.y,
      targetX: toPt.x, targetY: toPt.y,
      elapsed: 0, duration: 255,
      trail: [],
      onArrive, targetPoint,
    });
  }

  function spawnIgniteLance(fromPt, toPt, onHit) {
    vfx.lances.push({
      x1: fromPt.x, y1: fromPt.y,
      x2: toPt.x, y2: toPt.y,
      life: 0, maxLife: 280,
    });
    // Vertical combustion sear pillar directly on target
    vfx.pillars.push({
      x: toPt.x,
      width: 34,
      maxHeight: 118,
      delay: 0,
      life: 0,
      maxLife: 380,
      focused: true,
    });
    spawnShockRing(toPt.x, toPt.y, 46, 'rgba(253, 186, 116, 0.92)', 3.2, 240, 1.0);
    spawnShockRing(toPt.x, 0, 52, 'rgba(249, 115, 22, 0.75)', 2.4, 300, 0.22);
    addFloorLight(toPt.x, 95, 249, 115, 22, 0.45, 360);
    if (onHit) onHit(toPt.x, toPt.y);
  }

  function spawnConflagration(castX, targetX, onHitTarget) {
    // 3 staggered roaring fire pillars sweeping across the entire enemy lane!
    const positions = [castX + 70, targetX - 6, targetX + 68];
    positions.forEach((px, idx) => {
      vfx.pillars.push({
        x: px,
        width: 48 + idx * 6,
        maxHeight: 135 + (idx === 1 ? 26 : 0),
        delay: idx * 85,
        life: 0,
        maxLife: 480,
        focused: false,
        onErupt: idx === 1 ? onHitTarget : null,
        erupted: false,
      });
    });
    addFloorLight(targetX, 165, 249, 115, 22, 0.52, 540);
  }

  function spawnRazorClawSlash(x, y) {
    vfx.slashes.push({ x, y, life: 0, maxLife: 220 });
    spawnShockRing(x, y, 42, 'rgba(186, 230, 253, 0.85)', 2.6, 200, 1.0);
    addFloorLight(x, 85, 56, 189, 248, 0.36, 240);
    for (let i = 0; i < 15; i++) {
      const ang = Math.PI * 0.55 + (Math.random() - 0.5) * 1.4;
      const spd = 95 + Math.random() * 145;
      spawnParticle({
        x: x + (Math.random() - 0.5) * 16,
        y: y + (Math.random() - 0.5) * 16,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        size: 3.2 + Math.random() * 2.8,
        maxLife: 220 + Math.random() * 120,
        core: '#f0f9ff', glow: '#38bdf8',
        shape: 'shard', gravity: 180,
      });
    }
  }

  function spawnWinterHowl(muzzlePt, startX, targetX, onHitTarget) {
    // Dual acoustic howl rings at muzzle
    spawnShockRing(muzzlePt.x, muzzlePt.y, 92, 'rgba(224, 242, 254, 0.88)', 3.0, 320, 1.0);
    vfx.frostWaves.push({
      muzzleX: muzzlePt.x, muzzleY: muzzlePt.y,
      startX, endX: targetX - 85,
      x: startX, triggerX: targetX + 14,
      triggered: false,
      elapsed: 0, duration: 470,
      spires: [
        { x: startX - 45, h: 42, hit: false },
        { x: (startX + targetX) * 0.5, h: 58, hit: false },
        { x: targetX + 8, h: 72, hit: false },
        { x: targetX - 52, h: 52, hit: false },
      ],
      onHitTarget,
    });
    addFloorLight(targetX, 165, 56, 189, 248, 0.45, 540);
  }

  function updateVFX(dtMs) {
    // Floor lights
    for (let i = floorLights.length - 1; i >= 0; i--) {
      floorLights[i].life += dtMs;
      if (floorLights[i].life >= floorLights[i].maxLife) floorLights.splice(i, 1);
    }

    // Ember Bolt projectiles
    for (let i = vfx.projectiles.length - 1; i >= 0; i--) {
      const pr = vfx.projectiles[i];
      pr.elapsed += dtMs;
      const target = pr.targetPoint?.();
      if (target) { pr.targetX = target.x; pr.targetY = target.y; }
      const t = clamp(pr.elapsed / pr.duration, 0, 1);
      const arcLift = Math.sin(t * Math.PI) * -10;
      pr.x = pr.startX + (pr.targetX - pr.startX) * t;
      pr.y = pr.startY + (pr.targetY - pr.startY) * t + arcLift;
      pr.trail.push({ x: pr.x, y: pr.y });
      if (pr.trail.length > 14) pr.trail.shift();

      // Shed glowing ember sparks along flight path
      if (Math.random() < 0.85) {
        spawnParticle({
          x: pr.x + (Math.random() - 0.5) * 6,
          y: pr.y + (Math.random() - 0.5) * 6,
          vx: -40 - Math.random() * 45,
          vy: (Math.random() - 0.5) * 38,
          size: 2.2 + Math.random() * 1.6,
          maxLife: 190 + Math.random() * 120,
          core: '#fef08a', glow: '#ea580c',
          shape: 'spark', gravity: 35,
        });
      }

      if (t >= 1) {
        vfx.projectiles.splice(i, 1);
        spawnShockRing(pr.targetX, pr.targetY, 44, 'rgba(251, 146, 60, 0.9)', 2.8, 210, 1.0);
        addFloorLight(pr.targetX, 95, 249, 115, 22, 0.42, 240);
        for (let k = 0; k < 16; k++) {
          const a = (Math.PI * 2 * k) / 16 + (Math.random() - 0.5) * 0.4;
          const spd = 75 + Math.random() * 125;
          spawnParticle({
            x: pr.targetX, y: pr.targetY,
            vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 20,
            size: 2.6 + Math.random() * 2.2,
            maxLife: 220 + Math.random() * 140,
            core: '#fef9c3', glow: '#f97316',
            shape: 'spark', gravity: 130,
          });
        }
        if (pr.onArrive) pr.onArrive(pr.targetX, pr.targetY);
      }
    }

    // Ignite lances
    for (let i = vfx.lances.length - 1; i >= 0; i--) {
      vfx.lances[i].life += dtMs;
      if (vfx.lances[i].life >= vfx.lances[i].maxLife) vfx.lances.splice(i, 1);
    }

    // Fire pillars (Ignite sear & Conflagration AoE)
    for (let i = vfx.pillars.length - 1; i >= 0; i--) {
      const pl = vfx.pillars[i];
      if (pl.delay > 0) {
        pl.delay -= dtMs;
        continue;
      }
      if (!pl.erupted) {
        pl.erupted = true;
        spawnShockRing(pl.x, 0, pl.width * 1.35, 'rgba(253, 186, 116, 0.85)', 2.6, 300, 0.22);
        if (!pl.focused) shake(2.8, 170);
        for (let k = 0; k < (pl.focused ? 10 : 14); k++) {
          spawnParticle({
            x: pl.x + (Math.random() - 0.5) * pl.width * 0.9,
            y: -4 - Math.random() * 20,
            vx: (Math.random() - 0.5) * 65,
            vy: -110 - Math.random() * 130,
            size: 2.6 + Math.random() * 2.6,
            maxLife: 320 + Math.random() * 220,
            core: '#fef08a', glow: '#ea580c',
            shape: 'spark', gravity: -15,
          });
        }
        if (pl.onErupt) pl.onErupt();
      }
      pl.life += dtMs;
      if (pl.life >= pl.maxLife) vfx.pillars.splice(i, 1);
    }

    // Winter Howl frost waves
    for (let i = vfx.frostWaves.length - 1; i >= 0; i--) {
      const fw = vfx.frostWaves[i];
      fw.elapsed += dtMs;
      const t = clamp(fw.elapsed / fw.duration, 0, 1);
      const easeT = 1 - Math.pow(1 - t, 2.2);
      fw.x = fw.startX + (fw.endX - fw.startX) * easeT;

      // Emit swirling frost shards along the advancing wave front
      if (Math.random() < 0.9) {
        spawnParticle({
          x: fw.x + (Math.random() - 0.5) * 18,
          y: -12 - Math.random() * 68,
          vx: -80 - Math.random() * 65,
          vy: (Math.random() - 0.5) * 45,
          size: 2.6 + Math.random() * 2.2,
          maxLife: 280 + Math.random() * 160,
          core: '#f0f9ff', glow: '#38bdf8',
          shape: Math.random() < 0.5 ? 'shard' : 'flake', gravity: 20,
        });
      }

      for (const sp of fw.spires) {
        if (!sp.hit && fw.x <= sp.x) {
          sp.hit = true;
          spawnShockRing(sp.x, 0, 38, 'rgba(186, 230, 253, 0.72)', 2.0, 260, 0.22);
        }
      }

      if (!fw.triggered && fw.x <= fw.triggerX) {
        fw.triggered = true;
        shake(2.4, 150);
        if (fw.onHitTarget) fw.onHitTarget();
      }
      if (t >= 1) vfx.frostWaves.splice(i, 1);
    }

    // Shock rings
    for (let i = vfx.rings.length - 1; i >= 0; i--) {
      vfx.rings[i].life += dtMs;
      if (vfx.rings[i].life >= vfx.rings[i].maxLife) vfx.rings.splice(i, 1);
    }

    // Claw slashes
    for (let i = vfx.slashes.length - 1; i >= 0; i--) {
      vfx.slashes[i].life += dtMs;
      if (vfx.slashes[i].life >= vfx.slashes[i].maxLife) vfx.slashes.splice(i, 1);
    }

    // Particles
    for (let i = vfx.particles.length - 1; i >= 0; i--) {
      const p = vfx.particles[i];
      p.life += dtMs;
      const dtS = dtMs / 1000;
      p.x += p.vx * dtS;
      p.y += p.vy * dtS;
      p.vx *= p.drag;
      p.vy += p.gravity * dtS;
      p.rot += p.vrot * dtS;
      if (p.life >= p.maxLife) vfx.particles.splice(i, 1);
    }

    // Dust
    for (let i = vfx.dust.length - 1; i >= 0; i--) {
      const d = vfx.dust[i];
      d.life += dtMs;
      const dtS = dtMs / 1000;
      d.x += d.vx * dtS;
      d.y += d.vy * dtS;
      d.vx *= 0.92;
      d.r += 12 * dtS;
      if (d.life >= d.maxLife) vfx.dust.splice(i, 1);
    }
  }

  function drawVFX(ctx, originX, groundY, scale, nowMs) {
    // 1. Dust puffs (standard alpha)
    for (const d of vfx.dust) {
      const t = clamp(d.life / d.maxLife, 0, 1);
      ctx.save();
      ctx.fillStyle = `rgba(148, 163, 184, ${(0.24 * (1 - t)).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(originX + d.x * scale, groundY + d.y * scale, d.r * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Additive VFX pass
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';



    // Shockwave rings
    for (const rg of vfx.rings) {
      const t = clamp(rg.life / rg.maxLife, 0, 1);
      const easeT = 1 - Math.pow(1 - t, 2.5);
      const r = Math.max(2, rg.maxR * easeT) * scale;
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = rg.color;
      ctx.lineWidth = rg.lineW * (1 - t * 0.65) * scale;
      ctx.beginPath();
      ctx.ellipse(originX + rg.x * scale, groundY + rg.y * scale, r, r * rg.tiltY, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Ember Bolt tapered comet fireball
    for (const pr of vfx.projectiles) {
      if (pr.trail.length > 1) {
        for (let i = 1; i < pr.trail.length; i++) {
          const p0 = pr.trail[i - 1], p1 = pr.trail[i];
          const frac = i / pr.trail.length;
          ctx.strokeStyle = `rgba(249, 115, 22, ${(0.68 * frac).toFixed(3)})`;
          ctx.lineWidth = (2 + 10 * frac) * scale;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(originX + p0.x * scale, groundY + p0.y * scale);
          ctx.lineTo(originX + p1.x * scale, groundY + p1.y * scale);
          ctx.stroke();

          ctx.strokeStyle = `rgba(254, 240, 138, ${(0.55 * frac).toFixed(3)})`;
          ctx.lineWidth = (1 + 4.5 * frac) * scale;
          ctx.beginPath();
          ctx.moveTo(originX + p0.x * scale, groundY + p0.y * scale);
          ctx.lineTo(originX + p1.x * scale, groundY + p1.y * scale);
          ctx.stroke();
        }
      }
      const sx = originX + pr.x * scale;
      const sy = groundY + pr.y * scale;
      const g = ctx.createRadialGradient(sx, sy, 2 * scale, sx, sy, 22 * scale);
      g.addColorStop(0, 'rgba(255, 255, 245, 0.98)');
      g.addColorStop(0.32, 'rgba(253, 186, 116, 0.92)');
      g.addColorStop(0.65, 'rgba(234, 88, 12, 0.55)');
      g.addColorStop(1, 'rgba(234, 88, 12, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(sx, sy, 22 * scale, 0, Math.PI * 2); ctx.fill();
    }

    // Ignite concentrated fire-lance + twisting heat ribbons
    for (const bm of vfx.lances) {
      const t = clamp(bm.life / bm.maxLife, 0, 1);
      const alpha = 1 - t;
      const x1 = originX + bm.x1 * scale, y1 = groundY + bm.y1 * scale;
      const x2 = originX + bm.x2 * scale, y2 = groundY + bm.y2 * scale;
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(234, 88, 12, ${(alpha * 0.55).toFixed(3)})`;
      ctx.lineWidth = (14 - 10 * t) * scale;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();

      ctx.strokeStyle = `rgba(255, 250, 225, ${(alpha * 0.96).toFixed(3)})`;
      ctx.lineWidth = (4.5 - 3.2 * t) * scale;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();

      // Spiraling heat ribbon around the lance
      ctx.strokeStyle = `rgba(253, 186, 116, ${(alpha * 0.72).toFixed(3)})`;
      ctx.lineWidth = 2.0 * scale;
      ctx.beginPath();
      const steps = 16;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const bx = x1 + (x2 - x1) * u;
        const by = y1 + (y2 - y1) * u + Math.sin(u * Math.PI * 4 + t * 14) * (7 * (1 - t)) * scale;
        if (s === 0) ctx.moveTo(bx, by); else ctx.lineTo(bx, by);
      }
      ctx.stroke();
    }

    // Fire Pillars (Ignite sear & Conflagration cascading firestorm)
    for (const pl of vfx.pillars) {
      if (pl.delay > 0) continue;
      const t = clamp(pl.life / pl.maxLife, 0, 1);
      const rise = t < 0.22 ? t / 0.22 : 1;
      const fade = t < 0.22 ? 1 : 1 - (t - 0.22) / 0.78;
      const sx = originX + pl.x * scale;
      const h = pl.maxHeight * rise * (0.9 + 0.1 * Math.sin(nowMs * 0.03 + pl.x)) * scale;
      const w = pl.width * (0.85 + 0.35 * t) * scale;

      // Outer crimson-orange flame tongue
      const g = ctx.createLinearGradient(sx, groundY, sx, groundY - h);
      g.addColorStop(0, `rgba(234, 88, 12, ${(0.75 * fade).toFixed(3)})`);
      g.addColorStop(0.55, `rgba(249, 115, 22, ${(0.52 * fade).toFixed(3)})`);
      g.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(sx - w * 0.55, groundY);
      ctx.quadraticCurveTo(sx - w * 0.42, groundY - h * 0.65, sx + Math.sin(nowMs * 0.02 + pl.x) * 6 * scale, groundY - h);
      ctx.quadraticCurveTo(sx + w * 0.42, groundY - h * 0.65, sx + w * 0.55, groundY);
      ctx.closePath();
      ctx.fill();

      // Hot white-gold inner core flame
      const ig = ctx.createLinearGradient(sx, groundY, sx, groundY - h * 0.72);
      ig.addColorStop(0, `rgba(255, 251, 235, ${(0.85 * fade).toFixed(3)})`);
      ig.addColorStop(0.6, `rgba(253, 224, 71, ${(0.45 * fade).toFixed(3)})`);
      ig.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = ig;
      ctx.beginPath();
      ctx.moveTo(sx - w * 0.26, groundY);
      ctx.quadraticCurveTo(sx - w * 0.18, groundY - h * 0.45, sx, groundY - h * 0.72);
      ctx.quadraticCurveTo(sx + w * 0.18, groundY - h * 0.45, sx + w * 0.26, groundY);
      ctx.closePath();
      ctx.fill();
    }

    // Winter Howl: Jagged Crystalline Frost Spires & Sweeping Wind-Frost Front
    for (const fw of vfx.frostWaves) {
      const t = clamp(fw.elapsed / fw.duration, 0, 1);
      const fade = t < 0.12 ? t / 0.12 : 1 - (t - 0.12) / 0.88;
      const sx = originX + fw.x * scale;

      // Erupting crystalline ice spires left in the wave's wake
      for (const sp of fw.spires) {
        if (!sp.hit) continue;
        const spx = originX + sp.x * scale;
        const sh = sp.h * scale * (0.75 + 0.25 * fade);
        const sw = 11 * scale;
        const sg = ctx.createLinearGradient(spx, groundY, spx, groundY - sh);
        sg.addColorStop(0, `rgba(56, 189, 248, ${(0.58 * fade).toFixed(3)})`);
        sg.addColorStop(0.65, `rgba(186, 230, 253, ${(0.48 * fade).toFixed(3)})`);
        sg.addColorStop(1, `rgba(240, 249, 255, ${(0.75 * fade).toFixed(3)})`);
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.moveTo(spx - sw, groundY);
        ctx.lineTo(spx - sw * 0.35, groundY - sh * 0.92);
        ctx.lineTo(spx + sw * 0.15, groundY - sh);
        ctx.lineTo(spx + sw, groundY);
        ctx.closePath();
        ctx.fill();
      }

      // Advancing frost crescent wave front + howling wind streaks
      const wg = ctx.createLinearGradient(sx, groundY, sx, groundY - 84 * scale);
      wg.addColorStop(0, `rgba(56, 189, 248, ${(0.52 * fade).toFixed(3)})`);
      wg.addColorStop(0.55, `rgba(186, 230, 253, ${(0.34 * fade).toFixed(3)})`);
      wg.addColorStop(1, 'rgba(240, 249, 255, 0)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.ellipse(sx, groundY - 40 * scale, 26 * scale, 46 * scale, -0.22, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(240, 249, 255, ${(0.88 * fade).toFixed(3)})`;
      ctx.lineWidth = 3.2 * scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(sx + 24 * scale, groundY - 46 * scale, 52 * scale, Math.PI * 0.72, Math.PI * 1.28);
      ctx.stroke();

      // 3 sweeping wind ribbons
      for (let r = 0; r < 3; r++) {
        const ry = groundY - (18 + r * 24) * scale;
        ctx.strokeStyle = `rgba(186, 230, 253, ${(0.5 * fade).toFixed(3)})`;
        ctx.lineWidth = 1.6 * scale;
        ctx.beginPath();
        ctx.moveTo(sx - 12 * scale, ry);
        ctx.quadraticCurveTo(sx + 22 * scale, ry - 8 * scale, sx + 58 * scale, ry + 3 * scale);
        ctx.stroke();
      }
    }

    // 3-Claw Razor Frost Slash
    for (const sl of vfx.slashes) {
      const t = clamp(sl.life / sl.maxLife, 0, 1);
      const alpha = 1 - t;
      const sx = originX + sl.x * scale;
      const sy = groundY + sl.y * scale;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.lineCap = 'round';
      const offsets = [
        { dx: 6, dy: -24, r: 34, w: 3.6 },
        { dx: 14, dy: -16, r: 29, w: 4.2 },
        { dx: 21, dy: -8, r: 24, w: 3.2 },
      ];
      for (const o of offsets) {
        // Outer cyan glow
        ctx.strokeStyle = `rgba(56, 189, 248, ${(alpha * 0.72).toFixed(3)})`;
        ctx.lineWidth = (o.w * 2.1 * (1 - t * 0.5)) * scale;
        ctx.beginPath();
        ctx.arc(o.dx * scale, o.dy * scale, (o.r + 12 * t) * scale, Math.PI * 0.60, Math.PI * 1.22);
        ctx.stroke();
        // Razor ice-white core
        ctx.strokeStyle = `rgba(240, 249, 255, ${(alpha * 0.96).toFixed(3)})`;
        ctx.lineWidth = (o.w * 0.75 * (1 - t * 0.5)) * scale;
        ctx.beginPath();
        ctx.arc(o.dx * scale, o.dy * scale, (o.r + 12 * t) * scale, Math.PI * 0.62, Math.PI * 1.20);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Particles (Embers, Ice Shards, Snowflakes)
    for (const p of vfx.particles) {
      const t = clamp(p.life / p.maxLife, 0, 1);
      const alpha = 1 - t;
      const sz = (p.size + (p.endSize - p.size) * t) * scale;
      const px = originX + p.x * scale;
      const py = groundY + p.y * scale;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(px, py);
      ctx.rotate(p.rot);
      if (p.shape === 'shard') {
        ctx.fillStyle = p.glow;
        ctx.beginPath();
        ctx.moveTo(0, -sz * 1.6); ctx.lineTo(sz * 0.7, 0); ctx.lineTo(0, sz * 1.6); ctx.lineTo(-sz * 0.7, 0);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = p.core;
        ctx.beginPath(); ctx.arc(0, 0, sz * 0.45, 0, Math.PI * 2); ctx.fill();
      } else if (p.shape === 'spark') {
        ctx.fillStyle = p.glow;
        ctx.beginPath(); ctx.ellipse(0, 0, sz * 1.6, sz * 0.75, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = p.core;
        ctx.beginPath(); ctx.arc(0, 0, sz * 0.55, 0, Math.PI * 2); ctx.fill();
      } else if (p.shape === 'flake') {
        ctx.strokeStyle = p.core;
        ctx.lineWidth = Math.max(1, sz * 0.32);
        ctx.beginPath();
        ctx.moveTo(-sz, 0); ctx.lineTo(sz, 0);
        ctx.moveTo(0, -sz); ctx.lineTo(0, sz);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.glow;
        ctx.beginPath(); ctx.arc(0, 0, sz * 1.4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = p.core;
        ctx.beginPath(); ctx.arc(0, 0, sz * 0.65, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore(); // end additive pass
  }

  function drawFloor(ctx, originX, groundY, scale) {
    // Dynamic spell floor bounce lights
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const fl of floorLights) {
      const t = clamp(fl.life / fl.maxLife, 0, 1);
      const a = fl.alpha * (1 - t);
      const fx = originX + fl.x * scale;
      const fr = fl.radius * scale;
      const g = ctx.createRadialGradient(fx, groundY + 4 * scale, 4, fx, groundY + 4 * scale, fr);
      g.addColorStop(0, `rgba(${fl.r}, ${fl.g}, ${fl.b}, ${a.toFixed(3)})`);
      g.addColorStop(1, `rgba(${fl.r}, ${fl.g}, ${fl.b}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(fx, groundY + 4 * scale, fr, fr * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  return {
    spawnEmberBolt, spawnIgniteLance, spawnConflagration, spawnRazorClawSlash, spawnWinterHowl,
    spawnFootDust, spawnLandingDust, spawnParticle, addFloorLight, update: updateVFX,
    draw(ctx, now) { drawFloor(ctx, 0, 0, 1); drawVFX(ctx, 0, 0, 1, now); },
    active: () => floorLights.length || Object.values(vfx).some(entries => entries.length),
  };
}
