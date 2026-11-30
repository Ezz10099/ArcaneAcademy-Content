// Canvas effects from the Tavian Emberstep vs. Violet Stalker preview.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function drawEmberVioletStun(ctx, ht, timeSec) {
  ctx.save();
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.65)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(ht.x, ht.y - 6, 18, 6, 0, 0, Math.PI * 2);
  ctx.stroke();
  for (let k = 0; k < 3; k++) {
    const ang = timeSec * 4.5 + (k * Math.PI * 2) / 3;
    const sx = ht.x + Math.cos(ang) * 18;
    const sy = ht.y - 6 + Math.sin(ang) * 6;
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function createEmberVioletEffects() {
  const state = {trails: [], slashes: [], rings: [], groundDecals: [], glints: [], particles: []};
  let GROUND_Y = 0;
  const getWorldAnchor = (fighter, name) => fighter.anchor(name);
  function spawnGlint(x, y, color, radius = 22, maxLife = 0.22) {
    state.glints.push({ x, y, color, radius, life: 0, maxLife });
  }

  function spawnShockRing(x, y, color, maxRadius, maxLife = 0.28, ground = false, lineWidth = 2.6) {
    state.rings.push({ x, y, color, maxRadius, life: 0, maxLife, ground, lineWidth });
  }

  function spawnGroundDecal(x, kind, radius, maxLife = 1.4) {
    state.groundDecals.push({ x, y: GROUND_Y + 1, kind, radius, life: 0, maxLife });
  }

  function spawnGroundDust(x, y, count = 6, spreadX = 48, tint = null) {
    for (let i = 0; i < count; i++) {
      const dir = (Math.random() - 0.5) * 2;
      state.particles.push({
        x: x + (Math.random() - 0.5) * 20,
        y: y - 1 - Math.random() * 4,
        vx: dir * (spreadX * (0.45 + Math.random() * 0.85)),
        vy: -(16 + Math.random() * 42),
        gravity: 55,
        drag: 0.94,
        size: 4.5 + Math.random() * 6.5,
        color: tint || 'rgba(156, 172, 196, 0.42)',
        life: 0,
        maxLife: 0.34 + Math.random() * 0.26,
        kind: 'dust',
        bounce: false,
      });
    }
  }

  function spawnChargeMotes(x, y, isEmber, count = 2, radius = 48) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const r = radius * (0.65 + Math.random() * 0.55);
      const px = x + Math.cos(ang) * r;
      const py = y + Math.sin(ang) * r;
      const speed = r / 0.26;
      state.particles.push({
        x: px, y: py,
        vx: -Math.cos(ang) * speed,
        vy: -Math.sin(ang) * speed,
        gravity: 0,
        drag: 0.97,
        size: 1.8 + Math.random() * 2.2,
        color: isEmber ? (Math.random() < 0.5 ? '#fde68a' : '#fb923c') : (Math.random() < 0.5 ? '#f5d0fe' : '#a855f7'),
        life: 0,
        maxLife: 0.22 + Math.random() * 0.12,
        kind: 'streak',
        bounce: false,
      });
    }
  }

  function spawnImpactBurst(x, y, style, intensity, dirX) {
    const isEmber = style.startsWith('ember');
    const isHeavy = style.includes('sweep') || style.includes('finisher') || style.includes('lunge');
    const isCross = style.includes('cross') || style.includes('finisher');
    const coreColor = isEmber ? '#fffbeb' : '#faf5ff';
    const mainColor = isEmber ? '#fb923c' : '#c084fc';
    const deepColor = isEmber ? '#ea580c' : '#7e22ce';

    // 1. Compact layered impact slash / triple-claw tear (readable over contact pose)
    state.slashes.push({
      x, y,
      angle: isEmber
        ? (style === 'ember-feint' ? -0.58 : (style === 'ember-cross' ? 0.52 : -0.22))
        : (style === 'violet-surge-finisher' ? 0.32 : 0.42),
      radius: (isEmber ? 42 : 40) * (0.85 + intensity * 0.34),
      coreColor, mainColor, deepColor,
      life: 0,
      maxLife: isHeavy ? 0.27 : 0.19,
      heavy: isHeavy,
      clawTear: !isEmber,
      cross: isCross,
    });

    // 2. Expanding shockwave ring(s)
    spawnShockRing(x, y, mainColor, (isHeavy ? 64 : 42) * intensity, isHeavy ? 0.30 : 0.21, false, isHeavy ? 3.2 : 2.0);
    if (isHeavy) {
      spawnShockRing(x, y, coreColor, 46 * intensity, 0.22, false, 1.8);
      spawnShockRing(x, GROUND_Y + 1, mainColor, 76 * intensity, 0.36, true, 2.4);
      spawnGroundDecal(x, isEmber ? 'ember-scorch' : 'violet-rupture', isEmber ? 66 : 62, 1.45);
    }

    // 3. Velocity-stretched spark streaks & floor-bouncing embers
    const count = Math.round((isHeavy ? 26 : 16) * intensity);
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * 1.85;
      const baseAng = dirX > 0 ? spread : Math.PI + spread;
      const spd = (120 + Math.random() * 270) * (0.75 + intensity * 0.32);
      state.particles.push({
        x: x + (Math.random() - 0.5) * 12,
        y: y + (Math.random() - 0.5) * 12,
        vx: Math.cos(baseAng) * spd,
        vy: Math.sin(baseAng) * spd - (35 + Math.random() * 75),
        gravity: isEmber ? 420 : 260,
        drag: 0.96,
        size: (1.8 + Math.random() * 2.6) * (0.85 + intensity * 0.2),
        color: i % 3 === 0 ? coreColor : (i % 2 === 0 ? mainColor : deepColor),
        life: 0,
        maxLife: (isHeavy ? 0.34 : 0.24) + Math.random() * 0.28,
        kind: 'streak',
        bounce: isHeavy || Math.random() < 0.45,
        floorY: GROUND_Y,
      });
    }

    // 4. Floating ember cinders or shadow wisps for lingering polish
    const wispCount = isHeavy ? 10 : 5;
    for (let i = 0; i < wispCount; i++) {
      state.particles.push({
        x: x + (Math.random() - 0.5) * 28,
        y: y + (Math.random() - 0.5) * 24,
        vx: dirX * (20 + Math.random() * 55) + (Math.random() - 0.5) * 35,
        vy: -(25 + Math.random() * 60),
        gravity: -18,
        drag: 0.95,
        size: 2.2 + Math.random() * 2.8,
        color: isEmber ? (Math.random() < 0.5 ? '#fde047' : '#f97316') : (Math.random() < 0.5 ? '#e9d5ff' : '#9333ea'),
        life: 0,
        maxLife: 0.42 + Math.random() * 0.35,
        kind: 'ember',
        bounce: false,
      });
    }
  }

  function sampleWeaponTrail(fighter) {
    const ab = fighter.activeAbility;
    if (!ab) return;
    const tr = ab.trail;
    if (!tr) return;
    const f = fighter.frame;
    const pf = fighter.prevFrame;

    if (fighter.id === 'tavian') {
      // Wind-up ignition glints & charge motes
      if (ab.id === 'basic' && pf < 6 && f >= 6) {
        const tip = getWorldAnchor(fighter, 'bladeTip');
        spawnGlint(tip.x, tip.y, '#fde68a', 22, 0.2);
      } else if (ab.id === 'skill') {
        if (pf < 5 && f >= 5) {
          const tip = getWorldAnchor(fighter, 'bladeTip');
          spawnGlint(tip.x, tip.y, '#fed7aa', 18, 0.16);
        }
        if (pf < 16 && f >= 16) {
          const tip = getWorldAnchor(fighter, 'bladeTip');
          spawnGlint(tip.x, tip.y, '#fde047', 28, 0.24);
          spawnChargeMotes(tip.x, tip.y, true, 5, 36);
        }
      } else if (ab.id === 'ultimate') {
        if (f >= 4 && f <= 14 && Math.random() < 0.72) {
          const mid = getWorldAnchor(fighter, 'bladeMid');
          spawnChargeMotes(mid.x, mid.y, true, 2, 54);
        }
        if (pf < 10 && f >= 10) {
          const tip = getWorldAnchor(fighter, 'bladeTip');
          spawnGlint(tip.x, tip.y, '#fef08a', 34, 0.28);
          spawnShockRing(fighter.x, GROUND_Y + 1, '#f97316', 54, 0.34, true, 2.0);
        }
      }

      let winIdx = -1;
      if (tr.windows) {
        winIdx = tr.windows.findIndex(([s, e]) => f >= s && f <= e);
      } else if (f >= tr.start && f <= tr.end) {
        winIdx = 0;
      }
      if (winIdx < 0) return;

      const tip = getWorldAnchor(fighter, 'bladeTip');
      const base = getWorldAnchor(fighter, 'bladeBase');
      const tid = `${fighter.id}-${ab.id}-${winIdx}-${fighter.trailRunId || 0}`;
      state.trails.push({
        id: tid,
        kind: tr.style,
        x1: base.x, y1: base.y,
        x2: tip.x,  y2: tip.y,
        life: 0,
        maxLife: tr.style === 'ember-sweep' ? 0.30 : 0.21,
      });

      // Trailing molten ember flecks along the cutting edge
      if (Math.random() < (tr.style === 'ember-sweep' ? 0.85 : 0.45)) {
        state.particles.push({
          x: tip.x + (Math.random() - 0.5) * 6,
          y: tip.y + (Math.random() - 0.5) * 6,
          vx: -28 + (Math.random() - 0.5) * 44,
          vy: -22 - Math.random() * 44,
          gravity: 35,
          drag: 0.96,
          size: tr.style === 'ember-sweep' ? (2.2 + Math.random() * 2.6) : (1.5 + Math.random() * 1.8),
          color: Math.random() < 0.5 ? '#fef08a' : '#f97316',
          life: 0, maxLife: 0.28 + Math.random() * 0.24,
          kind: 'ember',
          bounce: false,
        });
      }
    } else {
      // Violet Stalker wind-up glints, lunge wisps & claw trails
      if (ab.id === 'basic' && pf < 5 && f >= 5) {
        const p = getWorldAnchor(fighter, 'leadClaw');
        spawnGlint(p.x, p.y, '#e9d5ff', 22, 0.2);
      } else if (ab.id === 'skill') {
        if (f >= 3 && f <= 9 && Math.random() < 0.7) {
          const h = getWorldAnchor(fighter, 'hurt');
          spawnChargeMotes(h.x, h.y, false, 2, 48);
        }
        if (pf < 8 && f >= 8) {
          const p = getWorldAnchor(fighter, 'leadClaw');
          spawnGlint(p.x, p.y, '#d8b4fe', 28, 0.24);
          spawnShockRing(fighter.x + 12, GROUND_Y + 1, '#a855f7', 50, 0.3, true, 2.0);
        }
        if (pf < 21 && f >= 21) {
          spawnGroundDust(fighter.x - 16, GROUND_Y, 8, 52, 'rgba(147, 112, 189, 0.42)');
        }
      } else if (ab.id === 'ultimate') {
        if (pf < 24 && f >= 24) {
          const p = getWorldAnchor(fighter, 'leadClaw');
          spawnGlint(p.x, p.y, '#f5d0fe', 32, 0.26);
          spawnChargeMotes(p.x, p.y, false, 6, 42);
        }
        if (pf < 35 && f >= 35) {
          spawnGroundDust(fighter.x - 14, GROUND_Y, 9, 58, 'rgba(147, 112, 189, 0.44)');
        }
      }

      let activeAnchor = null;
      let winIdx = -1;
      if (tr.windows) {
        winIdx = tr.windows.findIndex(w => f >= w.start && f <= w.end);
        if (winIdx >= 0) activeAnchor = tr.windows[winIdx].boneAnchor;
      } else if (f >= tr.start && f <= tr.end) {
        winIdx = 0;
        activeAnchor = tr.boneAnchor || 'leadClaw';
      }
      if (!activeAnchor) return;
      const paw = getWorldAnchor(fighter, activeAnchor);
      const tid = `${fighter.id}-${ab.id}-${winIdx}-${fighter.trailRunId || 0}`;
      state.trails.push({
        id: tid,
        kind: tr.style,
        x1: paw.x + 16, y1: paw.y - 8,
        x2: paw.x - 12, y2: paw.y + 8,
        life: 0,
        maxLife: tr.style === 'violet-surge' ? 0.24 : 0.20,
      });

      if (Math.random() < 0.6) {
        state.particles.push({
          x: paw.x + (Math.random() - 0.5) * 10,
          y: paw.y + (Math.random() - 0.5) * 10,
          vx: 24 + (Math.random() - 0.5) * 40,
          vy: -16 - Math.random() * 34,
          gravity: 25,
          drag: 0.95,
          size: 1.8 + Math.random() * 2.2,
          color: Math.random() < 0.5 ? '#f5d0fe' : '#a855f7',
          life: 0, maxLife: 0.24 + Math.random() * 0.22,
          kind: 'ember',
          bounce: false,
        });
      }
    }
  }

  function emitAmbientMotes(fighter, dt) {
    if (fighter.clip === 'Idle' && Math.random() < dt * 4.2) {
      if (fighter.id === 'tavian') {
        const tip = getWorldAnchor(fighter, 'bladeMid');
        state.particles.push({
          x: tip.x + (Math.random() - 0.5) * 18,
          y: tip.y + (Math.random() - 0.5) * 10,
          vx: (Math.random() - 0.5) * 14,
          vy: -(16 + Math.random() * 24),
          gravity: -8,
          drag: 0.98,
          size: 1.4 + Math.random() * 1.4,
          color: Math.random() < 0.5 ? '#fde68a' : '#f97316',
          life: 0, maxLife: 0.65 + Math.random() * 0.45,
          kind: 'ember',
          bounce: false,
        });
      } else {
        const h = getWorldAnchor(fighter, 'hurt');
        state.particles.push({
          x: h.x + (Math.random() - 0.5) * 46,
          y: h.y - 6 + (Math.random() - 0.5) * 18,
          vx: (Math.random() - 0.5) * 12,
          vy: -(12 + Math.random() * 20),
          gravity: -6,
          drag: 0.98,
          size: 1.5 + Math.random() * 1.6,
          color: Math.random() < 0.5 ? '#e9d5ff' : '#a855f7',
          life: 0, maxLife: 0.7 + Math.random() * 0.5,
          kind: 'ember',
          bounce: false,
        });
      }
    }
  }

  function updateVfx(dt) {
    for (let i = state.trails.length - 1; i >= 0; i--) {
      state.trails[i].life += dt;
      if (state.trails[i].life >= state.trails[i].maxLife) state.trails.splice(i, 1);
    }
    for (let i = state.slashes.length - 1; i >= 0; i--) {
      state.slashes[i].life += dt;
      if (state.slashes[i].life >= state.slashes[i].maxLife) state.slashes.splice(i, 1);
    }
    for (let i = state.rings.length - 1; i >= 0; i--) {
      state.rings[i].life += dt;
      if (state.rings[i].life >= state.rings[i].maxLife) state.rings.splice(i, 1);
    }
    for (let i = state.groundDecals.length - 1; i >= 0; i--) {
      state.groundDecals[i].life += dt;
      if (state.groundDecals[i].life >= state.groundDecals[i].maxLife) state.groundDecals.splice(i, 1);
    }
    for (let i = state.glints.length - 1; i >= 0; i--) {
      state.glints[i].life += dt;
      if (state.glints[i].life >= state.glints[i].maxLife) state.glints.splice(i, 1);
    }
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      if (p.drag) {
        const d = Math.pow(p.drag, dt * 60);
        p.vx *= d;
        p.vy *= d;
      }
      if (p.bounce && p.y > p.floorY - 1 && p.vy > 0) {
        p.y = p.floorY - 1;
        p.vy = -p.vy * 0.42;
        p.vx *= 0.68;
      }
      if (p.life >= p.maxLife) state.particles.splice(i, 1);
    }
  }

  function drawGroundDecals(ctx) {
    if (!state.vfxEnabled || !state.groundDecals.length) return;
    ctx.save();
    for (const d of state.groundDecals) {
      const t = clamp(d.life / d.maxLife, 0, 1);
      const alpha = (1 - t) * (1 - t);
      const isEmber = d.kind === 'ember-scorch';
      ctx.save();
      ctx.translate(d.x, d.y);
      // Dark charred / shadow base
      const baseG = ctx.createRadialGradient(0, 0, 4, 0, 0, d.radius);
      baseG.addColorStop(0, isEmber ? `rgba(124, 45, 18, ${0.52 * alpha})` : `rgba(59, 7, 100, ${0.58 * alpha})`);
      baseG.addColorStop(0.6, isEmber ? `rgba(234, 88, 12, ${0.22 * alpha})` : `rgba(147, 51, 234, ${0.24 * alpha})`);
      baseG.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = baseG;
      ctx.beginPath();
      ctx.ellipse(0, 0, d.radius, d.radius * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();

      // Glowing fracture lines
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = isEmber ? `rgba(253, 186, 116, ${0.65 * alpha})` : `rgba(233, 213, 255, ${0.65 * alpha})`;
      ctx.lineWidth = 1.4;
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + 0.3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * d.radius * 0.72, Math.sin(a) * d.radius * 0.16);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawVfx(ctx) {
    ctx.save();

    // 1. Multi-layer additive weapon & triple-claw smear ribbons (grouped by trail id)
    if (state.trails.length >= 2) {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 1; i < state.trails.length; i++) {
        const a = state.trails[i - 1];
        const b = state.trails[i];
        if (a.id !== b.id) continue;
        const segLen = Math.hypot(b.x2 - a.x2, b.y2 - a.y2);
        if (segLen > 145) continue;
        const alpha = Math.pow(clamp(1 - b.life / b.maxLife, 0, 1), 1.3);
        const isEmber = b.kind.startsWith('ember') || b.kind.startsWith('forge') || b.kind.startsWith('cinder');
        const isHeavy = b.kind === 'ember-sweep' || b.kind === 'violet-surge' || b.kind === 'violet-assault';

        if (isEmber) {
          // Outer molten crimson-orange ribbon
          const grad = ctx.createLinearGradient(b.x1, b.y1, b.x2, b.y2);
          grad.addColorStop(0, `rgba(185, 28, 28, ${(isHeavy ? 0.16 : 0.08) * alpha})`);
          grad.addColorStop(0.55, `rgba(249, 115, 22, ${(isHeavy ? 0.58 : 0.40) * alpha})`);
          grad.addColorStop(1, `rgba(254, 240, 138, ${(isHeavy ? 0.82 : 0.62) * alpha})`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(a.x1, a.y1);
          ctx.lineTo(a.x2, a.y2);
          ctx.lineTo(b.x2, b.y2);
          ctx.lineTo(b.x1, b.y1);
          ctx.closePath();
          ctx.fill();

          // Incandescent white-gold razor cutting edge
          ctx.strokeStyle = `rgba(255, 251, 235, ${(isHeavy ? 0.95 : 0.84) * alpha})`;
          ctx.lineWidth = isHeavy ? 4.0 : 2.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(a.x2, a.y2);
          ctx.lineTo(b.x2, b.y2);
          ctx.stroke();
        } else {
          // Violet Stalker: shadowed amethyst smear + 3 distinct parallel razor claw streaks
          const grad = ctx.createLinearGradient(b.x1, b.y1, b.x2, b.y2);
          grad.addColorStop(0, `rgba(88, 28, 135, ${(isHeavy ? 0.24 : 0.14) * alpha})`);
          grad.addColorStop(0.6, `rgba(168, 85, 247, ${(isHeavy ? 0.52 : 0.36) * alpha})`);
          grad.addColorStop(1, `rgba(245, 208, 254, ${(isHeavy ? 0.72 : 0.56) * alpha})`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(a.x1, a.y1);
          ctx.lineTo(a.x2, a.y2);
          ctx.lineTo(b.x2, b.y2);
          ctx.lineTo(b.x1, b.y1);
          ctx.closePath();
          ctx.fill();

          // 3 razor-sharp parallel claw lines
          const offsets = [-7, 0, 7];
          for (let c = 0; c < offsets.length; c++) {
            const off = offsets[c];
            ctx.strokeStyle = c === 1
              ? `rgba(250, 245, 255, ${(isHeavy ? 0.94 : 0.82) * alpha})`
              : `rgba(216, 180, 254, ${(isHeavy ? 0.78 : 0.64) * alpha})`;
            ctx.lineWidth = c === 1 ? (isHeavy ? 2.8 : 2.0) : (isHeavy ? 1.8 : 1.3);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(a.x2 + off * 0.45, a.y2 + off);
            ctx.lineTo(b.x2 + off * 0.45, b.y2 + off);
            ctx.stroke();
          }
        }
      }
    }

    // 2. Wind-up ignition glints (4-point star flare)
    ctx.globalCompositeOperation = 'lighter';
    for (const g of state.glints) {
      const t = clamp(g.life / g.maxLife, 0, 1);
      const s = Math.sin(t * Math.PI);
      const r = g.radius * (0.55 + s * 0.65);
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.globalAlpha = s * 0.92;
      ctx.fillStyle = g.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, r, 2.2, 0, 0, Math.PI * 2);
      ctx.ellipse(0, 0, 2.2, r, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3. Expanding shockwave rings (upright & ground perspective)
    for (const r of state.rings) {
      const t = clamp(r.life / r.maxLife, 0, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      const rad = Math.max(4, r.maxRadius * eased);
      const alpha = (1 - t) * (1 - t);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = alpha * 0.85;
      ctx.lineWidth = Math.max(0.8, r.lineWidth * (1 - t * 0.7));
      ctx.beginPath();
      if (r.ground) {
        ctx.ellipse(r.x, r.y, rad, rad * 0.22, 0, 0, Math.PI * 2);
      } else {
        ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 4. Layered contact slash bursts & triple-claw tears
    ctx.globalCompositeOperation = 'lighter';
    for (const s of state.slashes) {
      const t = clamp(s.life / s.maxLife, 0, 1);
      const alpha = Math.pow(1 - t, 1.15);
      const r = s.radius * (0.65 + t * 0.55);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);

      // Compact radial heat/energy core (never blinds out contact pose)
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 0.75);
      g.addColorStop(0, s.coreColor);
      g.addColorStop(0.42, s.mainColor);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = alpha * 0.68;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.75, 0, Math.PI * 2);
      ctx.fill();

      if (s.clawTear) {
        // 3 crisp diagonal claw-tear blades
        const offs = [-9, 0, 9];
        for (let k = 0; k < offs.length; k++) {
          ctx.globalAlpha = alpha * (k === 1 ? 0.96 : 0.78);
          ctx.fillStyle = k === 1 ? s.coreColor : s.mainColor;
          ctx.beginPath();
          ctx.ellipse(0, offs[k], r * (k === 1 ? 1.18 : 0.92), s.heavy ? 3.2 : 2.1, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        if (s.cross) {
          ctx.rotate(-1.05);
          ctx.globalAlpha = alpha * 0.88;
          ctx.fillStyle = s.coreColor;
          ctx.beginPath();
          ctx.ellipse(0, 0, r * 1.1, 3.0, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Sharp blade cut-flare (+ optional cross-cut on Cinder Feint Hit 2)
        ctx.globalAlpha = alpha * 0.96;
        ctx.fillStyle = s.coreColor;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.25, s.heavy ? 4.6 : 3.0, 0, 0, Math.PI * 2);
        ctx.fill();
        if (s.cross) {
          ctx.rotate(-1.15);
          ctx.globalAlpha = alpha * 0.82;
          ctx.fillStyle = s.mainColor;
          ctx.beginPath();
          ctx.ellipse(0, 0, r * 0.95, 2.8, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 5. Particles (velocity-stretched spark streaks, embers, soft dust plumes)
    for (const p of state.particles) {
      const alpha = clamp(1 - p.life / p.maxLife, 0, 1);
      if (p.kind === 'dust') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = alpha * 0.52;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.65 + (1 - alpha) * 0.85), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'streak') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha * 0.95;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.0, p.size * (0.55 + alpha * 0.45));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.028, p.y - p.vy * 0.028);
        ctx.stroke();
      } else {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = alpha * 0.9;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.5 + alpha * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
  
  return {
    setFloor(y) { GROUND_Y = y; },
    sample(fighter, dt) {
      sampleWeaponTrail(fighter);
      emitAmbientMotes(fighter, dt);
    },
    move(fighter, distance, dt) {
      if (distance < 1.2 || Math.random() >= dt * 18) return;
      const hurt = fighter.anchor('hurt');
      state.particles.push({
        x: hurt.x, y: hurt.y + (Math.random() - .5) * 28,
        vx: Math.sign(-distance) * (fighter.id === 'tavian' ? 1 : -1) * (55 + Math.random() * 45),
        vy: (Math.random() - .5) * 12, gravity: 0, drag: .94, size: 1.8,
        color: fighter.id === 'tavian' ? 'rgba(251,146,60,.55)' : 'rgba(192,132,252,.55)',
        life: 0, maxLife: .22, kind: 'streak', bounce: false,
      });
    },
    cue(fighter, marker, shake) {
      const ember = fighter.id === 'tavian';
      const tint = ember ? null : 'rgba(154,124,198,.42)';
      if (marker.type === 'footstep') spawnGroundDust(fighter.x, GROUND_Y, 4, 34, tint);
      if (marker.type === 'brake_dust') {
        spawnGroundDust(fighter.x, GROUND_Y, 8, 52, tint);
        if (ember) for (let i = 0; i < 4; i++) {
          state.particles.push({
            x: fighter.x + 12, y: GROUND_Y - 2,
            vx: -35 - Math.random() * 55, vy: -25 - Math.random() * 35,
            gravity: 240, drag: .96, size: 1.8, color: '#fbbf24',
            life: 0, maxLife: .24, kind: 'streak', bounce: false,
          });
        }
      }
      if (marker.type === 'stun_flash') {
        const head = fighter.anchor('headTop');
        spawnShockRing(head.x, head.y, '#fde047', 30, .25, false, 1.8);
      }
      if (marker.type === 'ground_hit') {
        const x = fighter.x + (ember ? -28 : 28);
        spawnGroundDust(x, GROUND_Y, 14, 78);
        spawnShockRing(x, GROUND_Y + 1, 'rgba(203,213,225,.72)', 68, .34, true, 2.2);
        shake(4.2, 110);
      }
      if (marker.type === 'getup_dust') spawnGroundDust(fighter.x + (ember ? -14 : 14), GROUND_Y, 5, 32);
    },
    contact(attacker, target, targetGround, marker, direction) {
      const at = attacker.anchor(marker.anchor);
      spawnImpactBurst(at.x * .42 + target.x * .58, at.y * .42 + target.y * .58,
        marker.vfx, marker.intensity, direction);
      spawnGroundDust(targetGround.x, targetGround.y, 5, 38);
    },
    update: updateVfx,
    draw(ctx) {
      drawGroundDecals(ctx);
      drawVfx(ctx);
    },
    active: () => Object.values(state).some(layer => layer.length > 0),
  };
}
