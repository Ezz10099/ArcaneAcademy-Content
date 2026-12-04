import { createStage2RigVfx } from './stage2-rig-vfx.js';
// Host-owned presentation adapter for the approved Stage 1 projects.
import { STAGE1_PROJECTS, STAGE1_MANIFEST } from './stage1-rig-data.js';
import { getPartTransforms, getAnchor, getBoneWorld, getClip, samplePose, solvePin, blendPose, wrapAngle } from './stage1-rig-core.js';
import { createAnimationPlayer } from './stage1-animation-player.js';
import { approvedRigFamily } from './approved-character-art.js';
// Lab choreography. Each row is time, hip shift, compression and local joint angles.
const LAB_STUN = {
  cinder: {
    legs: ['farKnee', 'nearKnee'],
    joints: ['torso', 'head', 'nearArm', 'nearElbow', 'farArm', 'farElbow', 'scarf'],
    keys: [
      [0,    0,   0,   0,   0,   0,   0,   0,   0,   0],
      [.06, -9,   8, -17, -16, -24,  13,  11, -10,  11],
      [.18, -5,  15,  10,  21, -14,  16, -12,  19, -13],
      [.37, -3,  12,   7,  17, -10,  12,  -9,  14,  -5],
      [.54, -5,  15,  11,  22, -15,  15, -12,  17,  -7],
      [.68, -2,  11,   5,  15,  -9,  11,  -7,  12,  -4],
      [.85,  1,   5,  -3,   3,   6,   5,   3,   4,   2],
      [1,    0,   0,   0,   0,   0,   0,   0,   0,   0],
    ],
  },
  forestScout: {
    legs: ['farShin', 'nearShin'],
    joints: ['torso', 'head', 'nearUpperArm', 'nearForearm', 'farUpperArm', 'farForearm', 'nearEar'],
    keys: [
      [0,    0,   0,   0,   0,   0,   0,   0,   0,   0],
      [.05,  5,   6,  15,  19,  20, -19, -18,  13, -22],
      [.16,  2,  12, -13, -24,  -9,  24,   9, -19,  16],
      [.29,  1,   9,  -8, -17,  -5,  19,   5, -13,  10],
      [.44,  3,  12, -11, -21,  -8,  23,   8, -16,  13],
      [.60,  1,   8,  -6, -13,  -3,  15,   4, -10,   6],
      [.81, -1,   4,   3,   4,   5,   5,  -4,  -3,  -4],
      [1,    0,   0,   0,   0,   0,   0,   0,   0,   0],
    ],
  },
};

