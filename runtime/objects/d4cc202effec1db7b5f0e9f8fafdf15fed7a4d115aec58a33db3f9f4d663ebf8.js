// Host-owned presentation adapter for the approved Stage 1 projects.
import { STAGE1_PROJECTS, STAGE1_MANIFEST } from './stage1-rig-data.js';
import { getPartTransforms, getAnchor, getClip } from './stage1-rig-core.js';
import { createAnimationPlayer } from './stage1-animation-player.js';
import { approvedRigFamily } from './approved-character-art.js';
const families = Object.keys(STAGE1_PROJECTS);
export function battleRigFamily(unit) {
  if (unit?.heroDefId === 'hero_yssa_driftborn' && unit.side !== 'enemy') return 'yssa';
  if (unit?.name === 'Briar Guard' && unit.side !== 'player') return 'briarGuard';
  return approvedRigFamily(unit);
}
const entryFor = family => STAGE1_MANIFEST.characters[family];
const textureKey = (family, i) => 'stage1-skeletal-' + family + '-' + i;
export function stage1Eligible(battle, reducedMotion = false) {
  return !reducedMotion && [...(battle?.player || []), ...(battle?.enemies || [])].some(battleRigFamily);
}
export function preloadStage1Rigs(scene) {
  for (const family of families) STAGE1_PROJECTS[family].art.forEach((part, i) => {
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
    const bowstring = family === 'yssa' ? scene.add.graphics() : null;
    if (bowstring) visual.add(bowstring);
    const player = createAnimationPlayer({project,manifestEntry:entry});
    let lastPose = player.getPose();
    function point(name, pose = lastPose) {
      return getAnchor(project,pose,entry.anchors[name]);
    }
    function nockedArrow(pose = lastPose) {
      const hand = point('drawHand',pose), grip = point('bowGrip',pose);
      const angle = Math.atan2(grip.y-hand.y,grip.x-hand.x);
      return {hand, tip:{x:grip.x+Math.cos(angle)*22,y:grip.y+Math.sin(angle)*22}};
    }
    function applyPose(pose) {
      lastPose = pose;
      getPartTransforms(project, pose).forEach((tr,i) => parts[i].setPosition(tr.x,tr.y).setRotation(tr.angle*Math.PI/180));
      if (!bowstring) return;
      const top = point('bowTop'), bottom = point('bowBot');
      const drawing = player.getState() === 'attack' && player.getFrame() >= 4 && player.getFrame() < 15;
      bowstring.clear().lineStyle(1.6,0xb1e7f8).beginPath().moveTo(top.x,top.y);
      if (drawing) {
        const {hand} = nockedArrow();
        bowstring.lineTo(hand.x,hand.y);
      }
      bowstring.lineTo(bottom.x,bottom.y).strokePath();
      if (drawing) {
        const {hand,tip} = nockedArrow();
        bowstring.lineStyle(2.8,0xc8efff).lineBetween(hand.x,hand.y,tip.x,tip.y);
      }
    }
    function anchor(name) {
      const p = name === 'arrowTip' && bowstring ? nockedArrow().tip : point(name);
      return {x:body.x + (p.x-entry.groundAnchor.x)*scale*mirror,y:body.y + (p.y-entry.groundAnchor.y)*scale};
    }
    function play(state,options) { applyPose(player.play(state,options)); }
    function update(dt) { applyPose(player.update(dt)); }
    function move(distance,dt) { applyPose(player.advanceByDistance(distance/scaleFactor,dt)); }
    function setFacing(next) {
      mirror = next === entry.nativeFacing ? 1 : -1;
      visual.setPosition(-entry.groundAnchor.x * scale * mirror, -entry.groundAnchor.y * scale).setScale(scale * mirror,scale);
    }
    function duration(state) { return getClip(project,entry.states[state].clip).durationFrames*1000/project.fps; }
    applyPose(lastPose);
    return {body,project,entry,player,applyPose,anchor,play,update,move,duration,setFacing,scaleFactor};
  } catch (error) {
    body.destroy();
    throw error;
  }
}
