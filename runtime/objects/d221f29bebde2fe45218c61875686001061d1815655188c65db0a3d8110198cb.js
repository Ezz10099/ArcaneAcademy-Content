import { createFireEffects, drawFireCharge, drawFireStunHalo } from './pyreth-varkai-effects.js';
import { createArcEffects, drawArcStunHalo, drawEchoGatherCue } from './dusk-echo-effects.js';

import { createEmberVioletEffects, drawEmberVioletStun } from './tavian-violet-effects.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const smooth = value => {
  const u = clamp(value, 0, 1);
  return u * u * (3 - 2 * u);
};
const fireFamily = family => family === 'pyreth' || family === 'denmother-varkai';
const ground = view => ({ x: view.container.x + view.body.x, y: view.container.y + view.body.y });
const point = (view, anchor = 'hurt') => {
  const rig = view.stage1Rig;
  const name = rig?.entry.anchors[anchor] ? anchor : 'hurt';
  const p = rig?.anchor(name) ?? {x: 0, y: view.body.y - 52 * view.depthScale};
  return {x: view.container.x + p.x, y: view.container.y + p.y};
};

const duskCuts = {
  rift: {radius: 46, thickness: 15, startAng: -1.3, endAng: .9, rot: -.1, outerColor: '#7c3aed', midColor: '#c084fc', coreColor: '#faf5ff', riftLine: true},
  phase: {radius: 52, thickness: 18, startAng: -1.4, endAng: .95, rot: -.25, outerColor: '#a21caf', midColor: '#e879f9', coreColor: '#ffffff', riftLine: true, dur: .30},
  phaseEcho: {radius: 44, thickness: 12, startAng: -1.1, endAng: .85, rot: .55, outerColor: '#6d28d9', midColor: '#c084fc', coreColor: '#faf5ff', dur: .26},
  first: {radius: 50, thickness: 16, startAng: -1.45, endAng: .8, rot: -.35, outerColor: '#7c3aed', midColor: '#c084fc', coreColor: '#ffffff', riftLine: true},
  second: {radius: 50, thickness: 16, startAng: -.9, endAng: 1.35, rot: .4, outerColor: '#6d28d9', midColor: '#a78bfa', coreColor: '#ffffff', riftLine: true},
  finale: {radius: 62, thickness: 22, startAng: -1.5, endAng: 1.05, rot: -.2, outerColor: '#86198f', midColor: '#f0abfc', coreColor: '#ffffff', riftLine: true, dur: .36},
  finaleEcho: {radius: 54, thickness: 16, startAng: -1.2, endAng: 1, rot: .65, outerColor: '#5b21b6', midColor: '#c084fc', coreColor: '#ffffff', riftLine: true, dur: .32},
};