const families = Object.keys(STAGE1_PROJECTS);
export function battleRigFamily(unit) {
  if (unit?.heroDefId === 'hero_yssa_driftborn' && unit.side !== 'enemy') return 'yssa';
  if (unit?.name === 'Briar Guard' && unit.side !== 'player') return 'briarGuard';
  const previewFamily = families.find(family => {
    const entry = entryFor(family);
    return entry.previewRig && (unit?.side === 'enemy'
      ? entry.enemyName === unit.name
      : entry.heroDefId && entry.heroDefId === unit?.heroDefId);
  });
  return previewFamily || approvedRigFamily(unit);
}
const entryFor = family => STAGE1_MANIFEST.characters[family];
const textureKey = (family, i) => 'stage1-skeletal-' + family + '-' + i;
export function stage1Eligible(battle, reducedMotion = false) {
  return !reducedMotion && [...(battle?.player || []), ...(battle?.enemies || [])].some(battleRigFamily);
}
export function preloadStage1Rigs(scene, encounter) {
  const selected = new Set([...(encounter?.player || []), ...(encounter?.enemies || [])].map(battleRigFamily));
  if (!encounter?.deployment) {
    for (const family of selected) {
      const entrance = entryFor(family)?.entranceRig;
      if (entrance) selected.add(entrance);
    }
  }
  for (const family of families.filter(family => !entryFor(family).previewRig || selected.has(family))) STAGE1_PROJECTS[family].art.forEach((part, i) => {
    const key = textureKey(family, i);
    if (!scene.textures.exists(key)) scene.load.image(key, part.src);
  });
}
export function stage1TexturesReady(scene, family) {
  if (family) return Boolean(STAGE1_PROJECTS[family] && STAGE1_PROJECTS[family].art.every((_, i) => scene.textures.exists(textureKey(family, i))));
  return families.every(f => stage1TexturesReady(scene, f));
}
export function createStage1Rig(scene, family, facing, offsetY = 35, scaleFactor = 1) {
  const project = STAGE1_PROJECTS[family], entry = entryFor(family);
  if (!project || !entry || !stage1TexturesReady(scene, family)) return null;
  const scale = entry.scale * scaleFactor;
  let mirror = facing === entry.nativeFacing ? 1 : -1;
  const body = scene.add.container(0, offsetY);
  try {
    const visual = scene.add.container(-entry.groundAnchor.x * scale * mirror, -entry.groundAnchor.y * scale)
      .setScale(scale * mirror, scale);
    body.add(visual);
    const parts = project.art.map((part,i) => {
      const image = scene.add.image(0, 0, textureKey(family, i))
        .setOrigin(part.px / 100, part.py / 100)
        .setDisplaySize(part.width, part.height ?? part.width * part.ih / part.iw);
      visual.add(image);
      return image;
    });
    const emberIndex = family === 'pyreth' ? project.art.findIndex(part => part.bone === 'ember') : -1;
    const flashParts = family === 'dusk' || family === 'wild-magic-echo' ? parts.map(part =>
      scene.add.image(0, 0, part.texture.key).setOrigin(part.originX, part.originY)
        .setScale(part.scaleX, part.scaleY).setBlendMode('ADD').setVisible(false)
    ) : [];
    if (flashParts.length) visual.add(flashParts);
    let timeMs = 0;
    function previewFlash(tint, alpha) {
      const color = Number.parseInt(tint.slice(1), 16);
      flashParts.forEach(part => part.setVisible(alpha > .02).setAlpha(alpha * .55).setTintFill(color));
    }
    function captureGhost(x, y, tint) {
      const ghost = scene.add.container(x + body.x, y + body.y).setAlpha(.36);
      for (const part of parts) {
        const copy = scene.add.image(visual.x + part.x * visual.scaleX, visual.y + part.y * visual.scaleY, part.texture.key)
          .setOrigin(part.originX, part.originY).setBlendMode('ADD')
          .setRotation(mirror * part.rotation)
          .setScale(part.scaleX * visual.scaleX, part.scaleY * visual.scaleY);
        copy.setTintFill(tint);
        ghost.add(copy);
      }
      return ghost;
    }
    const isYassa = family === 'yssa';
    const stage2Vfx = isYassa || family === 'briarGuard' ? createStage2RigVfx(scene, body, family, scaleFactor) : null;
    const player = createAnimationPlayer({project, manifestEntry: entry, initialState: entry.initialState});
    let lastPose = player.getPose();
    const recoilBones = ['head', 'scarf', 'scarfTail', 'farUpperArm', 'farForearm', 'nearUpperArm', 'nearForearm'];
    const recoil = isYassa ? {
      indices: project.rig.flatMap((bone, index) => recoilBones.includes(bone.id) ? [index] : []),
      rest: samplePose(project, entry.states.hit.clip, 0),
      frame: null,
      angles: [],
      previousAngles: [],
    } : null;
    function reactToHit() {
      recoil.previousAngles = recoil.angles;
      recoil.frame = 0;
    }
    function stepRecoil(dt) {
      if (recoil?.frame == null) return;
      recoil.frame += dt * project.fps / 750;
      const sample = samplePose(project, entry.states.hit.clip, recoil.frame);
      const blend = Math.min(1, recoil.frame / 3);
      recoil.angles = recoil.indices.map((index, i) =>
        (recoil.previousAngles[i] ?? 0) * (1 - blend)
        + wrapAngle(sample.a[index] - recoil.rest.a[index]));
      if (recoil.frame >= getClip(project, entry.states.hit.clip).durationFrames) recoil.frame = null;
    }
    function point(name, pose = lastPose) {
      return getAnchor(project,pose,entry.anchors[name]);
    }
    function previewAnchor(name) {
      let p;
      if (name === 'arrowTip') {
        const top = point('bowTop'), bottom = point('bowBot');
        p = { x: (top.x + bottom.x) / 2 + 8 / entry.scale, y: (top.y + bottom.y) / 2 };
      } else if (name === 'stunHalo') {
        const head = getBoneWorld(project, lastPose).find(bone => bone.id === 'head');
        p = { x: head.ex, y: head.ey - 16 };
      } else {
        p = point(name);
      }
      return {x: (p.x - entry.groundAnchor.x) * entry.scale, y: (p.y - entry.groundAnchor.y) * entry.scale};
    }
    function applyPose(pose) {
      if (recoil?.frame != null) {
        const angles = [...pose.a];
        recoil.indices.forEach((index, i) => { angles[index] += recoil.angles[i] ?? 0; });
        pose = {...pose, a: angles};
      }
      lastPose = pose;
      getPartTransforms(project, pose).forEach((tr, i) => {
        const rotation = tr.angle * Math.PI / 180;
        const part = parts[i];
        part.setPosition(tr.x, tr.y).setRotation(rotation);
        flashParts[i]?.setPosition(tr.x, tr.y).setRotation(rotation);
        if (i !== emberIndex) return;
        const state = player.getState(), frame = player.getFrame();
        const limits = {attack: [14, 21, .88, .34, .20], skill: [13, 20, .85, .50, .30], ultimate: [18, 26, .95, .75, .25]};
        const range = limits[state];
        let scale = 1, alpha = 1;
        if (range && frame < range[0]) {
          scale = range[2] + range[3] * frame / range[0];
        } else if (range && frame < range[1]) {
          const blend = (frame - range[0]) / (range[1] - range[0]);
          alpha = range[4] + (state === 'attack' ? .58 : 1 - range[4]) * blend;
          if (state === 'attack') scale = .65 + .35 * blend;
        } else if (state === 'stun' || state === 'knockdown') {
          alpha = .42;
          scale = .70;
        } else if (!range) {
          scale = .96 + .07 * Math.sin(timeMs * .007);
        }
        const width = project.art[i].width, height = project.art[i].height;
        const dx = width * .5 * (1 - scale), dy = height * .75 * (1 - scale);
        part.setDisplaySize(width * scale, height * scale).setAlpha(alpha)
          .setPosition(tr.x + dx * Math.cos(rotation) - dy * Math.sin(rotation),
            tr.y + dx * Math.sin(rotation) + dy * Math.cos(rotation));
      });
      stage2Vfx?.render(player.getFrame(), player.getState(), previewAnchor, mirror);
    }
    function anchor(name) {
      const p = previewAnchor(name);
      return {x:body.x + p.x * scaleFactor * mirror, y:body.y + p.y * scaleFactor};
    }
    let labStun;
    function playLabStun(duration, onComplete) {
      const choreography = LAB_STUN[family];
      if (!choreography) return false;
      const source = lastPose;
      const guard = player.play('idle', { blendMs: 0 });
      const world = getBoneWorld(project, guard);
      const pins = choreography.legs.map(id => {
        const index = project.rig.findIndex(bone => bone.id === id);
        const foot = world.find(bone => bone.id === (id.startsWith('near') ? 'nearFoot' : 'farFoot'));
        return { id, x: world[index].ex, y: world[index].ey, sign: Math.sign(wrapAngle(guard.a[index])), footAngle: foot.a };
      });
      labStun = {
        source, guard, pins, keys: choreography.keys, elapsed: 0, duration, onComplete,
        joints: choreography.joints.map(id => project.rig.findIndex(bone => bone.id === id)),
      };
      return true;
    }
    function updateLabStun(dt) {
      const motion = labStun;
      motion.elapsed += dt;
      const progress = motion.elapsed / motion.duration;
      if (progress >= 1) {
        labStun = null;
        applyPose(motion.guard);
        motion.onComplete();
        return;
      }
      const next = motion.keys.findIndex(key => key[0] > progress);
      const from = motion.keys[next - 1], to = motion.keys[next];
      const t = (progress - from[0]) / (to[0] - from[0]);
      const eased = t * t * (3 - 2 * t);
      const value = index => from[index] + (to[index] - from[index]) * eased;
      const pose = { ...motion.guard, x: motion.guard.x + value(1), y: motion.guard.y + value(2), a: [...motion.guard.a] };
      motion.joints.forEach((index, joint) => { pose.a[index] += value(joint + 3); });
      motion.pins.forEach(pin => solvePin(project, pose, pin.id, pin));
      // Blend out of whatever action was interrupted, then hold the planted guard contacts.
      applyPose(blendPose(motion.source, pose, progress / .11));
    }
    function play(state, options) {
      labStun = null;
      if (recoil && (state === 'knockdown' || state === 'defeat')) {
        recoil.frame = null;
        recoil.angles = [];
      }
      applyPose(player.play(state, options));
    }
    function update(dt) {
      timeMs += dt;
      stage2Vfx?.advance(dt);
      stepRecoil(dt);
      if (labStun) updateLabStun(dt);
      else applyPose(player.update(dt));
    }
    function move(distance, dt) {
      timeMs += dt;
      stage2Vfx?.advance(dt);
      stepRecoil(dt);
      applyPose(player.advanceByDistance(distance / scaleFactor, dt));
    }
    function setFacing(next) {
      mirror = next === entry.nativeFacing ? 1 : -1;
      visual.setPosition(-entry.groundAnchor.x * scale * mirror, -entry.groundAnchor.y * scale).setScale(scale * mirror,scale);
    }
    function duration(state) { return getClip(project,entry.states[state].clip).durationFrames*1000/project.fps; }
    applyPose(lastPose);
    return {playLabStun,body,project,entry,player,applyPose,anchor,play,update,move,duration,setFacing,scaleFactor,stage2Vfx,previewFlash,captureGhost,reactToHit:recoil ? reactToHit : null};
  } catch (error) {
    body.destroy();
    throw error;
  }
}