export function createRosterPreviewEffects(scene, width, height) {
  const tracks = [];
  const reactions = new Map();
  const emberVioletTracks = new Map();
  let elapsed = 0;
  let hitstop = 0;
  let dim = 0;
  let texture;
  let image;
  let lighting;
  const key = 'arcane-roster-preview-effects';
  const shake = (magnitude, duration) => scene.cameras.main.shake(duration, magnitude / width * .35);
  const impact = (magnitude, freeze) => {
    shake(magnitude, 130);
    hitstop = Math.max(hitstop, freeze);
  };

  function saveReaction(view, kind, time, color) {
    if (!view || view.defeated) return;
    const layers = reactions.get(view) ?? {};
    layers[kind] = {life: time, duration: time, color};
    reactions.set(view, layers);
  }

  function makeTrack(view, fire = fireFamily(view.family), origin = ground(view)) {
    const facing = view.stage1Rig?.entry.nativeFacing ?? (view.side === 'enemy' ? -1 : 1);
    const direction = (view.approvedFacing || facing) * facing;
    const scale = view.depthScale || 1;
    const fx = fire ? createFireEffects(shake) : createArcEffects(impact);
    const toLocal = p => ({x: (p.x - origin.x) / (scale * direction), y: (p.y - origin.y) / scale});
    tracks.push({fx, fire, origin, direction, scale, waitsForResult: true});
    return {fx, toLocal};
  }

  function emberVioletTrack(view) {
    const rig = view.stage1Rig;
    const mirror = (view.approvedFacing || rig.entry.nativeFacing) * rig.entry.nativeFacing;
    const scale = view.depthScale || 1;
    let tracksByFacing = emberVioletTracks.get(view);
    if (!tracksByFacing) {
      tracksByFacing = new Map();
      emberVioletTracks.set(view, tracksByFacing);
    }
    let track = tracksByFacing.get(mirror);
    if (!track) {
      track = {fx: createEmberVioletEffects(), mirror, scale, previousFrame: -1, token: -1};
      tracksByFacing.set(mirror, track);
    }
    const local = p => ({x: p.x / (scale * mirror), y: p.y / scale});
    const floor = local(ground(view));
    track.fx.setFloor(floor.y);
    return {track, local, fighter: {
      id: rig.entry.emberViolet,
      x: floor.x,
      anchor: name => local(point(view, name)),
    }};
  }

  function bladeContact(actor, target, state, marker, index) {
    const {fx, toLocal} = makeTrack(actor, false);
    const hurt = toLocal(point(target));
    const hand = toLocal(point(actor, marker.anchor));
    let x = hurt.x - 10, y = hurt.y;
    let cut = duskCuts.rift, extra, intensity = 1, shakeSize = 4.2, freeze = 42;
    if (state === 'attack') {
      x = (hand.x + hurt.x) * .5;
      y = (hand.y + hurt.y) * .5;
    } else if (state === 'skill') {
      x = hurt.x - 12;
      cut = duskCuts.phase;
      extra = duskCuts.phaseEcho;
      intensity = 1.35;
      shakeSize = 6.8;
      freeze = 68;
    } else {
      [cut, intensity, shakeSize, freeze] = [
        [duskCuts.first, 1.15, 5.5, 50],
        [duskCuts.second, 1.15, 5.5, 50],
        [duskCuts.finale, 1.6, 9, 85],
      ][Math.min(index, 2)];
      if (index >= 2) {
        x = hurt.x - 14;
        y = hurt.y - 4;
        extra = duskCuts.finaleEcho;
      }
    }
    fx.spawnCrescentSlash(x, y, cut);
    if (extra) fx.spawnCrescentSlash(x + 6, y + 4, extra);
    fx.spawnImpactBurst(hurt.x, hurt.y, cut.midColor, '#ffffff', intensity);
    saveReaction(target, 'flash', state === 'attack' ? 140 : 180, cut.midColor);
    impact(shakeSize, freeze);
  }

  function contact(actor, target, state, marker, onHit, index = 0) {
    if (!target || target.defeated) { onHit(); return; }
    if (actor.family === 'venomWeaver') {
      saveReaction(target, 'flash', 145, state === 'skill' ? '#eef5ef' : '#bef268');
      onHit();
      return;
    }
    if (actor.stage1Rig?.entry.emberViolet) {
      const {track, local, fighter} = emberVioletTrack(actor);
      const hit = actor.stage1Rig.entry.authoredEffects[state].markers.find(hit => hit.frame === marker.frame);
      if (hit) {
        const floor = local(ground(target));
        track.fx.setFloor(floor.y);
        track.fx.contact(fighter, local(point(target)), floor, hit, actor.stage1Rig.entry.nativeFacing);
        saveReaction(target, 'flash', 150, '#ffffff');
        impact(hit.shake, hit.hitStopMs);
      }
      onHit();
      return;
    }
    if (actor.family === 'dusk') {
      bladeContact(actor, target, state, marker, index);
      onHit();
      return;
    }

    // Floor effects follow the target's lane on area casts. Muzzle and claw
    // anchors are sampled from the live rig after applying its marker pose.
    const useTargetGround = state === 'ultimate' && fireFamily(actor.family) || state === 'skill' && actor.family === 'pyreth';
    const anchor = ground(actor);
    const origin = useTargetGround ? {x: anchor.x, y: ground(target).y} : anchor;
    const {fx, toLocal} = makeTrack(actor, fireFamily(actor.family), origin);
    const source = toLocal(point(actor, marker.anchor));
    const targetPoint = () => toLocal(point(target));
    const targetGround = toLocal(ground(target));
    const hurt = targetPoint();
    function finish(color, status, shakeSize = 0, freeze = 0) {
      saveReaction(target, 'flash', 160, color);
      if ((status === 'burn' && target.previousBurn) || (status === 'chill' && target.previousChill)) {
        saveReaction(target, status, 3600, color);
      }
      if (shakeSize || freeze) impact(shakeSize, freeze);
      onHit();
    }

    if (actor.family === 'wild-magic-echo') {
      const finale = state === 'ultimate' && index === 2;
      fx.spawnProjectile(source, targetPoint, finale, () => finish(finale ? '#fae8ff' : '#e0f7ff'));
    } else if (actor.family === 'pyreth') {
      if (state === 'attack') {
        fx.addFloorLight(25, 85, 249, 115, 22, .35, 200);
        fx.spawnEmberBolt(source, hurt, () => finish('#fff5de', null, 0, 32), targetPoint);
      } else if (state === 'skill') {
        fx.spawnIgniteLance(source, hurt, () => finish('#fff5de', 'burn', 2.2, 40));
      } else {
        fx.spawnConflagration(28, targetGround.x, () => finish('#fff5de', 'burn', 0, 42));
      }
    } else if (state === 'ultimate') {
      fx.spawnWinterHowl(source, -32, targetGround.x, () => finish('#e0f2fe', 'chill', 0, 36));
    } else {
      fx.spawnRazorClawSlash(source.x * .55 + hurt.x * .45, source.y * .5 + (hurt.y + 38) * .5);
      finish('#e0f2fe', null, 2.2, 38);
    }
  }

  function cue(view, marker, phaseTarget) {
    const {type} = marker;
    if (['impact', 'release'].includes(type)) return;
    if (view.stage1Rig?.entry.emberViolet) {
      const {track, fighter} = emberVioletTrack(view);
      track.fx.cue(fighter, marker, shake);
      return;
    }
    const {fx, toLocal} = makeTrack(view);
    if (type === 'stun_flash') {
      saveReaction(view, 'flash', 140, '#fef08a');
      impact(3.2, 30);
    } else if (fireFamily(view.family)) {
      if (type === 'footstep') fx.spawnFootDust(0, -view.stage1Rig.entry.nativeFacing);
      if (type === 'ground_hit') {
        fx.spawnLandingDust(view.family === 'pyreth' ? -12 : 10);
        shake(2.4, 150);
      }
    } else if (view.family === 'dusk') {
      if (['phase_out', 'phase_in', 'phase_return', 'nf_start'].includes(type)) {
        const x = type === 'phase_in' && phaseTarget ? toLocal(ground(phaseTarget)).x * .15 : 0;
        fx.spawnRiftPortal(x, -72, type === 'phase_in' ? 1.15 : type === 'phase_return' ? .85 : 1.05);
      } else if (type === 'passive_proc' || type === 'blade_flourish') {
        for (const name of ['attack', 'offAttack']) {
          const tip = toLocal(point(view, name));
          fx.spawnImpactBurst(tip.x, tip.y, name === 'attack' ? '#e879f9' : '#a78bfa', '#ffffff', .6);
        }
      } else if (['step_dust', 'enter_brake', 'brake_dust', 'ground_hit'].includes(type)) {
        const landing = type === 'ground_hit';
        fx.spawnGroundDust(landing ? -18 : 12, 0, landing ? -1 : 1, landing ? 1.45 : 1.25);
        if (landing) impact(4.5, 30);
      }
    } else if (['enter_hover_brake', 'hover_brake', 'echo_lift'].includes(type)) {
      fx.spawnUpdraftPulse(0, 2, type === 'echo_lift' ? '#7dd3fc' : '#56ccf2');
    } else if (type === 'ground_hit') {
      fx.spawnGroundDust(14, 0, 1, 1.35);
      fx.spawnParticles(8, -12, 10, {
        baseAngle: -Math.PI / 2, spread: 2.2, minSpd: 45, maxSpd: 130,
        color: ['#bae6fd', '#56ccf2', '#818cf8'], shape: 'shard', gravity: 180,
      });
      impact(4.8, 35);
    }
  }

  function drawReaction(ctx, view, layers, delta) {
    const floor = ground(view);
    const hurt = point(view);
    for (const [kind, layer] of Object.entries(layers)) {
      layer.life -= delta;
      if (layer.life <= 0 || view.defeated || (kind === 'burn' && !view.previousBurn) || (kind === 'chill' && !view.previousChill)) {
        if (kind === 'flash') view.stage1Rig?.previewFlash?.(layer.color, 0);
        delete layers[kind];
        continue;
      }
      if (kind === 'flash') {
        const alpha = layer.life / layer.duration;
        if (fireFamily(view.family) || !view.stage1Rig?.entry.previewRig || view.stage1Rig.entry.emberViolet) {
          ctx.save();
          ctx.globalAlpha = alpha * .45;
          const glow = ctx.createRadialGradient(hurt.x, hurt.y, 4, hurt.x, hurt.y, 42);
          glow.addColorStop(0, layer.color);
          glow.addColorStop(1, 'transparent');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(hurt.x, hurt.y, 42, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          view.stage1Rig.previewFlash(layer.color, alpha);
        }
        continue;
      }
      const burn = kind === 'burn';
      const rgb = burn ? '249, 115, 22' : '125, 211, 252';
      const alpha = .23 * (.65 + .35 * Math.sin(elapsed * (burn ? .014 : .009)));
      const glow = ctx.createRadialGradient(floor.x, floor.y, 4, floor.x, floor.y, 55);
      glow.addColorStop(0, `rgba(${rgb}, ${alpha})`);
      glow.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(floor.x, floor.y, 55, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      if (!burn) {
        const rim = ctx.createRadialGradient(hurt.x, hurt.y, 6, hurt.x, hurt.y, 48);
        rim.addColorStop(0, 'rgba(186,230,253,.14)');
        rim.addColorStop(1, 'rgba(56,189,248,0)');
        ctx.fillStyle = rim;
        ctx.beginPath(); ctx.arc(hurt.x, hurt.y, 48, 0, Math.PI * 2); ctx.fill();
      }
      if (Math.random() < delta * (burn ? .022 : .02)) {
        const {fx, toLocal} = makeTrack(view, true);
        tracks.at(-1).waitsForResult = false;
        const p = toLocal(hurt);
        fx.spawnParticle({
          x: p.x + (Math.random() - .5) * 56, y: p.y + (Math.random() - .5) * 40,
          vx: (Math.random() - .5) * 22, vy: burn ? -75 : 22, size: 2.8,
          maxLife: burn ? 400 : 530, core: burn ? '#fffbeb' : '#e0f2fe',
          glow: burn ? '#f97316' : '#38bdf8', shape: burn ? 'spark' : 'flake', gravity: 0,
        });
      }
    }
    if (!Object.keys(layers).length) reactions.delete(view);
  }

  function update(delta, views) {
    elapsed += delta;
    const relevant = views.filter(view => view.stage1Rig?.entry.previewRig && !view.defeated);
    let desiredDim = 0;
    const charging = relevant.filter(view => {
      if (view.family === 'dusk') {
        if (view.state === 'ultimate') desiredDim = Math.max(desiredDim, .42);
        if (view.state === 'skill') desiredDim = Math.max(desiredDim, .24);
        return view.stage1Rig.player.getState().startsWith('stun');
      } else if (view.family === 'wild-magic-echo' && view.stage1Rig.player.getState() === 'ultimate') {
        desiredDim = Math.max(desiredDim, .30);
      }
      const state = view.stage1Rig.player.getState();
      return state.startsWith('stun') || state === 'ultimate' || state === 'attack' || state === 'skill';
    });
    dim += (desiredDim - dim) * Math.min(1, delta * .007);
    if (dim > .004 && !lighting) {
      lighting = scene.add.rectangle(0, 0, width, height, 0x03050f).setOrigin(0).setDepth(25);
    }
    lighting?.setAlpha(dim).setVisible(dim > .004);
    for (const view of relevant) {
      const rig = view.stage1Rig;
      if (!rig.entry.emberViolet || !scene.combatStarted || delta <= 0) continue;
      const {track, fighter} = emberVioletTrack(view);
      const frame = rig.player.getFrame();
      const newAction = track.token !== view.motionToken;
      const prevFrame = newAction ? -1 : track.previousFrame;
      const state = rig.player.getState();
      if (frame !== prevFrame || state === 'idle') {
        track.fx.sample({...fighter,
          clip: rig.player.getClipName(), frame, prevFrame,
          activeAbility: rig.entry.authoredEffects[state], trailRunId: view.motionToken,
        }, delta / 1000);
      }
      track.previousFrame = frame;
      track.token = view.motionToken;
    }
    const emberVioletActive = [...emberVioletTracks.values()].some(group =>
      [...group.values()].some(track => track.fx.active()));
    if (!charging.length && !tracks.length && !reactions.size && !emberVioletActive) {
      image?.setVisible(false);
      return;
    }
    if (!texture) {
      texture = scene.textures.createCanvas(key, width, height);
      image = scene.add.image(0, 0, key).setOrigin(0).setDepth(2075).setName(key);
      image.once('destroy', () => { if (scene.textures?.exists(key)) scene.textures.remove(key); });
    }
    image.setVisible(true);
    const ctx = texture.context;
    ctx.clearRect(0, 0, width, height);
    for (const view of charging) {
      const floor = ground(view);
      const rig = view.stage1Rig;
      const state = rig.player.getState();
      const actor = {
        family: view.family,
        frame: rig.player.getFrame(),
        state: view.family === 'pyreth' ? ({skill: 'ignite', ultimate: 'conflagration'}[state] ?? state)
          : state === 'ultimate' ? view.family === 'denmother-varkai' ? 'howl' : 'surge' : state,
        x: 0,
        getWorldAnchor(name) {
          const p = point(view, name);
          return {x: (p.x - floor.x) / view.depthScale, y: (p.y - floor.y) / view.depthScale};
        },
      };
      ctx.save();
      ctx.translate(floor.x, floor.y);
      ctx.scale(view.depthScale, view.depthScale);
      if (state.startsWith('stun')) {
        if (fireFamily(view.family)) drawFireStunHalo(ctx, actor.getWorldAnchor('overhead'), elapsed);
        else if (rig.entry.emberViolet) drawEmberVioletStun(ctx, actor.getWorldAnchor('headTop'), elapsed / 1000);
        else drawArcStunHalo(ctx, actor.getWorldAnchor('headTop'), elapsed / 1000);
      } else if (fireFamily(view.family)) drawFireCharge(ctx, actor, elapsed);
      else if (view.family === 'wild-magic-echo') drawEchoGatherCue(ctx, actor, elapsed / 1000);
      ctx.restore();
    }
    // Detach callbacks from iteration. A projectile landing can enqueue a new effect.
    for (const entry of tracks.slice()) {
      const {fx, fire, origin, direction, scale} = entry;
      fx.update(fire ? delta : delta / 1000);
      ctx.save();
      ctx.translate(origin.x, origin.y);
      ctx.scale(direction * scale, scale);
      fx.draw(ctx, elapsed);
      ctx.restore();
    }
    for (let i = tracks.length - 1; i >= 0; i--) if (!tracks[i].fx.active()) tracks.splice(i, 1);
    for (const group of emberVioletTracks.values()) {
      for (const {fx, mirror, scale} of group.values()) {
        if (!fx.active()) continue;
        fx.update(delta / 1000);
        ctx.save();
        ctx.scale(mirror * scale, scale);
        fx.draw(ctx);
        ctx.restore();
      }
    }
    for (const [view, layers] of reactions) drawReaction(ctx, view, layers, delta);
    texture.refresh();
  }

  function duskMotion(view, frame, delta, ghost) {
    const motion = view.previewMotion;
    if (!motion || !motion.targets.length) return;
    const state = view.state;
    const targetPosition = (index, rear) => {
      const target = motion.targets[Math.min(index, motion.targets.length - 1)];
      const gap = 45 * view.depthScale;
      return {
        x: clamp(target.container.x + motion.facing * (rear ? gap : -gap), 28, width - 28),
        y: target.container.y,
      };
    };
    const home = view.container;
    let from = home, to = home, u = 1, alpha = 1, tint, interval = 45;
    if (state === 'attack') {
      to = targetPosition(0, false);
      if (Math.abs(to.x - home.x) > 95 * view.depthScale) to = home;
      u = frame < 8 ? smooth(frame / 8) : frame <= 16 ? 1 : 1 - smooth((frame - 16) / 12);
      if (frame > 1 && frame < 8) tint = 0x8b5cf6;
    } else if (state === 'skill') {
      const rear = targetPosition(0, true);
      const windup = {x: home.x + 24 * view.depthScale * motion.facing, y: home.y};
      if (frame < 7) { to = windup; u = smooth(frame / 7); }
      else if (frame < 11) {
        from = windup; to = rear; u = smooth((frame - 7) / 4);
        alpha = 1 - u * .92; tint = 0xd946ef; interval = 25;
      } else if (frame < 26) {
        to = rear;
        alpha = .08 + smooth((frame - 11) / 3) * .92;
      } else if (frame < 32) {
        from = rear; u = smooth((frame - 26) / 6);
        alpha = 1 - Math.sin(u * Math.PI) * .78; tint = 0xa855f7; interval = 30;
      }
    } else if (state === 'ultimate') {
      const start = targetPosition(0, true), middle = targetPosition(1, false), end = targetPosition(2, true);
      if (frame < 9) { to = start; u = smooth(frame / 9); }
      else if (frame < 18) to = start;
      else if (frame < 22) { from = start; to = middle; u = smooth((frame - 18) / 4); }
      else if (frame < 31) to = middle;
      else if (frame < 36) { from = middle; to = end; u = smooth((frame - 31) / 5); }
      else if (frame < 46) to = end;
      else { from = end; u = smooth((frame - 46) / 10); }
      if (u < 1 && frame < 46) { alpha = 1 - Math.sin(u * Math.PI) * .45; tint = 0xc084fc; interval = 28; }
    }
    const x = from.x + (to.x - from.x) * u;
    const y = from.y + (to.y - from.y) * u;
    view.body.setPosition(view.bodyBaseX + x - home.x, view.bodyBaseY + y - home.y).setAlpha(alpha);
    if (state !== 'attack') {
      const opponent = motion.targets[state === 'skill' || frame < 18 ? 0 : frame < 31 ? 1 : 2] ?? motion.targets[0];
      view.stage1Rig.setFacing(Math.sign(opponent.container.x - x) || motion.facing);
    }
    if (tint && delta > 0) {
      motion.ghostElapsed += delta;
      if (motion.ghostElapsed >= interval) {
        motion.ghostElapsed = 0;
        ghost(tint);
      }
    }
  }

  return {
    cue, contact, update, duskMotion,
    approach(view, distance, delta) {
      const {track, fighter} = emberVioletTrack(view);
      track.fx.move(fighter, distance / track.scale, delta / 1000);
    },
    areaReaction(view, family) {
      if (family === 'tavian') {
        saveReaction(view, 'flash', 150, '#ffffff');
        return;
      }
      const fire = family === 'pyreth';
      const color = fire ? '#fff5de' : '#e0f2fe';
      saveReaction(view, 'flash', 160, color);
      if (fire ? view.previousBurn : view.previousChill) {
        saveReaction(view, fire ? 'burn' : 'chill', 3600, color);
      }
    },
    flash(view) { saveReaction(view, 'flash', 160, '#fff5de'); },
    active: () => tracks.some(track => track.waitsForResult),
    animationDelta(delta) {
      const stopped = Math.min(delta, hitstop);
      hitstop -= stopped;
      return delta - stopped;
    },
  };
}
