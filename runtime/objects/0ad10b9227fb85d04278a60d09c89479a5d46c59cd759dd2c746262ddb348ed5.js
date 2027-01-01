import { createRosterPreviewEffects } from './roster-preview-effects.js';
import { createCryoProjectile, createStage2Impact } from './stage2-rig-vfx.js';
import { STAGE1_MANIFEST } from './stage1-rig-data.js';
import { CINDER_CELL, CINDER_SOLE, CINDER_BATTLE_URL, CINDER_RUN_DISTANCE, CINDER_RUN_SUPPORT, CINDER_GUARD_FRAME, CINDER_BRAKE_FIRST, CINDER_BRAKE_COUNT, CINDER_ACTIONS, cinderDistanceFrame, cinderActionImpact } from '../animation/cinder-frames.js';
import { getBattlefieldArt, LOCATION_ENEMY_ART, locationEnemyArtUrl } from './location-battle-art.js';
import { getBattleBacklineSlots, getBattleFrontlineSlots, PRESENTATION_CONFIG } from '../game/data.js';
import { createMeleeRun, prepareMeleeRunTextures, runTravelProgress, sampleRunBody } from './vfx/MeleeRun.js';
import { createCharacterRig, preloadCharacterRig, DEFAULT_JOINTS } from './vfx/CharacterRig.js';

import { battleRigFamily, stage1Eligible, preloadStage1Rigs, stage1TexturesReady, createStage1Rig } from './stage1-rig-view.js';
import { approvedRigFamily, approvedCharacterArt } from './approved-character-art.js';

const PHASER_VERSION = '4.2.1';
const PHASER_SCRIPT_ID = 'arcane-phaser-runtime';
const PHASER_LOCAL_URL = `./src/vendor/phaser-${PHASER_VERSION}.min.js`;
const PHASER_CDN_URL = `https://cdn.jsdelivr.net/npm/phaser@${PHASER_VERSION}/dist/phaser.min.js`;
const PHASER_INTEGRITY = 'sha384-kyUQ5+cxc6+X89xEG6DhcXLcDU9T3Z+o/45VdT6pgAwtG6gxtAzYTEn0Wwj/BKZd';
export const BATTLEFIELD_WIDTH = 726;
export const BATTLEFIELD_HEIGHT = 560;
const BATTLEFIELD_CENTER_X = BATTLEFIELD_WIDTH / 2;
const PRODUCTION_ASSET_BASE = './final-assets/battle';
const LAB_STUN_STARS = Object.freeze({ texture: 'lab-stun-stars', frameWidth: 128, frameHeight: 64, frames: 32 });
const EFFECT_SHEETS = Object.freeze({
  heal: 'heal-restorative',
  buff: 'buff-gold',
  debuff: 'debuff-violet',
  stun: 'stun-spark',
});
const LAB_STATUS_SHEETS = Object.freeze(['lab-status-effects-1', 'lab-status-effects-2']);
const LAB_STATUS_PREVIEWS = Object.freeze(['freeze', 'paralysis', 'attack', 'haste', 'healing', 'shield', 'burn', 'poison']);
const LAB_STATUS_FRAMES = 20;
const effectTexture = (name) => `arcane-fx-${EFFECT_SHEETS[name]}`;
const effectUrl = (name) => `${PRODUCTION_ASSET_BASE}/effects/${EFFECT_SHEETS[name]}.webp`;
const PROJECTILE_ART = Object.freeze(['frost-arrow', 'spell-bolt', 'healing-blossom']);
const projectileTexture = (name) => `arcane-projectile-${name}`;
const projectileUrl = (name) => `${PRODUCTION_ASSET_BASE}/effects/${name}.webp`;
const CINDER_RIG_KEY = 'arcane-cinder-rig';
const CINDER_JOINTS = {
  ...DEFAULT_JOINTS,
  torso: { x: 192, y: 159 },
  head: { x: 195, y: 77 },
  backArm: { x: 165, y: 99 },
  frontArm: { x: 231, y: 101 },
};
const STANDEE_SCALE = 0.46;
const COMBATANT_SIZE_MULTIPLIER = 1.3;
const STANDEE_ORIGIN_Y = 351 / 384;
export const STANDEE_CONTACT_OFFSET_Y = 35;
const MAX_TRANSIENT_EFFECTS = 26;
const MELEE_REACH = 86;
const MELEE_STOP_DISTANCE = 72;
const FRONTLINE_FRAMES = {
  cinder: {
    texture: 'battle-cinder-actions', url: CINDER_BATTLE_URL, guard: CINDER_GUARD_FRAME,
    brake: Array.from({ length: CINDER_BRAKE_COUNT }, (_, index) => CINDER_BRAKE_FIRST + index),
    runDistance: CINDER_RUN_DISTANCE, support: CINDER_RUN_SUPPORT, punchReach: 128, airborne: new Set([3, 7]), actions: CINDER_ACTIONS, last: 35,
  },
  kael: {
    texture: 'battle-kael-actions', url: './final-assets/battle/characters/frost-warden-kael/kael-actions.webp',
    guard: 8, brake: [20, 21], runDistance: [0, 35, 73, 107, 139, 174, 212, 246, 278],
    airborne: new Set([3, 7]), punchReach: 114, last: 21,
    actions: {
      attack: { frames: [8, 9, 10, 11, 12, 13, 14, 8], durations: [55, 88, 85, 54, 68, 73, 92, 85], impact: 4 },
      ultimate: { frames: [8, 16, 17, 18, 19, 8], durations: [55, 118, 166, 128, 132, 85], impact: 3 },
    },
  },
};
const BATTLE_RUN_SPEED = 128 * 0.82 * 0.8;
const RANGED_ATTACK_REACH = new Map([
  ['eloris', 350],
  ['neris', 350],
  ['yssa', 400],
  ['pyreth', 375],
  ['lumen', 355],
  ['sera', 335],
  ['lanternMoth', 310],
]);
const DEFAULT_RANGED_REACH = 345;
const locationEnemyByStem = new Map(Object.values(LOCATION_ENEMY_ART).map((art) => [art.stem, art]));
for (const art of locationEnemyByStem.values()) {
  if (art.ranged) RANGED_ATTACK_REACH.set(art.stem, DEFAULT_RANGED_REACH);
}
const FRAME_SAMPLE_LIMIT = 360;
const CINDER_MOTION_PROFILE = Object.freeze({
  idle: Object.freeze({ rise: 4, scaleX: 1.018, scaleY: 0.982, duration: 980 }),
  attack: Object.freeze({ windupMs: 115, extensionMs: 75, holdMs: 110, recoverMs: 125 }),
  skill: Object.freeze({ windupMs: 95, holdMs: 360, recoverMs: 150 }),
  ultimate: Object.freeze({ windupMs: 150, driveMs: 145, holdMs: 430, recoverMs: 190 }),
});
const BOSS_NAME = 'Gatewood Warden';
const BACK_SLOT_Y = Object.freeze([65, 235, 420]);
function battlePresentation() {
  return PRESENTATION_CONFIG.battle;
}
function usesScreenBattlefield(battle) {
  return ['battle-bg-ancient-roots', 'battle-bg-deeper-woods', 'battle-bg-heart-of-the-curse'].includes(getBattlefieldArt(battle?.stageId)?.className);
}
function usesTransparentBattleCanvas(battle) {
  return usesScreenBattlefield(battle) || battlePresentation().backgroundCover || Boolean(battle?.deployment);
}
function battleMotionMultiplier(playbackSpeed) {
  return clamp(playbackSpeed || 1, 0.5, 2.25);
}

function combatPresentation() {
  return PRESENTATION_CONFIG.combat;
}
function liveBackSlotY() {
  const config = combatPresentation();
  return [config.backTopY, config.backMiddleY, config.backBottomY];
}
export const BATTLE_SPATIAL_EVENT = Object.freeze({
  START: 'start',
  ATTACK: 'attack',
  RECOVER: 'recover',
});
const PRODUCTION_TEXTURES = Object.freeze({
  eloris: Object.freeze({ idle: 'arcane-eloris-idle' }),
  neris: Object.freeze({ idle: 'arcane-neris-idle' }),
  tavian: Object.freeze({ idle: 'arcane-tavian-idle' }),
  background: 'arcane-battle-forest-gate',
  yssa: Object.freeze(Object.fromEntries(['idle', 'move', 'attack', 'hit', 'skill', 'ultimate', 'defeat'].map(state => [state, `arcane-yssa-${state}`]))),
  lumen: Object.freeze(Object.fromEntries(['idle', 'move', 'attack', 'hit', 'skill', 'ultimate', 'defeat'].map(state => [state, `arcane-lumen-${state}`]))),
  kael: Object.freeze(Object.fromEntries(['idle', 'move', 'attack', 'hit', 'skill', 'ultimate', 'defeat'].map(state => [state, `arcane-kael-${state}`]))),
  pyreth: Object.freeze(Object.fromEntries(['idle', 'move', 'attack', 'hit', 'skill', 'ultimate', 'defeat'].map(state => [state, `arcane-pyreth-${state}`]))),
  sera: Object.freeze(Object.fromEntries(['idle', 'move', 'attack', 'hit', 'skill', 'ultimate', 'defeat'].map(state => [state, `arcane-sera-${state}`]))),
  gorr: Object.freeze(Object.fromEntries(['idle', 'move', 'attack', 'hit', 'skill', 'ultimate', 'defeat'].map(state => [state, `arcane-gorr-${state}`]))),
  dusk: Object.freeze(Object.fromEntries(['idle', 'move', 'attack', 'hit', 'skill', 'ultimate', 'defeat'].map(state => [state, `arcane-dusk-${state}`]))),
  cinder: Object.freeze({
    idle: 'arcane-cinder-idle',
    move: 'arcane-cinder-move',
    attack: 'arcane-cinder-attack',
    hit: 'arcane-cinder-hit',
    skill: 'arcane-cinder-skill',
    ultimate: 'arcane-cinder-ultimate',
    defeat: 'arcane-cinder-defeat',
  }),
  forestScout: Object.freeze({
    idle: 'arcane-forest-scout-idle',
    move: 'arcane-forest-scout-move',
    attack: 'arcane-forest-scout-attack',
    hit: 'arcane-forest-scout-hit',
    skill: 'arcane-forest-scout-skill',
    ultimate: 'arcane-forest-scout-ultimate',
    defeat: 'arcane-forest-scout-defeat',
  }),
  briarGuard: Object.freeze({
    idle: 'arcane-briar-guard-idle',
    move: 'arcane-briar-guard-move',
    attack: 'arcane-briar-guard-attack',
    hit: 'arcane-briar-guard-hit',
    skill: 'arcane-briar-guard-skill',
    ultimate: 'arcane-briar-guard-ultimate',
    defeat: 'arcane-briar-guard-defeat',
  }),
  lanternMoth: Object.freeze({
    idle: 'arcane-lantern-moth-idle',
    move: 'arcane-lantern-moth-move',
    attack: 'arcane-lantern-moth-attack',
    hit: 'arcane-lantern-moth-hit',
    skill: 'arcane-lantern-moth-skill',
    ultimate: 'arcane-lantern-moth-ultimate',
    defeat: 'arcane-lantern-moth-defeat',
  }),
  gatewoodWarden: Object.freeze({
    idle: 'arcane-gatewood-warden-idle',
    move: 'arcane-gatewood-warden-move',
    attack: 'arcane-gatewood-warden-attack',
    hit: 'arcane-gatewood-warden-hit',
    skill: 'arcane-gatewood-warden-skill',
    ultimate: 'arcane-gatewood-warden-ultimate',
    defeat: 'arcane-gatewood-warden-defeat',
  }),
});
// Idle alpha top rows (threshold24), measured from the retained 384px exports.
// HUDs sit above the head rather than extending below feet into the next slot.
const FAMILY_IDLE_TOP_ROW = Object.freeze({
  eloris: 44,
  neris: 66,
  tavian: 66,
  cinder: 29, yssa: 12, lumen: 12, kael: 52, pyreth: 51, sera: 51,
  gorr: 52, dusk: 79, forestScout: 37, briarGuard: 23, lanternMoth: 23, gatewoodWarden: 46,
  ...Object.fromEntries([...locationEnemyByStem.values()].map(({ stem, height }) => [stem, 352 - height])),
});
// Cap ranged silhouettes below the 299px idle height of the front-line guards.
const MAX_RANGED_IDLE_HEIGHT = 290;
// Visible sole contacts in the 384px idle exports. Shoes and roots do not
// always reach the nominal y=351 registration line, or land on the same row.
const IDLE_SOLES = Object.freeze({
  cinder: [[115, 325], [270, 344]],
  cinderRig: [[115, 329], [270, 348]],
  yssa: [[146, 343], [239, 339]],
  lumen: [[174, 349], [302, 347]],
  kael: [[108, 351], [263, 349]],
  pyreth: [[116, 350], [254, 349]],
  sera: [[175, 348], [234, 350]],
  gorr: [[122, 350], [246, 347]],
  dusk: [[122, 350], [254, 341]],
  forestScout: [[107, 341], [269, 351]],
  briarGuard: [[116, 335], [272, 350]],
  gatewoodWarden: [[148, 338], [223, 346]],
});

// The remaining grounded poses are registered within one pixel of row 351.
const ACTION_SOLE_ROWS = Object.freeze({
  cinder: { move: 347, attack: 347, hit: 347, skill: 347, ultimate: 347, defeat: 347 },
  yssa: { move: 344, attack: 337, hit: 349, skill: 349, ultimate: 347, defeat: 325 },
  lumen: { move: 343, attack: 337, hit: 342, skill: 341, ultimate: 347, defeat: 336 },
  gatewoodWarden: { move: 331, attack: 347, hit: 347, skill: 344, ultimate: 347, defeat: 347 },
});

const COMBAT_NAME = Object.freeze({
  hero_archmage_eloris: 'Eloris',
  hero_neris_rimeweave: 'Neris',
  hero_tavian_emberstep: 'Tavian',
  hero_cinder_vale: 'Cinder', hero_yssa_driftborn: 'Yssa', hero_lumen_solis: 'Lumen',
  hero_frost_warden_kael: 'Kael', hero_pyreth_the_branded: 'Pyreth',
  hero_sera_ashveil: 'Sera', hero_stone_sentinel_gorr: 'Gorr', hero_dusk: 'Dusk',
});
export function getBattleUnitHeadY(unit, placement) {
  const approved = approvedCharacterArt(unit);
  if (approved) return STANDEE_CONTACT_OFFSET_Y - approved.headHeight * (placement.depthScale || 1);
  const family = productionTextureFamily(unit);
  if (!family) return null;
  const scale = standeeScale(unit, placement.deployment) * placement.depthScale;
  return STANDEE_CONTACT_OFFSET_Y - (351 - FAMILY_IDLE_TOP_ROW[family]) * scale;
}

export function resolveUnitHudLayout(unit, placement) {
  const headY = getBattleUnitHeadY(unit, placement)
    ?? -55 * placement.depthScale * combatPresentation().characterScale / STANDEE_SCALE;
  return { top: Math.floor(headY - 28), width: 88, height: 28,
    name: unit.side === 'player' ? COMBAT_NAME[unit.heroDefId] || unit.name : unit.isBoss ? 'Gatewood' : unit.name };
}

const FAMILY_ASSET_PATHS = Object.freeze({
  eloris: Object.freeze({ directory: 'characters/archmage-eloris', stem: 'archmage-eloris', facing: 'right', extension: 'webp' }),
  neris: Object.freeze({ directory: 'characters/neris-rimeweave', stem: 'neris-rimeweave', facing: 'right', extension: 'webp' }),
  tavian: Object.freeze({ directory: 'characters/tavian-emberstep', stem: 'tavian-emberstep', facing: 'right', extension: 'webp' }),
  kael: Object.freeze({ directory: 'characters/frost-warden-kael', stem: 'frost-warden-kael', facing: 'right', extension: 'webp' }),
  pyreth: Object.freeze({ directory: 'characters/pyreth-the-branded', stem: 'pyreth-the-branded', facing: 'right', extension: 'webp' }),
  sera: Object.freeze({ directory: 'characters/sera-ashveil', stem: 'sera-ashveil', facing: 'right', extension: 'webp' }),
  gorr: Object.freeze({ directory: 'characters/stone-sentinel-gorr', stem: 'stone-sentinel-gorr', facing: 'right', extension: 'webp' }),
  dusk: Object.freeze({ directory: 'characters/dusk', stem: 'dusk', facing: 'right', extension: 'webp' }),
  yssa: Object.freeze({ directory: 'characters/yssa-driftborn', stem: 'yssa-driftborn', facing: 'right', extension: 'webp' }),
  lumen: Object.freeze({ directory: 'characters/lumen-solis', stem: 'lumen-solis', facing: 'right', extension: 'webp' }),
  cinder: Object.freeze({ directory: 'characters/cinder-vale', stem: 'cinder-vale', facing: 'right' }),
  forestScout: Object.freeze({ directory: 'enemies/forest-scout', stem: 'forest-scout', facing: 'left' }),
  briarGuard: Object.freeze({ directory: 'enemies/briar-guard', stem: 'briar-guard', facing: 'left' }),
  lanternMoth: Object.freeze({ directory: 'enemies/lantern-moth', stem: 'lantern-moth', facing: 'left' }),
  gatewoodWarden: Object.freeze({ directory: 'enemies/gatewood-warden', stem: 'gatewood-warden', facing: 'left' }),
});
const ENEMY_VARIANT_TINTS = Object.freeze({
  'Rime Scout': 0x88caff,
  'Ember Moth': 0xffa064,
});

function productionAssetUrl(family, state) {
  if (locationEnemyByStem.has(family)) return state === 'idle' ? locationEnemyArtUrl(family) : null;
  const asset = FAMILY_ASSET_PATHS[family];
  return asset ? `${PRODUCTION_ASSET_BASE}/${asset.directory}/${asset.stem}-${state}-${asset.facing}.${asset.extension || 'png'}` : null;
}

function textureMapForFamily(family) {
  if (locationEnemyByStem.has(family)) return { idle: `arcane-${family}-idle` };
  return PRODUCTION_TEXTURES[family] || null;
}

function productionTextureFamily(unit) {
  if (unit?.side === 'player' && unit.heroDefId === 'hero_archmage_eloris') return 'eloris';
  if (unit?.side === 'player' && unit.heroDefId === 'hero_neris_rimeweave') return 'neris';
  if (unit?.side === 'player' && unit.heroDefId === 'hero_tavian_emberstep') return 'tavian';
  if (unit?.side === 'player' && unit.heroDefId === 'hero_frost_warden_kael') return 'kael';
  if (unit?.side === 'player' && unit.heroDefId === 'hero_pyreth_the_branded') return 'pyreth';
  if (unit?.side === 'player' && unit.heroDefId === 'hero_sera_ashveil') return 'sera';
  if (unit?.side === 'player' && unit.heroDefId === 'hero_stone_sentinel_gorr') return 'gorr';
  if (unit?.side === 'player' && unit.heroDefId === 'hero_dusk') return 'dusk';
  if (unit?.side === 'player' && unit.heroDefId === 'hero_yssa_driftborn') return 'yssa';
  if (unit?.side === 'player' && unit.heroDefId === 'hero_lumen_solis') return 'lumen';
  if (unit?.side === 'player' && unit.heroDefId === 'hero_cinder_vale') return 'cinder';
  if (unit?.side === 'enemy' && unit.name === 'Forest Scout') return 'forestScout';
  if (unit?.side === 'enemy' && unit.name === 'Rime Scout') return 'forestScout';
  if (unit?.side === 'enemy' && unit.name === 'Briar Guard') return 'briarGuard';
  if (unit?.side === 'enemy' && unit.name === 'Lantern Moth') return 'lanternMoth';
  if (unit?.side === 'enemy' && unit.name === 'Ember Moth') return 'lanternMoth';
  if (unit?.side === 'enemy' && unit.name === 'Gatewood Warden') return 'gatewoodWarden';
  if (unit?.side === 'enemy') return LOCATION_ENEMY_ART[unit.name]?.stem || null;
  return null;
}

// Face centers as percentages of the source pose, for the compact card crop.
const BATTLE_CARD_POSES = Object.freeze({
  eloris: ['idle', 55, 22],
  neris: ['idle', 49, 23],
  tavian: ['idle', 55, 23],
  cinder: ['idle', 52, 17],
  dusk: ['idle', 55, 28],
  gorr: ['idle', 53, 22],
  kael: ['attack', 60, 30],
  lumen: ['skill', 57, 17],
  pyreth: ['skill', 46, 24],
  sera: ['skill', 53, 26],
  yssa: ['attack', 53, 23],
});

// Match the canvas standee’s scale and foot anchor in the DOM view.
export function getBattleIdleArt(unit, placement, unitScale) {
  const approved = approvedCharacterArt(unit);
  if (unit?.name === 'Venom Weaver' && approved) return {src:approved.standee,size:117 * (placement.depthScale || 1) / unitScale,ground:STANDEE_CONTACT_OFFSET_Y / unitScale,origin:974/1024};
  if (approved) return {src:approved.standee,size:384 * .56 / approved.registeredScale * (placement.depthScale || 1) / unitScale,ground:STANDEE_CONTACT_OFFSET_Y/unitScale,origin:STANDEE_ORIGIN_Y};
  const src = productionAssetUrl(productionTextureFamily(unit), 'idle');
  if (!src) return null;
  const scale = standeeScale(unit, placement.deployment) * placement.depthScale / unitScale;
  return { src, size: 384 * scale, ground: STANDEE_CONTACT_OFFSET_Y / unitScale, origin: STANDEE_ORIGIN_Y };
}

function standeeScale(unit, deploying) {
  const baseScale = deploying
    ? (unit.isBoss ? 0.58 : STANDEE_SCALE)
    : (unit.isBoss ? combatPresentation().bossScale : combatPresentation().characterScale);
  const family = productionTextureFamily(unit);
  const silhouetteScale = RANGED_ATTACK_REACH.has(family)
    ? Math.min(1, MAX_RANGED_IDLE_HEIGHT / (351 - FAMILY_IDLE_TOP_ROW[family]))
    : 1;
  // moths are wide: keep their wings inside the field
  return baseScale * COMBATANT_SIZE_MULTIPLIER * silhouetteScale * (family === 'lanternMoth' ? 0.78 : 1);
}

export function getBattleCardPortrait(trainee) {
  const approved = approvedCharacterArt(trainee);
  if (approved) return {src:approved.portrait,x:50,y:50,name:trainee.name};
  if ((trainee.heroDefId || trainee.id) === 'hero_frost_warden_kael') {
    return {src:'final-assets/trainees/frost-warden-kael-card.webp',x:50,y:50,name:trainee.name};
  }
  const family = productionTextureFamily(trainee);
  const pose = BATTLE_CARD_POSES[family];
  if (!pose) return null;
  const [state, x, y] = pose;
  return { src: productionAssetUrl(family, state), x, y, name: COMBAT_NAME[trainee.heroDefId] || trainee.name };
}

const PRODUCTION_ASSET_URLS = Object.freeze([
  `${PRODUCTION_ASSET_BASE}/backgrounds/forest-gate-battlefield.jpg`,
  ...Object.keys(EFFECT_SHEETS).map(effectUrl),
  ...PROJECTILE_ART.map(projectileUrl),
  ...Object.keys(PRODUCTION_TEXTURES.cinder).map(
    (state) => `${PRODUCTION_ASSET_BASE}/characters/cinder-vale/cinder-vale-${state}-right.png`
  ),
  ...Object.keys(PRODUCTION_TEXTURES.forestScout).map(
    (state) => `${PRODUCTION_ASSET_BASE}/enemies/forest-scout/forest-scout-${state}-left.png`
  ),
]);
const BATTLE_ASSET_URLS = PRODUCTION_ASSET_URLS;

let phaserLoadPromise = null;
let battlePreloadPromise = null;
const preloadedImages = new Map();
const imagePreloadPromises = new Map();
let initialBattleSceneCreated = false;
const battleLoadTrace = [];
const traceOrigin = globalThis.performance?.now?.() ?? Date.now();
let runtimeBattleDiagnostics = {
  state: 'idle',
  stageId: null,
  reducedMotion: false,
  boss: null,
  unitCount: 0,
  activeEffects: 0,
  peakEffects: 0,
  frameMetrics: null,
  frameRateLimit: 60,
  positioning: null,
};

function traceBattleLoad(event, data = {}) {
  const now = globalThis.performance?.now?.() ?? Date.now();
  battleLoadTrace.push({
    t: Math.round((now - traceOrigin) * 10) / 10,
    event,
    ...data,
  });
  if (battleLoadTrace.length > 64) battleLoadTrace.splice(0, battleLoadTrace.length - 64);
}

function getBattleLoadDiagnostics() {
  return {
    phaserVersion: PHASER_VERSION,
    assetCount: BATTLE_ASSET_URLS.length,
    prewarmedAssetCount: imagePreloadPromises.size,
    events: battleLoadTrace.map((entry) => ({ ...entry })),
    runtime: {
      ...runtimeBattleDiagnostics,
      frameMetrics: runtimeBattleDiagnostics.frameMetrics ? { ...runtimeBattleDiagnostics.frameMetrics } : null,
    },
  };
}

globalThis.__battleLoadDiag = getBattleLoadDiagnostics;

function preloadImage(url) {
  if (typeof globalThis.Image !== 'function' || !globalThis.document?.baseURI) {
    return Promise.resolve({ url, state: 'unsupported' });
  }
  if (imagePreloadPromises.has(url)) return imagePreloadPromises.get(url);
  const resolvedUrl = new URL(url, document.baseURI).href;
  traceBattleLoad('asset-preload-start', { url });
  const promise = new Promise((resolve) => {
    const image = new Image();
    let settled = false;
    const finish = async (state) => {
      if (settled) return;
      settled = true;
      if (state === 'loaded' && typeof image.decode === 'function') {
        try {
          await image.decode();
        } catch {
          state = 'decode-failed';
        }
      }
      if (state === 'loaded' && !initialBattleSceneCreated) preloadedImages.set(url, image);
      traceBattleLoad('asset-preload-end', {
        url,
        state,
        width: image.naturalWidth || 0,
        height: image.naturalHeight || 0,
      });
      resolve({ url, state });
    };
    image.decoding = 'async';
    image.addEventListener('load', () => void finish('loaded'), { once: true });
    image.addEventListener('error', () => void finish('error'), { once: true });
    image.src = resolvedUrl;
    if (image.complete) void finish(image.naturalWidth ? 'loaded' : 'error');
  });
  imagePreloadPromises.set(url, promise);
  return promise;
}

function encounterAssetUrls(battle) {
  const families = new Set();
  [...(battle?.player || []), ...(battle?.enemies || [])].forEach((unit) => {
    const family = productionTextureFamily(unit);
    if (family) families.add(family);
  });
  const background = getBattlefieldArt(battle?.stageId);
  return [...(background ? [background.src] : []), ...[...families].flatMap((family) => Object.keys(textureMapForFamily(family) || {})
    .map((state) => productionAssetUrl(family, state))
    .filter(Boolean))];
}

function preloadEncounterResources(battle) {
  const urls = encounterAssetUrls(battle);
  traceBattleLoad('encounter-prewarm-start', { stageId: battle?.stageId || null, assetCount: urls.length });
  return Promise.allSettled(urls.map(preloadImage)).then((results) => {
    const failures = results.filter(
      (result) => result.status === 'rejected' || result.value?.state !== 'loaded'
    ).length;
    traceBattleLoad('encounter-prewarm-end', { stageId: battle?.stageId || null, assetCount: urls.length, failures });
    return { ok: failures === 0, assetCount: urls.length, failures };
  });
}

function preloadBattleResources() {
  if (battlePreloadPromise) return battlePreloadPromise;
  traceBattleLoad('prewarm-start', { assetCount: BATTLE_ASSET_URLS.length });
  battlePreloadPromise = Promise.allSettled([
    ensurePhaser(),
    ...BATTLE_ASSET_URLS.map(preloadImage),
  ]).then((results) => {
    const rejected = results.filter((result) => result.status === 'rejected').length;
    const assetFailures = results.slice(1).filter(
      (result) => result.status === 'rejected' || result.value?.state !== 'loaded'
    ).length;
    traceBattleLoad('prewarm-end', { rejected, assetFailures });
    return { ok: rejected === 0 && assetFailures === 0, rejected, assetFailures };
  });
  return battlePreloadPromise;
}

function ensurePhaser() {
  if (globalThis.Phaser?.VERSION === PHASER_VERSION) {
    traceBattleLoad('phaser-ready', { source: 'existing' });
    return Promise.resolve(globalThis.Phaser);
  }
  if (globalThis.Phaser) {
    return Promise.reject(new Error(`Expected Phaser ${PHASER_VERSION}, received ${globalThis.Phaser.VERSION || 'unknown'}.`));
  }
  if (phaserLoadPromise) return phaserLoadPromise;

  phaserLoadPromise = new Promise((resolve, reject) => {
    const sources = [
      { source: 'local', url: PHASER_LOCAL_URL },
      { source: 'cdn-fallback', url: PHASER_CDN_URL },
    ];
    document.getElementById(PHASER_SCRIPT_ID)?.remove();

    const attempt = (index) => {
      const candidate = sources[index];
      if (!candidate) {
        reject(new Error('Phaser runtime failed to load from local and fallback sources.'));
        return;
      }
      traceBattleLoad('phaser-load-start', candidate);
      const script = document.createElement('script');
      script.id = PHASER_SCRIPT_ID;
      script.src = candidate.url;
      script.integrity = PHASER_INTEGRITY;
      script.crossOrigin = 'anonymous';
      script.async = true;
      script.addEventListener('load', () => {
        if (globalThis.Phaser?.VERSION === PHASER_VERSION) {
          traceBattleLoad('phaser-ready', { source: candidate.source });
          resolve(globalThis.Phaser);
          return;
        }
        reject(new Error(`Phaser ${PHASER_VERSION} did not initialize.`));
      }, { once: true });
      script.addEventListener('error', () => {
        traceBattleLoad('phaser-source-error', candidate);
        script.remove();
        attempt(index + 1);
      }, { once: true });
      document.head.appendChild(script);
    };

    attempt(0);
  }).catch((error) => {
    traceBattleLoad('phaser-load-error', { message: error?.message || String(error) });
    document.getElementById(PHASER_SCRIPT_ID)?.remove();
    phaserLoadPromise = null;
    throw error;
  });

  return phaserLoadPromise;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function percentile(sortedValues, ratio) {
  if (!sortedValues.length) return 0;
  return sortedValues[Math.min(sortedValues.length - 1, Math.floor((sortedValues.length - 1) * ratio))];
}

function frameMetrics(samples) {
  if (!samples.length) return null;
  const sorted = [...samples].sort((a, b) => a - b);
  const averageFrameMs = samples.reduce((sum, value) => sum + value, 0) / samples.length;
  const p90FrameMs = percentile(sorted, 0.9);
  const p99FrameMs = percentile(sorted, 0.99);
  return {
    sampleCount: samples.length,
    averageFps: Math.round((1000 / Math.max(1, averageFrameMs)) * 10) / 10,
    averageFrameMs: Math.round(averageFrameMs * 10) / 10,
    p90FrameMs: Math.round(p90FrameMs * 10) / 10,
    p99FrameMs: Math.round(p99FrameMs * 10) / 10,
    framesOver34Ms: samples.filter((value) => value > 34).length,
    framesOver50Ms: samples.filter((value) => value > 50).length,
    framesOver100Ms: samples.filter((value) => value > 100).length,
  };
}

function registerTransient(targetScene, gameObject) {
  if (!targetScene || !gameObject) return gameObject;
  targetScene.transientEffects = (targetScene.transientEffects || []).filter((effect) => effect?.active);
  const transientLimit = combatPresentation().maxTransientEffects || MAX_TRANSIENT_EFFECTS;
  while (targetScene.transientEffects.length >= transientLimit) {
    const oldest = targetScene.transientEffects.shift();
    if (oldest) {
      targetScene.tweens?.killTweensOf(oldest);
      oldest.destroy();
    }
  }
  if (targetScene.labEffects === false) gameObject.setVisible(false);
  targetScene.transientEffects.push(gameObject);
  targetScene.peakTransientEffects = Math.max(
    targetScene.peakTransientEffects || 0,
    targetScene.transientEffects.length
  );
  runtimeBattleDiagnostics.activeEffects = targetScene.transientEffects.length;
  runtimeBattleDiagnostics.peakEffects = targetScene.peakTransientEffects;
  return gameObject;
}

const isPeriodicDamage = (event) => ['Burn', 'Venom'].includes(event.abilityName);

function statusLabels(unit) {
  const labels = [];
  if ((unit?.barrier || 0) > 0) labels.push('WARD');
  if ((unit?.guardActions || 0) > 0) labels.push('GUARD');
  if (unit?.venom?.remaining > 0) labels.push('VENOM');
  if ((unit?.burnActions || 0) > 0) labels.push('BURN');
  if ((unit?.chillActions || 0) > 0) labels.push('CHILL');
  if ((unit?.stunActions || 0) > 0) labels.push('STUN');
  return labels;
}

export function schedulePresentationCall(targetScene, delay, callback) {
  targetScene.pendingPresentationCalls = (targetScene.pendingPresentationCalls || 0) + 1;
  return targetScene.time.delayedCall(delay, () => {
    try { callback(); }
    finally { targetScene.pendingPresentationCalls -= 1; }
  });
}

export function buildEventSchedule(events, reducedMotion, playbackSpeed = 1) {
  const schedule = [];
  const speed = clamp(Number(playbackSpeed) || 1, 0.6, 7.2);
  let cursor = 0;
  let previousAction = null;
  events.forEach((event, index) => {
    const action = `${event.turn}:${event.actorId || 'system'}`;
    if (index > 0 && action !== previousAction) cursor += (reducedMotion ? 16 : 92) / speed;
    schedule.push({ event, delay: cursor });
    const eventBeat = event.type === 'ultimate'
      ? reducedMotion ? 48 : 265
      : event.type === 'skill'
        ? reducedMotion ? 38 : 185
        : event.type === 'damage'
          ? reducedMotion ? 24 : 100
          : event.type === 'heal' || event.type === 'barrier'
            ? reducedMotion ? 24 : 92
            : reducedMotion ? 20 : 74;
    cursor += eventBeat / speed;
    previousAction = action;
  });
  return schedule;
}

export function resolveCombatFloatPresentation({
  kind = 'damage',
  amount = 0,
  maxHp = 1,
  actionKind = 'basic',
  isBoss = false,
} = {}) {
  const ratio = Math.max(0, Number(amount) || 0) / Math.max(1, Number(maxHp) || 1);
  const actionBoost = actionKind === 'ultimate' ? 2 : actionKind === 'skill' ? 1 : 0;
  const magnitudeBoost = ratio >= 0.24 ? 2 : ratio >= 0.12 ? 1 : 0;
  const floatScale = combatPresentation().floatScale;
  const scaled = (profile) => ({
    ...profile,
    fontSize: Math.round(profile.fontSize * floatScale * 10) / 10,
    rise: Math.round(profile.rise * floatScale * 10) / 10,
  });
  if (kind === 'ability') return scaled({ fontSize: actionKind === 'ultimate' ? 13 : 12, rise: 18, duration: 520, startScale: 0.92 });
  if (kind === 'status') return scaled({ fontSize: 11, rise: 18, duration: 430, startScale: 0.94 });
  if (kind === 'barrier') return scaled({ fontSize: 14, rise: 26, duration: 520, startScale: 0.86 });
  if (kind === 'heal') return scaled({ fontSize: 16 + magnitudeBoost, rise: 30, duration: 560, startScale: 0.84 });
  return scaled({
    fontSize: 17 + Math.min(3, magnitudeBoost + actionBoost) + (isBoss ? 1 : 0),
    rise: 32 + actionBoost * 3,
    duration: 540 + actionBoost * 45,
    startScale: actionKind === 'ultimate' ? 0.76 : 0.82,
  });
}

function eventKey(event) {
  if (event.eventId != null) return `event:${event.eventId}`;
  return [
    event.turn,
    event.type,
    event.actorId,
    event.targetId,
    event.amount,
    event.abilityName,
    event.targetHp,
  ].join(':');
}

function unitRole(heroClass) {
  if (heroClass === 'GUARDIAN') return 'guardian';
  if (heroClass === 'MYSTIC') return 'mystic';
  if (heroClass === 'STRIKER') return 'striker';
  if (heroClass === 'TANK' || heroClass === 'WARRIOR') return 'guardian';
  if (heroClass === 'MAGE' || heroClass === 'HEALER') return 'mystic';
  return 'striker';
}

function perspectiveScale(y, deployment = false) {
  const backSlots = deployment ? BACK_SLOT_Y : liveBackSlotY();
  const progress = clamp((y - backSlots[0]) / (backSlots[2] - backSlots[0]), 0, 1);
  return Math.round((0.955 + progress * 0.09) * 1000) / 1000;
}

function copyPosition(position) {
  return { x: position.x, y: position.y };
}

function battleDistance(origin, target) {
  return Math.hypot(origin.x - target.x, origin.y - target.y);
}

export function resolveMeleeApproach(origin, target, side, occupied) {
  if (Math.hypot(origin.x - target.x, origin.y - target.y) <= MELEE_REACH) return null;
  const direction = side === 'enemy' ? 1 : -1;
  const preferredFlank = origin.y < target.y ? -1 : 1;
  const points = [0, preferredFlank * 54, -preferredFlank * 54].map((offset) => ({
    x: clamp(target.x + direction * Math.sqrt(MELEE_STOP_DISTANCE ** 2 - offset ** 2), 48, BATTLEFIELD_WIDTH - 48),
    y: clamp(target.y + offset, liveBackSlotY()[0], liveBackSlotY()[2]),
  }));
  const available = points.filter((point) => occupied.every((other) =>
    Math.hypot(point.x - other.x, point.y - other.y) >= 45));
  const candidates = available.length ? available : points;
  return candidates.reduce((nearest, point) =>
    Math.hypot(origin.x - point.x, origin.y - point.y) < Math.hypot(origin.x - nearest.x, origin.y - nearest.y)
      ? point : nearest);
}

export function resolveRangedApproach(origin, target, reach, occupied, side = origin.x < BATTLEFIELD_CENTER_X ? 'player' : 'enemy') {
  if (battleDistance(origin, target) <= reach) return null;
  const bearing = Math.atan2(origin.y - target.y, origin.x - target.x);
  const firingDistance = reach - 8;
  const rearX = BATTLEFIELD_CENTER_X + (side === 'enemy' ? 40 : -40);
  const behindMidfield = (point) => side === 'enemy' ? point.x >= rearX : point.x <= rearX;
  const points = [0, 0.36, -0.36, 0.64, -0.64].map((offset) => ({
    x: clamp(target.x + Math.cos(bearing + offset) * firingDistance, 48, BATTLEFIELD_WIDTH - 48),
    y: clamp(target.y + Math.sin(bearing + offset) * firingDistance, liveBackSlotY()[0], liveBackSlotY()[2]),
  }));
  const verticalReach = Math.sqrt(Math.max(0, firingDistance ** 2 - (target.x - rearX) ** 2));
  points.push({ x: rearX, y: clamp(origin.y, target.y - verticalReach, target.y + verticalReach) });
  const rearPoints = points.filter((point) => behindMidfield(point) && battleDistance(point, target) <= reach);
  const candidates = rearPoints.length ? rearPoints : points.filter(point => battleDistance(point, target) <= reach);
  return candidates.find((point) => occupied.every((ally) => battleDistance(point, ally) >= 45)) || candidates[0] || copyPosition(target);
}

function openingMidpoint(unit, opponent, laneY) {
  const gap = battleDistance(unit.position, opponent.position);
  const fraction = gap > MELEE_REACH ? (gap - MELEE_STOP_DISTANCE) / (2 * gap) : 0;
  return {
    x: unit.position.x + (opponent.position.x - unit.position.x) * fraction,
    y: fraction && laneY != null ? laneY : unit.position.y + (opponent.position.y - unit.position.y) * fraction,
  };
}

// Mutual melee targets meet halfway. Other fighters follow their own target.
export function planOpeningEngagement(units) {
  const melee = units.filter((unit) => unit.isMelee);
  const byId = new Map(units.map((unit) => [unit.id, unit]));
  const positions = new Map();
  for (const ally of melee.filter((unit) => unit.side === 'player')) {
    const enemy = byId.get(ally.targetId);
    if (!enemy?.isMelee || enemy.targetId !== ally.id) continue;
    // Follow the player's formation lanes so crossed pairs don't stack at midfield.
    const laneY = ally.position.y * 0.75 + enemy.position.y * 0.25;
    positions.set(ally.id, openingMidpoint(ally, enemy, laneY));
    positions.set(enemy.id, openingMidpoint(enemy, ally, laneY));
  }
  const pending = melee.filter((unit) => !positions.has(unit.id));
  while (pending.length) {
    const ready = pending.findIndex((unit) => !byId.get(unit.targetId)?.isMelee || positions.has(unit.targetId));
    const [unit] = pending.splice(Math.max(0, ready), 1);
    const opponent = byId.get(unit.targetId);
    if (ready < 0) {
      // A pursuit loop has no stationary target. Anchor one fighter halfway toward its own target.
      positions.set(unit.id, openingMidpoint(unit, opponent));
      continue;
    }
    const target = opponent && (positions.get(opponent.id) || opponent.position);
    const occupied = units.filter((other) => other.side === unit.side && other !== unit)
      .map((other) => positions.get(other.id) || other.position);
    positions.set(unit.id, target
      ? resolveMeleeApproach(unit.position, target, unit.side, occupied) || unit.position
      : unit.position);
  }
  return positions;
}

export function createBattleSpatialState(placement) {
  const formationPosition = placement.formationPosition || {
    x: placement.formationX,
    y: placement.formationY,
  };
  const combatPosition = placement.combatPosition || {
    x: placement.combatX,
    y: placement.combatY,
  };
  return {
    phase: 'formation',
    action: 'idle',
    isMelee: Boolean(placement.isMelee),
    formationPosition: copyPosition(formationPosition),
    combatPosition: copyPosition(combatPosition),
    persistentPosition: copyPosition(formationPosition),
  };
}

export function transitionBattleSpatialState(state, event) {
  const phase = event === BATTLE_SPATIAL_EVENT.START ? 'combat' : state.phase;
  const action = event === BATTLE_SPATIAL_EVENT.ATTACK
    ? 'attack'
    : event === BATTLE_SPATIAL_EVENT.RECOVER
      ? 'idle'
      : state.action;
  const persistentPosition = event === BATTLE_SPATIAL_EVENT.START
    ? state.isMelee ? state.combatPosition : state.formationPosition
    : state.persistentPosition;
  return {
    ...state,
    phase,
    action,
    persistentPosition: copyPosition(persistentPosition),
  };
}

// The courtyard marks, formation preview and battle spawn share these anchors.
export const DEPLOYMENT_TILE_WIDTH = 118;
export const DEPLOYMENT_TILE_HEIGHT = 106;
export const DEPLOYMENT_SLOTS = Object.freeze(['BACK', 'MIDDLE', 'FRONT']
  .flatMap((row, column) => Array.from({ length: 3 }, (_, index) => Object.freeze({
    row, index,
    x: 63 + column * DEPLOYMENT_TILE_WIDTH,
    y: 244 + index * DEPLOYMENT_TILE_HEIGHT,
  }))));

// Start nearer the visible edge; keep the running animation distance-driven.
const BATTLE_ENTRANCE_MARGIN = 100;

export function planBattleEntrance(battle, speed = 1, currentPositions = null) {
  const motionSpeed = battleMotionMultiplier(clamp((Number(speed) || 1) * combatPresentation().motionSpeed, 0.6, 7.2));
  const step = 8;
  const fighters = ['player', 'enemy'].flatMap(side => {
    const placements = resolveBattleFormation(side === 'player' ? battle.player : battle.enemies, side)
      .filter(({unit}) => (unit.hp ?? 1) > 0);
    if (!placements.length) return [];
    const direction = side === 'player' ? 1 : -1;
    const edgeX = direction > 0 ? -BATTLE_ENTRANCE_MARGIN : BATTLEFIELD_WIDTH + BATTLE_ENTRANCE_MARGIN;
    const firstRank = Math.max(...placements.map(({formationX}) => direction * formationX));
    return placements.map(placement => {
      const {unit, formationX, formationY} = placement;
      const pace = STAGE1_MANIFEST.characters[battleRigFamily(unit)]?.entrancePace;
      // Convert the preview's fraction of the stage per second to battle units.
      const runSpeed = pace
        ? pace.distance / pace.stageWidth * BATTLEFIELD_WIDTH * 1000 / pace.durationMs
        : BATTLE_RUN_SPEED;
      return {
        ...placement, id: unit.id, runSpeed,
        origin: currentPositions?.get(unit.id) ?? {x: edgeX, y: formationY},
        staggerDistance: currentPositions ? 0 : (firstRank - direction * formationX) * .7,
      };
    });
  });
  // Step all fighters on one clock, even when their authored speeds differ.
  const fastest = Math.max(BATTLE_RUN_SPEED, ...fighters.map(fighter => fighter.runSpeed));
  const stepMs = step * 1000 / (fastest * motionSpeed);
  const positions = new Map(fighters.map(fighter => [fighter.id, fighter.origin]));
  const byId = new Map(fighters.map(fighter => [fighter.id, fighter]));
  for (const [order, fighter] of fighters.entries()) {
    fighter.order = order;
    fighter.stepDistance = step * (fighter.runSpeed / fastest);
    fighter.startStep = Math.round(fighter.staggerDistance / fighter.stepDistance);
    fighter.target = byId.get(fighter.unit.attackTargetId) ?? fighters
      .filter(other => other.side !== fighter.side)
      .sort((a, b) => battleDistance(fighter.origin, a.origin) - battleDistance(fighter.origin, b.origin))[0];
    fighter.path = [fighter.origin];
    fighter.lastMove = 0;
    fighter.lastMovedAt = -1;
  }

  // Step both sides together so a ranged fighter can stop as its target closes.
  // Formation ranks only determine lane and head start.
  const latestStart = Math.max(0, ...fighters.map(fighter => fighter.startStep));
  const minStep = Math.min(step, ...fighters.map(fighter => fighter.stepDistance));
  const maxStep = latestStart + Math.ceil((BATTLEFIELD_WIDTH + BATTLEFIELD_HEIGHT + 2 * BATTLE_ENTRANCE_MARGIN) / minStep);
  for (let tick = 0; tick < maxStep; tick++) {
    let moved = false;
    const next = new Map(positions);
    for (const fighter of fighters) {
      if (tick < fighter.startStep) continue;
      const origin = positions.get(fighter.id);
      const target = fighter.target && positions.get(fighter.target.id);
      const entryX = fighter.side === 'player' ? 48 : BATTLEFIELD_WIDTH - 48;
      const onField = origin.x >= 48 && origin.x <= BATTLEFIELD_WIDTH - 48;
      let destination = origin;
      if (!onField) {
        destination = {x: entryX, y: origin.y};
      } else if (target) {
        const distance = battleDistance(origin, target);
        const stop = fighter.isMelee
          ? battle.stageId === 'forest-gate-1' && fighters.length === 2 ? 84 : MELEE_STOP_DISTANCE
          : fighter.attackReach - 8;
        if (distance > (fighter.lastMove ? stop : fighter.attackReach)) {
          const dx = target.x - origin.x;
          const dy = target.y - origin.y;
          // Preserve lane separation whenever the same lane can reach the target.
          if (Math.abs(dy) < stop * .75 && Math.abs(dx) > Math.sqrt(stop ** 2 - dy ** 2)) {
            destination = {
              x: clamp(target.x - Math.sign(dx) * Math.sqrt(stop ** 2 - dy ** 2), 48, BATTLEFIELD_WIDTH - 48),
              y: origin.y,
            };
          } else {
            const fraction = (distance - stop) / distance;
            destination = {
              x: clamp(origin.x + dx * fraction, 48, BATTLEFIELD_WIDTH - 48),
              y: origin.y + dy * fraction,
            };
          }
          // Late followers use an adjacent approach when an ally is already
          // at the target. Keep the formation lane during the rest of the run.
          const occupied = fighters.flatMap(other => {
            if (other === fighter || other.side !== fighter.side) return [];
            const position = positions.get(other.id);
            if (position.x < 48 || position.x > BATTLEFIELD_WIDTH - 48) return [];
            if (other.lastMovedAt >= 0 && other.lastMovedAt < tick - 1) return [position];
            if (other.order >= fighter.order || other.target !== fighter.target || !other.isMelee || !fighter.isMelee) return [];
            const gap = battleDistance(position, target);
            if (gap <= stop) return [position];
            const ratio = stop / gap;
            return [{x: target.x + (position.x - target.x) * ratio, y: target.y + (position.y - target.y) * ratio}];
          });
          if (distance <= fighter.attackReach + 96 && distance > fighter.attackReach
            && occupied.some(ally => battleDistance(destination, ally) < 45)) {
            destination = (fighter.isMelee
              ? resolveMeleeApproach(origin, target, fighter.side, occupied)
              : resolveRangedApproach(origin, target, fighter.attackReach, occupied, fighter.side)) ?? destination;
          }
        }
      }
      const distance = battleDistance(origin, destination);
      if (distance > .001) {
        const fraction = Math.min(1, fighter.stepDistance / distance);
        next.set(fighter.id, {
          x: origin.x + (destination.x - origin.x) * fraction,
          y: origin.y + (destination.y - origin.y) * fraction,
        });
        fighter.lastMove = fighter.path.length;
        fighter.lastMovedAt = tick;
        moved = true;
      }
    }
    for (const fighter of fighters) {
      const point = next.get(fighter.id);
      if (tick >= fighter.startStep) fighter.path.push(point);
      positions.set(fighter.id, point);
    }
    if (!moved && tick >= latestStart) break;
  }

  return fighters.map(({id, origin, startStep, path, lastMove}) => ({
    id, origin, destination: path[lastMove], path: path.slice(0, lastMove + 1),
    delay: startStep * stepMs, duration: lastMove * stepMs,
  }));
}

// Pre-battle only: spread the three rows so no fighter or level tag covers another.
export const DEPLOYMENT_ROW_PITCH = 180;
export function deploymentRowY(y) {
  return 135 + (y - 244) * (DEPLOYMENT_ROW_PITCH / 106);
}

// A pre-battle fighter must fit between its own feet and the level tag of the row above.
const DEPLOYMENT_MAX_HEIGHT = 142;
const DEPLOYMENT_MAX_BOSS_HEIGHT = 150;
const DEPLOYMENT_MAX_WIDTH = 118;
// Idle art widths in source pixels, for the families wider than their grid column.
const WIDE_IDLE_ART = Object.freeze({ lumen: 317 });

export function deploymentFitScale(unit, depthScale) {
  const placement = { depthScale, deployment: true };
  const height = STANDEE_CONTACT_OFFSET_Y - getBattleUnitHeadY(unit, placement);
  const limit = unit?.isBoss ? DEPLOYMENT_MAX_BOSS_HEIGHT : DEPLOYMENT_MAX_HEIGHT;
  const family = productionTextureFamily(unit);
  const width = (WIDE_IDLE_ART[family] || 0) * standeeScale(unit, true) * depthScale;
  return depthScale * Math.min(1, height > 0 ? limit / height : 1, width ? DEPLOYMENT_MAX_WIDTH / width : 1);
}

// Zigzag: the middle row steps toward the enemy and the outer rows step back,
// so no fighter stands directly behind another. Positive values point at the enemy.
export function deploymentColumnShift(slotIndex) {
  return slotIndex === 1 ? 22 : -10;
}

export function resolveDeploymentFormation(units = [], side = 'player') {
  const toEnemy = side === 'enemy' ? -1 : 1;
  return resolveBattleFormation(units, side).map((placement) => ({
    ...placement,
    formationX: placement.formationX + toEnemy * deploymentColumnShift(placement.slotIndex),
    depthScale: deploymentFitScale(placement.unit, perspectiveScale(placement.formationY, true) * 1.08),
    formationY: deploymentRowY(placement.formationY),
    formationPosition: Object.freeze({
      x: placement.formationX + toEnemy * deploymentColumnShift(placement.slotIndex),
      y: deploymentRowY(placement.formationY),
    }),
    groundY: deploymentRowY(placement.formationY) + STANDEE_CONTACT_OFFSET_Y,
    deployment: true,
  }));
}

export function resolveBattleFormation(units = [], side = 'player') {
  const resolvedSide = side === 'enemy' ? 'enemy' : 'player';
  const isEnemy = resolvedSide === 'enemy';
  const indexed = units.slice(0, 5).map((unit, sourceIndex) => ({
    unit,
    sourceIndex,
    gameplayRow: unit?.row === 'BACK' ? 'BACK' : 'FRONT',
    role: unitRole(unit?.heroClass),
  }));
  const front = getBattleFrontlineSlots(units, resolvedSide);
  const isMiddle = (unit) => resolvedSide === 'player' && unit?.formationColumn === 'MIDDLE';
  const back = indexed.filter((entry) => entry.gameplayRow === 'BACK' && !isMiddle(entry.unit));
  const placements = new Map();

  const assign = (entry, slotKind, slotIndex) => {
    const family = productionTextureFamily(entry.unit);
    const isMelee = family ? !RANGED_ATTACK_REACH.has(family) : entry.gameplayRow === 'FRONT';
    const slot = DEPLOYMENT_SLOTS.find(({ row, index }) => row.toLowerCase() === slotKind && index === slotIndex);
    const y = slot.y;
    const formationX = isEnemy ? BATTLEFIELD_WIDTH - slot.x : slot.x;
    const formationPosition = Object.freeze({ x: formationX, y });
    // The DOM fallback uses a fixed approach line. Phaser follows each fighter's target.
    // Overflow melee and center-column fighters share a lane's Y, but not its approach X.
    // This keeps the fallback combat positions distinct without changing target-driven Phaser motion.
    const approachOffset = slotKind === 'back' ? 72 : slotKind === 'middle' ? 36 : 0;
    const combatX = isMelee
      ? BATTLEFIELD_CENTER_X + (isEnemy ? 1 : -1) * (MELEE_STOP_DISTANCE / 2 + approachOffset)
      : formationX;
    const combatPosition = Object.freeze({ x: combatX, y });
    const depthScale = perspectiveScale(y);
    placements.set(entry.sourceIndex, {
      unit: entry.unit,
      side: resolvedSide,
      role: entry.role,
      gameplayRow: entry.gameplayRow,
      isMelee,
      attackReach: isMelee ? MELEE_REACH : RANGED_ATTACK_REACH.get(family) ?? DEFAULT_RANGED_REACH,
      slotKind,
      slotIndex,
      slotId: `${resolvedSide}-${slotKind}-${slotIndex + 1}`,
      formationPosition,
      combatPosition,
      formationX: formationPosition.x,
      formationY: formationPosition.y,
      combatX: combatPosition.x,
      combatY: combatPosition.y,
      groundY: y + STANDEE_CONTACT_OFFSET_Y,
      depthScale,
    });
  };

  front.filter((entry) => entry.slotIndex != null).forEach(({ sourceIndex, slotIndex }) => {
    assign(indexed[sourceIndex], 'front', slotIndex);
  });

  const usedBack = new Set();
  getBattleBacklineSlots(units.slice(0, 5).filter((unit) => !isMiddle(unit))).forEach(({ unit, slotIndex }) => {
    usedBack.add(slotIndex);
    assign(back.find((entry) => entry.unit === unit), 'back', slotIndex);
  });
  indexed.filter(({ unit }) => isMiddle(unit)).forEach((entry) => {
    assign(entry, 'middle', entry.unit.formationSlot);
  });

  const freeBackIndexes = [0, 1, 2].filter((index) => !usedBack.has(index));
  front.filter((entry) => entry.slotIndex == null).forEach(({ sourceIndex }) => {
    const slotIndex = freeBackIndexes.shift();
    if (slotIndex != null) assign(indexed[sourceIndex], 'back', slotIndex);
  });

  const usedFrontIndexes = new Set(
    [...placements.values()].filter((placement) => placement.slotKind === 'front').map((placement) => placement.slotIndex)
  );
  const freeFrontIndexes = [0, 1, 2].filter((index) => !usedFrontIndexes.has(index));
  back.slice(3).forEach((entry) => {
    const slotIndex = freeFrontIndexes.shift();
    if (slotIndex != null) assign(entry, 'front', slotIndex);
  });

  return indexed.map((entry) => placements.get(entry.sourceIndex)).filter(Boolean);
}

function affinityColor(affinity, side) {
  const colors = {
    FIRE: 0xf07858,
    ICE: 0x72c9ff,
    EARTH: 0x66c78a,
    SHADOW: 0xb983ff,
    LIGHT: 0xf3d98b,
    ARCANE: 0x70e6ef,
    FROST: 0x72c9ff,
    FLAME: 0xf07858,
  };
  return colors[affinity] || (side === 'enemy' ? 0xe56a9b : 0x70e6ef);
}

function setRendererState(host, state) {
  if (!host) return;
  host.dataset.rendererState = state;
  const panel = host.closest('.phaser-battle-panel');
  panel?.classList.toggle('renderer-loading', state === 'loading');
  panel?.classList.toggle('renderer-ready', state === 'ready');
  panel?.classList.toggle('renderer-fallback', state === 'fallback');
  const fallback = panel?.querySelector('[data-battle-fallback]');
  if (fallback) fallback.hidden = state !== 'fallback';
  const status = panel?.querySelector('[data-battle-renderer-status]');
  if (status) status.textContent = state === 'loading' ? 'Preparing battlefield…' : '';
}

export function createPhaserBattleRenderer({ onRigSound, labStun = false } = {}) {
  function playRigSound(view, state) {
    const file = state === 'footstep' ? STAGE1_MANIFEST.sharedSfx.footstep : view.stage1Rig?.entry.sfx[state];
    if (file) onRigSound?.(file.split('/').pop().slice(0, -4));
  }

  let game = null;
  let scene = null;
  let host = null;
  let pendingBattle = null;
  let pendingPresentation = null;
  let generation = 0;
  let settleMount = null;
  let frameRateLimit = 60;
  const processedEvents = new Set();
  let lastProcessedEventId = 0;

  function completeMount(state, error = null) {
    traceBattleLoad('mount-end', { state, error: error?.message || null });
    if (!settleMount) return;
    settleMount({ state, error });
    settleMount = null;
  }

  function drawBattlefield(targetScene, presentation, battle) {
    // Portrait battlefields use one full-screen image, outside the transparent combat canvas.
    if (usesScreenBattlefield(battle)) return;
    const centerX = BATTLEFIELD_CENTER_X;
    const background = getBattlefieldArt(battle?.stageId);
    const productionBackgroundReady = background && targetScene.textures.exists(PRODUCTION_TEXTURES.background);
    if (productionBackgroundReady || (background && (battle?.deployment || battlePresentation().backgroundCover))) {
      if (!battlePresentation().backgroundCover && !battle?.deployment) {
        const backgroundWidth = Math.max(BATTLEFIELD_WIDTH, 700 * 960 / 1096);
        const backgroundHeight = backgroundWidth * 1096 / 960;
        targetScene.add.image(centerX, BATTLEFIELD_HEIGHT + 10 - backgroundHeight / 2, PRODUCTION_TEXTURES.background)
          .setDisplaySize(backgroundWidth, backgroundHeight);
        targetScene.add.rectangle(centerX, BATTLEFIELD_HEIGHT / 2, BATTLEFIELD_WIDTH, BATTLEFIELD_HEIGHT, 0x02070d, 0.12);
        targetScene.add.ellipse(centerX, 515, 560, 180, 0x02070d, 0.28);
      }

    } else {
      targetScene.add.rectangle(centerX, BATTLEFIELD_HEIGHT / 2, BATTLEFIELD_WIDTH, BATTLEFIELD_HEIGHT, 0x061522);
      targetScene.add.ellipse(centerX, 255, 610, 530, 0x123c50, 0.42);
      targetScene.add.ellipse(centerX, 315, 430, 340, 0x321b52, 0.28);
      targetScene.add.ellipse(centerX, 500, 560, 170, 0x02070d, 0.74);

      const path = targetScene.add.graphics();
      path.lineStyle(2, 0xd7b76f, 0.12);
      for (let y = 110; y <= 530; y += 98) path.lineBetween(26, y, BATTLEFIELD_WIDTH - 26, y - 22);
      path.lineStyle(1, 0x70e6ef, 0.1);
      path.lineBetween(centerX, 54, centerX, 540);
    }
  }

  function productionTextureMap(unit) {
    return textureMapForFamily(productionTextureFamily(unit));
  }

  function drawProductionStandee(targetScene, unit, depthScale = 1) {
    const approvedFamily = battleRigFamily(unit);
    if (approvedFamily && !targetScene.reducedMotion && stage1TexturesReady(targetScene, approvedFamily)) {
      const stage1Rig = createStage1Rig(targetScene, approvedFamily, unit.side === 'player' ? 1 : -1, STANDEE_CONTACT_OFFSET_Y, depthScale);
      if (stage1Rig) return { body: stage1Rig.body, family:approvedFamily, stage1Rig };
    }
    // Even reduced-motion or texture-fallback views show the new idle artwork.
    if (approvedFamily === 'venomWeaver' && targetScene.textures.exists('approved-idle-venomWeaver')) {
      const key = 'approved-idle-venomWeaver';
      const body = targetScene.add.image(0, STANDEE_CONTACT_OFFSET_Y, key)
        .setOrigin(760/1536, 974/1024).setScale(.152 * depthScale);
      return {body, family:approvedFamily, textureMap:{idle:key}};
    }
    if (approvedFamily && targetScene.textures.exists('approved-idle-'+approvedFamily)) {
      const approved = approvedCharacterArt(unit);
      const body = targetScene.add.image(0,STANDEE_CONTACT_OFFSET_Y,'approved-idle-'+approvedFamily)
        .setOrigin(.5,STANDEE_ORIGIN_Y).setScale(.56/approved.registeredScale*depthScale);
      return {body,family:approvedFamily,textureMap:Object.fromEntries(['idle','move','attack','skill','ultimate','defeat'].map(state=>[state,'approved-idle-'+approvedFamily]))};
    }
    const textureMap = productionTextureMap(unit);
    if (!textureMap || !targetScene.textures.exists(textureMap.idle)) return null;
    const family = productionTextureFamily(unit);
    const body = targetScene.add.image(0, STANDEE_CONTACT_OFFSET_Y, textureMap.idle)
      .setOrigin(0.5, STANDEE_ORIGIN_Y)
      .setScale(standeeScale(unit, pendingBattle?.deployment) * depthScale);
    if (family !== 'cinder' || targetScene.reducedMotion || pendingBattle?.deployment) return { body, textureMap, family };
    const rig = createCharacterRig(targetScene, {
      charKey: CINDER_RIG_KEY, x: 0, y: 0, joints: CINDER_JOINTS,
    });
    if (!rig) return { body, textureMap, family };
    const scale = body.scaleX;
    body.setPosition(0, 0).setScale(1).setVisible(false);
    const wrapper = targetScene.add.container(0, STANDEE_CONTACT_OFFSET_Y, [body, rig.root])
      .setScale(scale);
    return { body: wrapper, standee: body, rig, textureMap, family };
  }

  let weaponEffectId = 0;
  function addRigWeaponEffects(scene, view) {
    const textures = scene.textures;
    const key = `approved-weapon-${++weaponEffectId}`;
    const texture = textures.createCanvas(key, 320, 320);
    if (!texture) return;
    const image = scene.add.image(0, -48, key);
    view.container.add(image);
    view.weaponEffects = image;
    view.approvedFx = { texture, trail: [], embers: [], last: 0, glowUntil: 0 };
    image.once('destroy', () => {
      view.approvedFx = null;
      if (textures.exists(key)) textures.remove(key);
    });
  }

function drawRigWeaponEffects(view) {
 if (view.family !== 'cinder' && view.family !== 'forestScout') return;
 const fx = view.approvedFx, rig = view.stage1Rig;
 const ctx = fx?.texture.getContext();
 if (!ctx || !rig) return;
 const nowMs=view.container.scene.time.now,cinderPlayer=rig.player,showVfx=!view.defeated,scale=rig.scaleFactor||1,cinderFacing=view.approvedFacing||1;
 const getUnitWorldAnchor=(_side,name)=>{const p=rig.anchor(name);return {x:p.x/scale,y:(p.y-STANDEE_CONTACT_OFFSET_Y)/scale};};
 const swordTrail=fx.trail,ambientEmbers=fx.embers,dt=Math.min(50,Math.max(0,nowMs-fx.last));fx.last=nowMs;
 const state = cinderPlayer.getState(), frame = cinderPlayer.getFrame();
 if (view.family === 'forestScout') {
   drawScoutClawEffects(view, ctx, state, frame, scale);
   return;
 }
 const fist = getUnitWorldAnchor('cinder', 'attack');
 const { hiltAnchor, tipAnchor } = rig.entry.vfx.ambient;
 const hilt = getUnitWorldAnchor('cinder', hiltAnchor);
 const tip = getUnitWorldAnchor('cinder', tipAnchor);
 const trailActive = showVfx && ((state === 'attack' && frame >= 4 && frame <= 15)
   || (state === 'ultimate' && frame >= 13 && frame <= 25));
 if (trailActive) {
   swordTrail.push({ hx: hilt.x, hy: hilt.y, tx: tip.x, ty: tip.y });
   if (swordTrail.length > 9) swordTrail.shift();
 } else swordTrail.shift();
 if(showVfx&&Math.random()<(trailActive?.85:.35)&&ambientEmbers.length<14)ambientEmbers.push({x:fist.x+Math.random()*10-5,y:fist.y+Math.random()*10-5,vx:(state==='move'?-35*cinderFacing:0)+Math.random()*24-12,vy:-32-Math.random()*34,life:0,maxLife:280+Math.random()*240,size:1.6+Math.random()*1.8});
 for(let i=ambientEmbers.length-1;i>=0;i--){const em=ambientEmbers[i];em.life+=dt;em.x+=em.vx*dt/1000;em.y+=em.vy*dt/1000;if(em.life>=em.maxLife)ambientEmbers.splice(i,1);}
 ctx.clearRect(0,0,320,320);ctx.save();ctx.translate(160,208);
 if(showVfx&&state!=='ultimate'&&fx.glowUntil>nowMs){const wx=0,wy=0,facing=cinderFacing;
      ctx.save();
      const pulse = 0.7 + 0.3 * Math.sin(nowMs * 0.01);
      const grad = ctx.createRadialGradient(wx + 12 * facing, wy - 65, 18, wx + 12 * facing, wy - 65, 76);
      grad.addColorStop(0, 'rgba(251, 191, 36, 0.04)');
      grad.addColorStop(0.75, `rgba(251, 191, 36, ${0.18 * pulse})`);
      grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(wx + 12 * facing, wy - 65, 76, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = `rgba(253, 224, 71, ${0.55 * pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(wx + 12 * facing, wy - 65, 68, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
 }
  function drawFlameTongue(x, y, size, angleRad, outerColor, innerColor, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angleRad);
    ctx.globalAlpha = alpha;
    // Outer teardrop flame
    ctx.fillStyle = outerColor;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.42);
    ctx.quadraticCurveTo(size * 0.62, 0, 0, -size * 1.35);
    ctx.quadraticCurveTo(-size * 0.62, 0, 0, size * 0.42);
    ctx.fill();
    // Bright inner core
    ctx.fillStyle = innerColor;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.25);
    ctx.quadraticCurveTo(size * 0.3, -size * 0.05, 0, -size * 0.8);
    ctx.quadraticCurveTo(-size * 0.3, -size * 0.05, 0, size * 0.25);
    ctx.fill();
    ctx.restore();
  }

  function drawCinderFlameVfx(nowMs) {
    if (!showVfx) return;
    const state = cinderPlayer.getState();
    if (state === 'defeat') return;
    const frame = cinderPlayer.getFrame();
    const isAttacking = state === 'attack' || state === 'ultimate';
    const isMoving = state === 'move' || state === 'walk';
    const isSkillShield = state === 'skill' && frame >= 2 && frame <= 23;
    const isUltimateShield = state === 'ultimate' && frame >= 2 && frame <= 26;
    const hasGuardAura = state !== 'ultimate' && fx.glowUntil > nowMs;

    // Intensity curve: steady ember in idle, blazing wind-up & strike during Ember Punch / Blazing Charge
    let intensity = 0.85;
    if (isMoving) intensity = 1.0;
    if (state === 'attack') {
      intensity = frame < 6 ? 1.2 + (frame / 6) * 0.45 : frame <= 13 ? 1.85 : Math.max(0.85, 1.85 - (frame - 13) * 0.12);
    } else if (state === 'ultimate') {
      intensity = frame <= 23 ? 2.0 : 1.1;
    } else if (state === 'skill') {
      intensity = 1.25;
    }

    const t = nowMs * 0.012;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 1. REAL 2-point Blade-Swept Fire Ribbon across the exact path the sword moves!
    if (swordTrail.length >= 2) {
      for (let i = 1; i < swordTrail.length; i++) {
        const a = swordTrail[i - 1];
        const b = swordTrail[i];
        const frac = i / (swordTrail.length - 1);
        const alpha = frac * frac;

        // Outer crimson-orange flame sheet spanning hilt -> tip
        ctx.fillStyle = `rgba(234, 88, 12, ${alpha * 0.52})`;
        ctx.beginPath();
        ctx.moveTo(a.hx, a.hy);
        ctx.lineTo(a.tx, a.ty);
        ctx.lineTo(b.tx, b.ty);
        ctx.lineTo(b.hx, b.hy);
        ctx.closePath();
        ctx.fill();

        // Inner molten-gold hot zone along outer 60% of blade
        const amx = a.hx + (a.tx - a.hx) * 0.42, amy = a.hy + (a.ty - a.hy) * 0.42;
        const bmx = b.hx + (b.tx - b.hx) * 0.42, bmy = b.hy + (b.ty - b.hy) * 0.42;
        ctx.fillStyle = `rgba(251, 191, 36, ${alpha * 0.65})`;
        ctx.beginPath();
        ctx.moveTo(amx, amy);
        ctx.lineTo(a.tx, a.ty);
        ctx.lineTo(b.tx, b.ty);
        ctx.lineTo(bmx, bmy);
        ctx.closePath();
        ctx.fill();

        // Incandescent white-gold cutting edge tracing the blade tip
        ctx.strokeStyle = `rgba(255, 251, 235, ${alpha * 0.9})`;
        ctx.lineWidth = 1.6 + frac * 3.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(a.tx, a.ty);
        ctx.lineTo(b.tx, b.ty);
        ctx.stroke();
      }
    }

    // 2. Natural blade-hugging flames along the actual sword length (hilt -> mid -> tip)
    const windLean = isMoving ? -0.48 * cinderFacing : isAttacking ? -0.32 * cinderFacing : -0.12 * cinderFacing;
    drawFlameTongue(fist.x, fist.y, 10.5 * intensity, windLean + Math.sin(t) * 0.14, 'rgba(234, 88, 12, 0.72)', 'rgba(254, 240, 138, 0.88)', 0.9);
    drawFlameTongue(tip.x, tip.y, 8.8 * intensity, windLean + Math.cos(t * 1.4) * 0.16, 'rgba(249, 115, 22, 0.68)', 'rgba(255, 251, 235, 0.88)', 0.88);
    drawFlameTongue((hilt.x + fist.x) * 0.5, (hilt.y + fist.y) * 0.5, 7.2 * intensity, windLean - 0.18 + Math.sin(t * 1.7) * 0.14, 'rgba(220, 38, 38, 0.62)', 'rgba(253, 224, 71, 0.8)', 0.82);

    // Shield-boss solar blessing, using the approved revised anchor.
    if (isSkillShield || isUltimateShield || hasGuardAura) {
      const sh = getUnitWorldAnchor('cinder', 'shield');
      const pulse = 0.85 + 0.15 * Math.sin(t * 2.1);
      const isUlt = isUltimateShield;
      const power = isUlt ? 1.35 : isSkillShield ? 1.15 : 0.62;
      const coreR = (isUlt ? 48 : isSkillShield ? 40 : 28) * pulse;
      const sGrad = ctx.createRadialGradient(sh.x, sh.y, 2, sh.x, sh.y, coreR);
      sGrad.addColorStop(0, `rgba(255, 253, 232, ${Math.min(1, 0.92 * power)})`);
      sGrad.addColorStop(0.32, isUlt ? `rgba(251, 146, 60, ${0.72 * power})` : `rgba(253, 224, 71, ${0.68 * power})`);
      sGrad.addColorStop(0.68, isUlt ? `rgba(234, 88, 12, ${0.38 * power})` : `rgba(245, 158, 11, ${0.28 * power})`);
      sGrad.addColorStop(1, 'rgba(234, 88, 12, 0)');
      ctx.fillStyle = sGrad;
      ctx.beginPath(); ctx.arc(sh.x, sh.y, coreR, 0, Math.PI * 2); ctx.fill();
      const rimR = isUlt ? 24.5 : 22.5;
      ctx.save(); ctx.translate(sh.x, sh.y);
      ctx.strokeStyle = isUlt ? `rgba(254, 215, 170, ${0.78 * pulse})` : `rgba(254, 240, 138, ${0.72 * power * pulse})`;
      ctx.lineWidth = isUlt ? 3.2 : 2.4;
      ctx.beginPath(); ctx.arc(0, 0, rimR, 0, Math.PI * 2); ctx.stroke();
      const rayCount = 8;
      const raySpin = t * (isUlt ? 0.36 : 0.18) * cinderFacing;
      ctx.strokeStyle = isUlt ? 'rgba(255, 247, 205, 0.72)' : `rgba(254, 249, 195, ${0.58 * power})`;
      ctx.lineWidth = isUlt ? 2.2 : 1.6; ctx.lineCap = 'round';
      for (let r = 0; r < rayCount; r++) {
        const ang = raySpin + (r * Math.PI * 2) / rayCount;
        const r1 = (isUlt ? 29 : 24) * (0.88 + 0.12 * Math.sin(t * 2.5 + r));
        ctx.beginPath(); ctx.moveTo(Math.cos(ang) * 7, Math.sin(ang) * 7);
        ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1); ctx.stroke();
      }
      // Protective arc is exclusive to Heated Guard, never Blazing Charge.
      if (isSkillShield || hasGuardAura) {
        const arcCenter = cinderFacing >= 0 ? 0 : Math.PI;
        ctx.strokeStyle = `rgba(254, 240, 138, ${Math.min(0.95, 0.82 * power * pulse)})`;
        ctx.lineWidth = isSkillShield ? 3.8 : 2.5;
        ctx.beginPath(); ctx.arc(4 * cinderFacing, 0, isSkillShield ? 31 : 28, arcCenter - 1.15, arcCenter + 1.15); ctx.stroke();
        ctx.strokeStyle = `rgba(251, 191, 36, ${0.35 * power})`;
        ctx.lineWidth = isSkillShield ? 9 : 6;
        ctx.beginPath(); ctx.arc(4 * cinderFacing, 0, isSkillShield ? 31 : 28, arcCenter - 1.05, arcCenter + 1.05); ctx.stroke();
      }
      ctx.restore();
      if (isUlt) {
        drawFlameTongue(sh.x + 6 * cinderFacing, sh.y - 16, 20 * pulse, -0.52 * cinderFacing, 'rgba(239, 68, 68, 0.85)', 'rgba(254, 249, 195, 0.95)', 0.95);
        drawFlameTongue(sh.x + 8 * cinderFacing, sh.y + 4, 17 * pulse, -0.45 * cinderFacing, 'rgba(249, 115, 22, 0.82)', 'rgba(254, 240, 138, 0.9)', 0.9);
        drawFlameTongue(sh.x + 4 * cinderFacing, sh.y + 18, 15 * pulse, -0.58 * cinderFacing, 'rgba(251, 146, 60, 0.78)', 'rgba(255, 251, 235, 0.88)', 0.88);
      }
    }

    // 5. Rising micro-embers from the burning gauntlet
    for (const em of ambientEmbers) {
      const p = em.life / em.maxLife;
      ctx.globalAlpha = (1 - p) * 0.9;
      ctx.fillStyle = p < 0.45 ? '#fef08a' : '#f97316';
      ctx.beginPath();
      ctx.arc(em.x, em.y, em.size * (1 - p * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

 drawCinderFlameVfx(nowMs);ctx.restore();fx.texture.refresh();
 view.weaponEffects.setVisible(showVfx).setPosition(0,STANDEE_CONTACT_OFFSET_Y-48*scale).setScale(scale);
}

  function drawScoutClawEffects(view, ctx, state, frame, scale) {
    const fx = view.approvedFx;
    const [near, far] = fx.clawTrails ??= [[], []];
    const inRange = (start, end) => frame >= start && frame <= end;
    const primary = (state === 'attack' && inRange(4, 14)) || (state === 'skill' && inRange(5, 18))
      || (state === 'ultimate' && inRange(4, 28));
    const secondary = (state === 'skill' && inRange(7, 20)) || (state === 'ultimate' && inRange(8, 26));
    const anchors = view.stage1Rig.entry.vfx[state];
    function sample(trail, active, anchor) {
      if (!active || view.defeated) { trail.shift(); return; }
      const p = view.stage1Rig.anchor(anchor);
      trail.push({ x: p.x / scale, y: (p.y - STANDEE_CONTACT_OFFSET_Y) / scale });
      if (trail.length > 7) trail.shift();
    }
    const hadTrail = near.length || far.length;
    sample(near, primary, anchors?.anchor);
    sample(far, secondary, anchors?.secondaryAnchor);
    if (!(hadTrail || near.length || far.length)) return;
    ctx.clearRect(0, 0, 320, 320);
    ctx.save();
    ctx.translate(160, 208);
    const drawClawRibbon = (trail, isHeavy) => {
      if (trail.length < 2) return;
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 1; i < trail.length; i++) {
        const prev = trail[i - 1];
        const curr = trail[i];
        const frac = i / (trail.length - 1);
        const alpha = frac * frac;
        const dx = curr.x - prev.x;
        const dy = curr.y - prev.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;

        // 3 parallel tapered claw streaks following the actual claw curve
        for (let prong = -1; prong <= 1; prong++) {
          const spread = prong * (isHeavy ? 6.5 : 5.0);
          // Dark forest briar edge
          ctx.strokeStyle = `rgba(21, 128, 61, ${alpha * 0.72})`;
          ctx.lineWidth = (prong === 0 ? 4.2 : 2.8) * frac * (isHeavy ? 1.2 : 1.0);
          ctx.beginPath();
          ctx.moveTo(prev.x + nx * spread, prev.y + ny * spread);
          ctx.lineTo(curr.x + nx * spread, curr.y + ny * spread);
          ctx.stroke();

          // Sharp pale-lime cutting core
          ctx.strokeStyle = `rgba(236, 252, 203, ${alpha * 0.88})`;
          ctx.lineWidth = (prong === 0 ? 1.9 : 1.1) * frac;
          ctx.beginPath();
          ctx.moveTo(prev.x + nx * spread, prev.y + ny * spread);
          ctx.lineTo(curr.x + nx * spread, curr.y + ny * spread);
          ctx.stroke();
        }
      }
      ctx.restore();
    };

    const heavy = state === 'ultimate' || state === 'skill';
    drawClawRibbon(near, heavy);
    drawClawRibbon(far, heavy);
    ctx.restore();
    fx.texture.refresh();
    view.weaponEffects.setVisible(!view.defeated)
      .setPosition(0, STANDEE_CONTACT_OFFSET_Y - 48 * scale).setScale(scale);
  }

  function playStage1Contact(scene, actor, target, heavy, anchor = 'attack') {
    const fist = actor.stage1Rig.anchor(anchor);
    const hurt = target.stage1Rig?.anchor('hurt') || {x:0,y:target.bodyBaseY-55*(target.depthScale||1)};
    const x = (actor.container.x + fist.x + target.container.x + hurt.x) / 2;
    const y = (actor.container.y + fist.y + target.container.y + hurt.y) / 2;
    const flame = actor.family === 'cinder';
    const color = flame ? 0xfbbf24 : 0x38bdf8;
    const sparks = registerTransient(scene, scene.add.graphics().setPosition(x, y).setDepth(999));
    sparks.lineStyle(flame ? 4 : 3, color, .9);
    sparks.beginPath();
    sparks.arc(0, 0, heavy ? 42 : 28, -.75 * Math.PI, .55 * Math.PI);
    sparks.strokePath();
    for (let i = 0; i < (heavy ? 10 : 6); i++) {
      const angle = i * 2.4;
      const radius = 12 + i % 4 * 4;
      sparks.fillStyle(i % 2 ? color : flame ? 0xf97316 : 0x34d399);
      sparks.fillCircle(Math.cos(angle) * radius, Math.sin(angle) * radius, 2 + i % 2);
    }
    scene.tweens.add({
      targets: sparks, scale: 1.65, alpha: 0, duration: (heavy ? 220 : 165) / scene.playbackSpeed,
      onComplete: () => sparks.destroy(),
    });
  }

  function syncGroundContact(view) {
    const { body, shadow, contacts, soles, soleRow } = view;
    if (view.stage1Rig) {
      if (view.weaponEffects && view.container.scene.labEffects !== false) drawRigWeaponEffects(view);
      shadow.setAlpha(view.defeated ? .12 : view.shadowAlpha);
      contacts.forEach(({soft,core},i) => {
        const foot = i ? 'nearFoot' : 'farFoot';
        if (!view.stage1Rig.entry.anchors[foot]) {
          soft.setVisible(false);
          core.setVisible(false);
          return;
        }
        const pt = view.stage1Rig.anchor(foot);
        const planted = !view.defeated && Math.abs(pt.y - STANDEE_CONTACT_OFFSET_Y) < 9;
        soft.setVisible(planted).setPosition(pt.x, STANDEE_CONTACT_OFFSET_Y + 4);
        core.setVisible(planted).setPosition(pt.x, STANDEE_CONTACT_OFFSET_Y + 4);
      });
      return;
    }
    const planted = view.state === 'idle' && !view.defeated && soles;
    // Keep the shadow on the floor as the fighter steps or a flying enemy rises.
    const lift = Math.max(0, view.runRise ?? (view.bodyBaseY - body.y));
    const shadowAlpha = view.defeated ? 0.12 : view.shadowAlpha / (1 + lift / 12);
    if (shadow.x !== body.x) shadow.x = body.x;
    if (shadow.alpha !== shadowAlpha) shadow.setAlpha(shadowAlpha);
    if (!soles) return;
    const contactsVisible = Boolean(planted);
    if (!view.runFeet && !contactsVisible && contacts.every(({ soft }) => !soft.visible)) return;
    contacts.forEach(({ soft, core }, index) => {
      if (view.runFeet) {
        const foot = view.runFeet[index];
        soft.setVisible(foot.planted).setPosition(foot.x, STANDEE_CONTACT_OFFSET_Y + foot.y + 4);
        core.setVisible(foot.planted).setPosition(foot.x, STANDEE_CONTACT_OFFSET_Y + foot.y + 4);
        return;
      }
      const [x, y] = soles[index];
      const footX = body.x + (x - 192) * body.scaleX;
      const footY = STANDEE_CONTACT_OFFSET_Y + (y - soleRow) * body.scaleY;
      if (soft.visible !== contactsVisible) {
        soft.setVisible(contactsVisible);
        core.setVisible(contactsVisible);
      }
      if (contactsVisible && (soft.x !== footX || soft.y !== footY)) {
        soft.setPosition(footX, footY);
        core.setPosition(footX, footY);
      }
    });
  }

  function setStandeeTexture(targetScene, view, state) {
    if (view.stage1Rig) {
      const next = state === 'run' ? 'move' : state;
      if (view.stage1Rig.entry.states[next]) {
        view.stage1Rig.play(next, {
          restart: false,
          onMarker: next === 'move' ? ({ type }) => {
            if (type === 'footstep') playRigSound(view, 'footstep');
          } : null,
        });
      }
      view.state = state;
      return;
    }
    const artState = state === 'run' ? 'move' : state;
    const textureKey = view.textureMap?.[artState] || view.textureMap?.idle;
    if (view.rig) {
      const useStandee = state !== 'idle';
      view.rig.root.setVisible(!useStandee);
      view.standee.setVisible(useStandee);
      if (useStandee) view.rig.resetPose();
    }
    if (textureKey && targetScene.textures.exists(textureKey)) {
      const image = view.standee || view.body;
      const soleRow = state === 'idle' && view.soles && !view.rig
        ? view.soleRow : ACTION_SOLE_ROWS[view.family]?.[artState] ?? 351;
      image.setTexture(textureKey).setOrigin(0.5, soleRow / 384);
    }
    if (view.rig) {
      // The idle rig uses the registered legs layer, whose sole is at y=348.
      view.rig.root.y = 351 - view.soleRow;
    }
    if (state !== 'run' && view.runRig?.root.visible) {
      view.runRig.root.setVisible(false);
      view.body.setVisible(true);
      view.runFeet = null;
      view.runRise = null;
    }
    view.state = state;
    syncGroundContact(view);
  }

  function resetBodyTransform(targetScene, view) {
    view.previewMotion = null;
    targetScene.tweens.killTweensOf(view.body);
    view.frontlineAction?.setVisible(false);
    view.body.setVisible(true);
    view.rig?.resetPose();
    view.body.setPosition(view.bodyBaseX, view.bodyBaseY);
    view.body.setScale(view.bodyScaleX, view.bodyScaleY);
    view.body.setAlpha(1).setAngle(0);
    const standee = view.standee || view.body;
    if (view.variantTint) standee.setTint?.(view.variantTint);
    else standee.clearTint?.();
  }

  function startIdleMotion(targetScene, view) {
    if (!view || view.defeated) return;
    resetBodyTransform(targetScene, view);
    setStandeeTexture(targetScene, view, 'idle');
    if (view.stage1Rig) return;
    if (hasFrontlineFrames(targetScene, view)) {
      showFrontlineFrame(targetScene, view, FRONTLINE_FRAMES[view.family].guard);
      return;
    }
    if (view.rig) {
      view.rig.startIdle();
      return;
    }
    if (targetScene.reducedMotion || !view.textureMap) return;
    const cinder = view.family === 'cinder' ? CINDER_MOTION_PROFILE.idle : null;
    targetScene.tweens.add({
      targets: view.body,
      // Grounded families breathe around their registered foot pivot.
      y: view.family === 'lanternMoth' ? view.bodyBaseY - 1.5 : view.bodyBaseY,
      scaleX: view.bodyScaleX * (cinder?.scaleX ?? 1.012),
      scaleY: view.bodyScaleY * (cinder?.scaleY ?? 0.988),
      duration: cinder?.duration ?? (1500 + (view.baseY % 4) * 80),
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
    });
  }

  function addGroundEllipse(targetScene, x, y, width, height, color, fillAlpha) {
    const key = 'battle-ground-ellipses';
    const frameSize = 128;
    const diameter = frameSize - 4;
    if (!targetScene.textures.exists(key)) {
      const opacities = [0.1, 0.17, 0.24, 0.3, 0.32, 0.64];
      const canvas = document.createElement('canvas');
      canvas.width = frameSize * 3;
      canvas.height = frameSize * 2;
      const context = canvas.getContext('2d');
      if (!context) return targetScene.add.ellipse(x, y, width, height, color, fillAlpha);
      context.fillStyle = '#fff';
      for (const [index, opacity] of opacities.entries()) {
        const left = index % 3 * frameSize;
        const top = Math.floor(index / 3) * frameSize;
        context.globalAlpha = opacity;
        context.beginPath();
        context.arc(left + frameSize / 2, top + frameSize / 2, diameter / 2, 0, Math.PI * 2);
        context.fill();
      }
      const texture = targetScene.textures.addCanvas(key, canvas);
      for (const [index, opacity] of opacities.entries()) {
        texture.add(String(opacity), 0, index % 3 * frameSize, Math.floor(index / 3) * frameSize, frameSize, frameSize);
      }
    }
    return targetScene.add.image(x, y, key, String(fillAlpha))
      .setDisplaySize(width * frameSize / diameter, height * frameSize / diameter)
      .setTint(color);
  }

  function createUnitView(targetScene, unit, placement) {
    const side = unit.side === 'enemy' ? 'enemy' : 'player';
    const accent = affinityColor(unit.affinity, side);
    const isBoss = Boolean(unit.isBoss || unit.name === BOSS_NAME);
    const role = placement.role || unitRole(unit.heroClass);
    const depthScale = placement.depthScale || 1;
    const family = productionTextureFamily(unit);
    const spatialState = createBattleSpatialState(placement);
    const barWidth = isBoss ? 76 : 64;
    const barHalf = barWidth / 2;
    const container = targetScene.add.container(
      spatialState.persistentPosition.x,
      spatialState.persistentPosition.y
    );
    const aura = addGroundEllipse(targetScene, 0, 35, isBoss ? 96 : 82, isBoss ? 25 : 21, accent, isBoss ? 0.17 : 0.1);
    const bossAura = targetScene.add.ellipse(0, 35, 110, 31, 0x000000, 0)
      .setStrokeStyle(2, 0xa98cff, isBoss ? 0.44 : 0)
      .setVisible(isBoss);
    const bossPresence = targetScene.add.graphics().setPosition(0, -8).setVisible(isBoss);
    if (isBoss) {
      bossPresence.lineStyle(2, 0x70e6ef, 0.2);
      bossPresence.strokeCircle(0, 0, 49);
      bossPresence.lineStyle(2, 0xa98cff, 0.22);
      bossPresence.lineBetween(-38, -34, -48, -45);
      bossPresence.lineBetween(38, -34, 48, -45);
      bossPresence.lineBetween(-44, 27, -54, 34);
      bossPresence.lineBetween(44, 27, 54, 34);
    }
    const deploying = Boolean(pendingBattle?.deployment);
    const art = drawProductionStandee(targetScene, unit, depthScale);
    const body = art?.body ?? targetScene.add.container(0, STANDEE_CONTACT_OFFSET_Y);
    const soles = art?.stage1Rig ? [[166,351],[218,351]] : IDLE_SOLES[art?.rig ? 'cinderRig' : art?.family];
    const shadowWidth = art?.stage1Rig ? 60*depthScale : soles ? Math.abs(soles[1][0] - soles[0][0]) * body.scaleX + 18 * depthScale
      : (isBoss ? 78 : 52) * depthScale;
    const shadowAlpha = soles ? 0.24 : 0.3;
    const shadow = addGroundEllipse(targetScene, 0, STANDEE_CONTACT_OFFSET_Y,
      shadowWidth, (isBoss ? 12 : 9) * depthScale, 0x030609, shadowAlpha);
    const contacts = (soles || []).map(() => ({
      soft: addGroundEllipse(targetScene, 0, 0, 24 * depthScale, 9 * depthScale, 0x020407, 0.32),
      core: addGroundEllipse(targetScene, 0, 0, 15 * depthScale, 4 * depthScale, 0x010205, 0.64),
    }));
    const hud = resolveUnitHudLayout(unit, placement);
    if (art?.stage1Rig) hud.top = Math.floor(getBattleUnitHeadY(unit,placement)-28);
    const hudBack = targetScene.add.rectangle(0, hud.top + (isBoss ? 14 : 22), hud.width + 2, isBoss ? hud.height + 4 : 19, 0x02070d, 0.6);
    const statusX = side === 'enemy' ? 44 : -44;
    const hpBack = targetScene.add.rectangle(-barHalf - 2, hud.top + 17, barWidth + 4, 8, 0x02070d, 0.97)
      .setOrigin(0, 0.5)
      .setStrokeStyle(1, 0xf3e4bd, 0.46);
    const hpFill = targetScene.add.rectangle(-barHalf, hud.top + 17, barWidth, 5, side === 'enemy' ? 0xe05c86 : 0x68d99e, 1).setOrigin(0, 0.5);
    const barrierBack = targetScene.add.rectangle(-barHalf - 1, hud.top + 22, barWidth + 2, 3, 0x02070d, 0)
      .setOrigin(0, 0.5)
      .setStrokeStyle(1, 0x70e6ef, 0.46);
    const barrierFill = targetScene.add.rectangle(-barHalf, hud.top + 22, barWidth, 2, 0x70e6ef, 0).setOrigin(0, 0.5);
    const energyBack = targetScene.add.rectangle(-barHalf - 1, hud.top + 28, barWidth + 2, 5, 0x15283b, 1)
      .setOrigin(0, 0.5)
      .setStrokeStyle(1, 0xb4d9ff, 0.75);
    const energyFill = targetScene.add.rectangle(-barHalf, hud.top + 28, barWidth, 3, 0x76c5ff, 1).setOrigin(0, 0.5);
    const lowHealthMark = targetScene.add.star(barHalf + 7, hud.top + 17, 4, 2, 5, 0xffc46b, 1)
      .setStrokeStyle(1, 0x02070d, 0.9)
      .setVisible(false);
    const ultimateReadyMark = targetScene.add.star(barHalf + 7, hud.top + 27, 4, 2, 5, 0xf0dfba, 1)
      .setStrokeStyle(1, accent, 0.96)
      .setVisible(false);
    const name = targetScene.add.text(0, hud.top, unit.isBoss ? hud.name : '', {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#e8e0d2',
      stroke: '#02070d',
      strokeThickness: 3,
      align: 'center',
    }).setFixedSize(hud.width, 0).setOrigin(0.5, 0);
    const statusBack = targetScene.add.rectangle(statusX, 20, 40, 16, 0x02070d, 0.9)
      .setStrokeStyle(1, 0x70e6ef, 0.42)
      .setVisible(false);
    const statusText = targetScene.add.text(statusX, 12, '', {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '9px',
      fontStyle: 'bold',
      color: '#e8e0d2',
      stroke: '#02070d',
      strokeThickness: 2,
      align: 'center',
      letterSpacing: 0.4,
      lineSpacing: -1,
    }).setFixedSize(38, 0).setOrigin(0.5, 0).setVisible(false);

    container.add([
      bossPresence,
      bossAura,
      aura,
      shadow,
      ...contacts.flatMap(({ soft, core }) => [soft, core]),
      body,
      hudBack,
      hpBack,
      hpFill,
      barrierBack,
      barrierFill,
      energyBack,
      energyFill,
      lowHealthMark,
      ultimateReadyMark,
      name,
      statusBack,
      statusText,
    ]);
    if (deploying) {
      container.list.forEach((child) => child.setVisible(Boolean(art) && (child === body || child === shadow)));
    }
    container.setDepth(100 + placement.groundY);
    const view = {
      container,
      body,
      aura,
      bossAura,
      bossPresence,
      shadow,
      shadowAlpha,
      contacts,
      soles,
      soleRow: soles ? Math.max(soles[0][1], soles[1][1]) : 351,
      hpBack,
      hpFill,
      barrierBack,
      barrierFill,
      energyBack,
      energyFill,
      lowHealthMark,
      ultimateReadyMark,
      name,
      statusBack,
      statusText,
      side,
      role,
      accent,
      isBoss,
      isMelee: placement.isMelee,
      attackReach: placement.attackReach,
      slotId: placement.slotId,
      spatialState,
      standee: art?.standee,
      rig: art?.rig,
      stage1Rig: art?.stage1Rig,
      textureMap: art?.textureMap || null,
      family: art?.family || 'placeholder',
      variantTint: side === 'enemy' ? ENEMY_VARIANT_TINTS[unit.name] : undefined,
      baseX: placement.formationX,
      baseY: placement.formationY,
      formationX: placement.formationX,
      formationY: placement.formationY,
      combatX: placement.combatX,
      combatY: placement.combatY,
      groundY: placement.groundY,
      depthScale,
      hudTop: hud.top,
      hudBack,
      maxHp: Math.max(1, unit.maxHp || 1),
      bodyBaseX: body.x,
      bodyBaseY: body.y,
      bodyScaleX: body.scaleX,
      bodyScaleY: body.scaleY,
      actionLockUntil: 0,
      motionToken: 0,
      pendingDefeat: unit.hp <= 0,
      defeated: false,
      engaged: false,
    };
    if (!view.defeated) startIdleMotion(targetScene, view);
    return view;
  }

  function createBossHud(targetScene, battle) {
    const boss = battle?.enemies?.find((unit) => unit.isBoss || unit.name === BOSS_NAME);
    if (!boss) return;
    const frame = targetScene.add.rectangle(0, 0, 286, 44, 0x02070d, 0.9)
      .setStrokeStyle(1, 0xd7b76f, 0.78);
    const badgeBack = targetScene.add.rectangle(-112, -12, 43, 15, 0x54253a, 0.96)
      .setStrokeStyle(1, 0xf0b24b, 0.76);
    const badge = targetScene.add.text(-112, -12, 'BOSS', {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '8px',
      fontStyle: 'bold',
      color: '#efddbb',
      letterSpacing: 0.8,
    }).setOrigin(0.5);
    const title = targetScene.add.text(-3, -12, boss.name.toUpperCase(), {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '12px',
      fontStyle: 'bold',
      color: '#e5d3b4',
      stroke: '#02070d',
      strokeThickness: 3,
      letterSpacing: 0.8,
    }).setOrigin(0.5);
    const hpValue = targetScene.add.text(116, -12, '100%', {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '9px',
      fontStyle: 'bold',
      color: '#e8e0d2',
      stroke: '#02070d',
      strokeThickness: 2,
    }).setOrigin(0.5);
    const hpBack = targetScene.add.rectangle(-124, 7, 248, 9, 0x081019, 0.98)
      .setOrigin(0, 0.5)
      .setStrokeStyle(1, 0xf3e4bd, 0.38);
    const hpFill = targetScene.add.rectangle(-123, 7, 246, 6, 0xe05c86, 1).setOrigin(0, 0.5);
    const barrierBack = targetScene.add.rectangle(-123, 15, 246, 4, 0x081019, 0)
      .setOrigin(0, 0.5)
      .setStrokeStyle(1, 0x70e6ef, 0.42);
    const barrierFill = targetScene.add.rectangle(-122, 15, 244, 2, 0x70e6ef, 0).setOrigin(0, 0.5);
    const leftRune = targetScene.add.star(-135, 0, 4, 3, 7, 0x70e6ef, 0.9);
    const rightRune = targetScene.add.star(135, 0, 4, 3, 7, 0xa98cff, 0.9);
    const container = targetScene.add.container(BATTLEFIELD_CENTER_X, 54, [
      frame,
      badgeBack,
      badge,
      title,
      hpValue,
      hpBack,
      hpFill,
      barrierBack,
      barrierFill,
      leftRune,
      rightRune,
    ])
      .setDepth(1900);
    targetScene.bossHud = { container, unitId: boss.id, hpFill, hpValue, barrierBack, barrierFill };
  }

  function buildUnitViews(targetScene, battle) {
    targetScene.unitViews = new Map();
    const resolve = battle?.deployment ? resolveDeploymentFormation : resolveBattleFormation;
    resolve(battle?.player || [], 'player').forEach((placement) => {
      targetScene.unitViews.set(placement.unit.id, createUnitView(targetScene, placement.unit, placement));
    });
    resolve(battle?.enemies || [], 'enemy').forEach((placement) => {
      targetScene.unitViews.set(placement.unit.id, createUnitView(targetScene, placement.unit, placement));
    });
    if (!battle?.deployment) createBossHud(targetScene, battle);
  }

  function playFloat(targetScene, view, label, color, kind = 'damage', options = {}) {
    if (!view) return;
    if(options.approvedFloat&&!targetScene.reducedMotion){
      const hurt=view.stage1Rig?.anchor('hurt')||{x:0,y:-45};
      const ft=registerTransient(targetScene,targetScene.add.text(view.container.x+hurt.x,view.container.y+hurt.y-26,label,{fontFamily:'Inter, system-ui, sans-serif',fontSize:'18px',fontStyle:'bold',color,stroke:'#000',strokeThickness:4,align:'center'}).setOrigin(.5).setDepth(2200));
      const duration=760/Math.max(.5,targetScene.playbackSpeed||1);
      targetScene.tweens.add({targets:ft,y:ft.y-38,duration,ease:'Linear',onComplete:()=>ft.destroy()});
      targetScene.tweens.add({targets:ft,alpha:0,delay:duration*.75,duration:duration*.25,ease:'Linear'});
      return;
    }
    const actionKind = options.actionKind || 'basic';
    const floatPresentation = resolveCombatFloatPresentation({
      kind,
      amount: options.amount || 0,
      maxHp: view.maxHp,
      actionKind,
      isBoss: view.isBoss,
    });
    const isAbility = kind === 'ability';
    const laneOffset = options.eventId == null ? 0 : ((Number(options.eventId) % 3) - 1) * 7;
    const float = registerTransient(targetScene, targetScene.add.text(
      view.container.x + laneOffset,
      view.container.y - (view.isBoss ? 86 : isAbility ? 76 : 62),
      label,
      {
      fontFamily: 'system-ui, sans-serif',
      fontSize: `${floatPresentation.fontSize}px`,
      fontStyle: 'bold',
      color,
      stroke: '#02070d',
      strokeThickness: isAbility || kind === 'status' ? 3 : 4,
      align: 'center',
      wordWrap: isAbility ? { width: 154, useAdvancedWrap: true } : undefined,
      backgroundColor: isAbility ? 'rgba(2, 7, 13, 0.74)' : undefined,
      padding: isAbility ? { x: 6, y: 3 } : undefined,
    }).setOrigin(0.5).setDepth(2200));
    float.setScale(targetScene.reducedMotion ? 1 : floatPresentation.startScale);
    targetScene.tweens.add({
      targets: float,
      y: targetScene.reducedMotion ? float.y : float.y - floatPresentation.rise,
      scale: targetScene.reducedMotion ? 1 : 1.04,
      alpha: 0,
      delay: targetScene.reducedMotion ? 110 : 0,
      duration: targetScene.reducedMotion ? 180 : floatPresentation.duration,
      ease: isAbility ? 'Quad.out' : 'Back.out',
      onComplete: () => float.destroy(),
    });
  }

  function finishUnitAction(targetScene, view, token, preservePosition = false) {
    if (!view || view.defeated || view.motionToken !== token) return;
    view.spatialState = transitionBattleSpatialState(view.spatialState, BATTLE_SPATIAL_EVENT.RECOVER);
    if (!preservePosition && (!view.isMelee || view.engaged)) settlePersistentUnitPosition(view);
    startIdleMotion(targetScene, view);
  }

  function cinderMotionSpeed(targetScene) {
    return battleMotionMultiplier(targetScene.playbackSpeed);
  }

  function schedulePose(targetScene, view, token, delay, state, transform = null) {
    schedulePresentationCall(targetScene, delay, () => {
      if (!view || view.defeated || view.motionToken !== token) return;
      setStandeeTexture(targetScene, view, state);
      if (!transform) return;
      targetScene.tweens.killTweensOf(view.body);
      targetScene.tweens.add({
        targets: view.body,
        ...transform,
        ease: transform.ease || 'Cubic.out',
      });
    });
  }

  function hasFrontlineFrames(targetScene, view) {
    const config = FRONTLINE_FRAMES[view?.family];
    return Boolean(!view?.stage1Rig && config && !targetScene.reducedMotion && targetScene.textures.exists(config.texture)
      && targetScene.textures.get(config.texture).has(config.last));
  }

  function frontlineSprite(targetScene, view) {
    const sprite = targetScene.add.image(view.bodyBaseX, view.bodyBaseY, FRONTLINE_FRAMES[view.family].texture, 0)
      .setOrigin(.5, CINDER_SOLE / CINDER_CELL).setScale(view.bodyScaleX, view.bodyScaleY)
      .setVisible(false);
    view.container.addAt(sprite, view.container.getIndex(view.body));
    return sprite;
  }

  function showFrontlineFrame(targetScene, view, frame, facing = view.side === 'player' ? 1 : -1) {
    const sprite = view.frontlineAction ??= frontlineSprite(targetScene, view);
    sprite.setPosition(view.bodyBaseX, view.bodyBaseY).setFlipX(facing < 0).setFrame(frame).setVisible(true);
    view.body.setVisible(false);
    return sprite;
  }

  function createFrontlineRun(targetScene, view) {
    const config = FRONTLINE_FRAMES[view.family];
    const root = view.frontlineAction ??= frontlineSprite(targetScene, view);
    root.setPosition(view.bodyBaseX, view.bodyBaseY);
    return {
      root,
      authored: true,
      pose(traveled, _distance, directionX, brake, launch) {
        const strideScale = config.support ? 1 : 1.12;
        const units = traveled / view.bodyScaleX * strideScale;
        let frame = cinderDistanceFrame(units, config.runDistance);
        let footCorrection = 0;
        if (config.support && !brake && !launch) {
          const support = config.support[frame];
          if (support) {
            const [plant, current] = support;
            const phase = units % config.runDistance.at(-1);
            footCorrection = clamp((plant - current - phase) * view.bodyScaleX, -13, 13);
          }
        }
        if (brake >= 1) frame = config.guard;
        else if (brake > 0) frame = config.brake[Math.min(config.brake.length - 1, Math.floor(brake * config.brake.length))];
        else if (launch > 0) frame = launch > .5 ? config.guard : config.brake[Math.min(2, config.brake.length - 1)];
        if (config.support) root.setPosition(view.bodyBaseX + directionX * footCorrection, view.bodyBaseY);
        root.setFrame(frame).setFlipX(directionX < -.14);
        return { feet: null, rise: config.airborne.has(frame) ? 17 * view.bodyScaleY : 0 };
      },
    };
  }

  function animateFrontlineFrames(targetScene, view, token, kind) {
    const { actions, punchReach } = FRONTLINE_FRAMES[view.family];
    const { frames, durations, approach } = actions[kind];
    const speed = cinderMotionSpeed(targetScene);
    setStandeeTexture(targetScene, view, kind);
    const opponent = kind === 'attack' ? view.engagementTarget : null;
    const dx = opponent ? opponent.container.x - view.container.x : 0;
    const dy = opponent ? opponent.container.y - view.container.y : 0;
    const facing = dx ? Math.sign(dx) : view.side === 'player' ? 1 : -1;
    const sprite = showFrontlineFrame(targetScene, view, frames[0], facing);
    const step = opponent && !opponent.defeated
      ? clamp(Math.abs(dx) - punchReach * view.bodyScaleX - 18, 0, 25)
      : 0;
    const approachWeight = approach ?? [0, 0, 0.06, 0.48, 1, 0.86, 0.36, 0];
    let elapsed = durations[0];
    for (let index = 1; index < frames.length; index++) {
      schedulePresentationCall(targetScene, elapsed / speed, () => {
        if (view.motionToken !== token || view.defeated) return;
        sprite.setFrame(frames[index]);
        if (step) {
          const weight = approachWeight[index];
          sprite.setPosition(view.bodyBaseX + step * facing * weight,
            view.bodyBaseY + clamp(dy * .24, -8, 8) * weight);
        }
      });
      elapsed += durations[index];
    }
    view.actionLockUntil = targetScene.time.now + elapsed / speed;
    if (kind === 'ultimate') view.frontlineRelease = targetScene.time.now + frontlineImpact(view, kind) / speed;
    schedulePresentationCall(targetScene, elapsed / speed, () => finishUnitAction(targetScene, view, token));
  }

  function frontlineImpact(view, kind) {
    if (view.family === 'cinder') return cinderActionImpact(kind);
    const { durations, impact } = FRONTLINE_FRAMES[view.family].actions[kind];
    return durations.slice(0, impact).reduce((time, duration) => time + duration, 0);
  }

  function cinderPunchTiming(targetScene) {
    const { windupMs, extensionMs, holdMs, recoverMs } = CINDER_MOTION_PROFILE.attack;
    const speed = cinderMotionSpeed(targetScene);
    return {
      windup: windupMs / speed,
      extension: extensionMs / speed,
      contact: (windupMs + extensionMs) / speed,
      recovery: (windupMs + extensionMs + holdMs) / speed,
      total: (windupMs + extensionMs + holdMs + recoverMs) / speed,
    };
  }

  function animateCinderAttack(targetScene, view, token, direction) {
    const timing = cinderPunchTiming(targetScene);
    view.actionLockUntil = targetScene.time.now + timing.total;
    setStandeeTexture(targetScene, view, 'idle');
    targetScene.tweens.add({
      targets: view.body,
      x: view.bodyBaseX - direction * 3,
      duration: timing.windup,
      ease: 'Quad.in',
    });
    schedulePose(targetScene, view, token, timing.windup, 'attack', {
      x: view.bodyBaseX + direction * 12,
      duration: timing.extension,
      ease: 'Quad.out',
    });
    schedulePose(targetScene, view, token, timing.recovery, 'idle', {
      x: view.bodyBaseX,
      duration: timing.total - timing.recovery,
      ease: 'Sine.inOut',
    });
    schedulePresentationCall(targetScene, timing.total, () => finishUnitAction(targetScene, view, token));
  }

  function animateCinderAbility(targetScene, view, token, kind) {
    const profile = CINDER_MOTION_PROFILE[kind];
    const speed = cinderMotionSpeed(targetScene);
    const windup = profile.windupMs / speed;
    const hold = profile.holdMs / speed;
    const recover = profile.recoverMs / speed;
    const total = windup + hold + recover;
    const charge = kind === 'ultimate';
    const direction = view.side === 'player' ? 1 : -1;
    view.actionLockUntil = targetScene.time.now + total;
    setStandeeTexture(targetScene, view, 'skill');
    targetScene.tweens.add({
      targets: view.body,
      x: view.bodyBaseX - direction * (charge ? 5 : 2),
      duration: windup,
      ease: 'Quad.out',
    });
    schedulePose(targetScene, view, token, windup, kind, {
      x: view.bodyBaseX + direction * (charge ? 20 : 0),
      duration: charge ? profile.driveMs / speed : windup,
      ease: 'Cubic.out',
    });
    schedulePose(targetScene, view, token, windup + hold, charge ? 'skill' : 'idle', {
      x: view.bodyBaseX,
      duration: recover,
      ease: 'Sine.inOut',
    });
    schedulePresentationCall(targetScene, total, () => finishUnitAction(targetScene, view, token));
  }

  function animateRangedTraineePose(targetScene, view, token, kind) {
    const speed = Math.min(2.25, Math.max(0.5, targetScene.playbackSpeed || 1));
    const reduced = targetScene.reducedMotion;
    const anticipation = reduced ? 0 : (kind === 'ultimate' ? 115 : 95) / speed;
    const hold = reduced ? 185 : (kind === 'ultimate' ? 430 : kind === 'skill' ? 330 : 230) / speed;
    const recovery = reduced ? 0 : 140 / speed;
    const total = anticipation + hold + recovery;
    view.actionLockUntil = targetScene.time.now + total;
    const direction = view.side === 'player' ? 1 : -1;
    setStandeeTexture(targetScene, view, anticipation ? 'move' : kind);
    if (anticipation) {
      targetScene.tweens.add({
        targets: view.body,
        x: view.bodyBaseX - direction * 3,
        y: view.bodyBaseY + 1,
        duration: anticipation,
        ease: 'Sine.in',
      });
      schedulePose(targetScene, view, token, anticipation, kind, {
        x: view.bodyBaseX + direction * (kind === 'attack' ? 6 : 2),
        y: view.bodyBaseY - (kind === 'ultimate' ? 5 : 0),
        duration: Math.min(100, hold),
      });
    }
    if (recovery) schedulePose(targetScene, view, token, anticipation + hold, 'idle', {
      x: view.bodyBaseX,
      y: view.bodyBaseY,
      duration: recovery,
      ease: 'Sine.inOut',
    });
    schedulePresentationCall(targetScene, total, () => finishUnitAction(targetScene, view, token));
  }

  function settlePersistentUnitPosition(view) {
    const position = view.spatialState.persistentPosition;
    view.container.setPosition(position.x, position.y).setDepth(Math.round(position.y + STANDEE_CONTACT_OFFSET_Y));
  }

  function positioningDiagnostics(targetScene) {
    return [...(targetScene.unitViews?.values() || [])].map((view) => ({
      slotId: view.slotId,
      side: view.side,
      role: view.role,
      melee: view.isMelee,
      attackReach: view.attackReach,
      engaged: view.engaged,
      phase: view.spatialState.phase,
      action: view.spatialState.action,
      x: Math.round(view.container.x * 10) / 10,
      y: view.container.y,
      formationPosition: copyPosition(view.spatialState.formationPosition),
      combatPosition: copyPosition(view.spatialState.combatPosition),
      persistentPosition: copyPosition(view.spatialState.persistentPosition),
      formationX: view.formationX,
      combatX: view.combatX,
      groundY: view.groundY,
      depthScale: view.depthScale,
      hudTop: view.container.y + view.hudTop,
      hudWidth: 88,
    }));
  }

  function runApproach(targetScene, view, destination, onReady, entrance = null, forAttack = false) {
    const origin = copyPosition(view.container);
    const path = entrance?.path;
    const distance = path
      ? path.slice(1).reduce((sum, point, index) => sum + battleDistance(path[index], point), 0)
      : battleDistance(origin, destination);
    view.spatialState = { ...view.spatialState, combatPosition: destination, persistentPosition: destination };
    view.engaged = true;
    const run = { waiters: onReady ? [onReady] : [], tween: null, entranceRig: null };
    view.approachRun = run;

    const finishRun = () => {
      if (view.approachRun !== run) return;
      view.approachRun = null;
      run.entranceRig?.body.destroy();
      settlePersistentUnitPosition(view);
      startIdleMotion(targetScene, view);
      runtimeBattleDiagnostics.positioning = positioningDiagnostics(targetScene);
      run.waiters.forEach((ready) => ready());
    };
    if (distance < 1 || targetScene.reducedMotion) {
      finishRun();
      return;
    }

    view.motionToken += 1;
    resetBodyTransform(targetScene, view);
    setStandeeTexture(targetScene, view, 'run');
    if (!view.stage1Rig) {
      if (hasFrontlineFrames(targetScene, view)) view.runRig ??= createFrontlineRun(targetScene, view);
      view.runRig ??= createMeleeRun(targetScene, view);
    }
    if (view.runRig) {
      view.body.setVisible(false);
      view.runRig.root.setVisible(true);
    }
    const entry = view.stage1Rig?.entry;
    const pace = forAttack ? entry?.attackApproachPace : entry?.approachPace;
    const previewDistance = distance * (entry?.entrancePace?.stageWidth ?? BATTLEFIELD_WIDTH) / BATTLEFIELD_WIDTH;
    const travelMs = pace
      ? clamp(Math.round(previewDistance * pace.msPerUnit), pace.minMs, pace.maxMs)
      : 1000 * distance / BATTLE_RUN_SPEED;
    const duration = entrance?.duration ?? travelMs / cinderMotionSpeed(targetScene);
    const directionX = (destination.x - origin.x) / distance;
    const directionY = (destination.y - origin.y) / distance;
    const travel = { progress: 0 };
    let previousDistance = 0, previousProgress = 0, previousX = origin.x, previousY = origin.y;
    const entranceFamily = entrance && view.stage1Rig?.entry.entranceRig;
    if (entranceFamily) {
      run.entranceRig = createStage1Rig(targetScene, entranceFamily,
        view.approvedFacing || Math.sign(directionX) || 1, view.bodyBaseY, view.depthScale);
      if (run.entranceRig) {
        view.container.addAt(run.entranceRig.body, view.container.getIndex(view.body));
        view.body.setVisible(false);
      }
    }
    const rig = run.entranceRig ?? view.stage1Rig;
    const previewMove = rig?.entry.previewRig;
    const moveState = run.entranceRig?.entry.initialState ?? (entrance && rig?.entry.states.enter ? 'enter' : 'move');
    const fixedMove = previewMove && !rig.entry.states[moveState].loop;
    const moveClipRate = rig?.entry.entrancePace?.clipRate;
    const authoredBrake = Boolean(rig?.entry.emberViolet && duration >= 110);
    const brakeFraction = authoredBrake ? Math.min(.48, 190 / cinderMotionSpeed(targetScene) / duration) : 0;
    let braking = false;
    const cue = marker => targetScene.rosterPreviewEffects.cue(view, marker);
    if (previewMove) rig.play(moveState, {onMarker: cue});
    let ghostElapsed = 0;
    const authored = Boolean(view.runRig?.authored);
    const brakeTime = authored ? Math.min(.72, 210 / cinderMotionSpeed(targetScene) / duration) : 0;
    const brakeStart = 1 - brakeTime;
    const launchTime = authored && !entrance ? Math.min(.18, 52 / cinderMotionSpeed(targetScene) / duration) : 0;
    const applyRun = () => {
      const progress = travel.progress;
      const brake = brakeTime ? clamp((progress - brakeStart) / brakeTime, 0, 1) : 0;
      const launch = launchTime ? Math.max(0, 1 - progress / launchTime) : 0;
      const pathProgress = authored
        ? (progress <= brakeStart ? progress / (1 - brakeTime / 2)
          : 1 - brakeTime / (2 - brakeTime) * (1 - brake) ** 2)
        : entrance ? progress
          : pace ? progress * progress * (3 - 2 * progress)
            : runTravelProgress(progress);
      let traveled = distance * pathProgress;
      let x = origin.x + directionX * traveled;
      let y = origin.y + directionY * traveled;
      if (path) {
        const step = progress * (path.length - 1);
        const from = path[Math.floor(step)];
        const to = path[Math.min(Math.floor(step) + 1, path.length - 1)];
        const fraction = step % 1;
        x = from.x + (to.x - from.x) * fraction;
        y = from.y + (to.y - from.y) * fraction;
        traveled = previousDistance + Math.hypot(x - previousX, y - previousY);
      }
      const facing = Math.abs(x - previousX) > .01 ? Math.sign(x - previousX) : view.approvedFacing || Math.sign(directionX);
      previousX = x;
      previousY = y;
      view.container.setPosition(x, y);
      const depth = Math.round(y + STANDEE_CONTACT_OFFSET_Y);
      if (view.container.depth !== depth) view.container.setDepth(depth);
      if (rig) {
        if (facing && facing !== view.approvedFacing) {
          view.approvedFacing = facing;
          rig.setFacing(facing);
          if (run.entranceRig) view.stage1Rig.setFacing(facing);
        }
        const delta = Math.max(0, progress - previousProgress);
        const motionMs = delta * duration * cinderMotionSpeed(targetScene);
        const stepDistance = Math.max(0, traveled - previousDistance);
        if (authoredBrake && progress >= 1 - brakeFraction) {
          if (!braking) {
            braking = true;
            rig.play('brake', {onMarker: cue});
          }
          const brakeStep = progress - Math.max(previousProgress, 1 - brakeFraction);
          rig.update(brakeStep * rig.duration('brake') / brakeFraction);
        } else if (fixedMove) rig.update(delta * rig.duration(moveState));
        else if (moveClipRate) rig.update(motionMs * moveClipRate);
        else rig.move(stepDistance, motionMs);
        if (rig.entry.emberViolet && !braking) targetScene.rosterPreviewEffects.approach(view, stepDistance, motionMs);
        if (fixedMove && progress > .06 && progress < .63) {
          ghostElapsed += motionMs;
          if (ghostElapsed > 48) {
            ghostElapsed = 0;
            spawnPreviewGhost(targetScene, view, view.family === 'dusk' ? 0x7c3aed : 0x38bdf8);
          }
        }
      } else if (view.runRig) {
        const { feet, rise } = view.runRig.pose(traveled, distance, directionX, authored ? brake : directionY, launch);
        view.runFeet = feet;
        view.runRise = rise;
      } else if (!view.isMelee && view.family !== 'lanternMoth') {
        const stride = clamp(Math.min(traveled, distance - traveled) / 10, 0, 1);
        view.body.y = view.bodyBaseY - sampleRunBody(traveled) * stride;
      }
      previousDistance = traveled;
      previousProgress = progress;
    };
    applyRun();
    run.tween = targetScene.tweens.add({
      targets: travel, progress: 1, duration, delay: entrance?.delay ?? 0, ease: 'Linear',
      onUpdate: applyRun,
      onComplete: finishRun,
    });
    if (!entrance && view.webUntil > targetScene.time.now) updateWebbedRun(targetScene, view);
  }

  function playOpeningRuns(targetScene, plan, onComplete) {
    targetScene.combatStarted = true;
    for (const unit of [...pendingBattle.player, ...pendingBattle.enemies]) {
      const view = targetScene.unitViews.get(unit.id);
      if (!view) continue;
      view.engagementTarget = targetScene.unitViews.get(unit.attackTargetId);
      view.spatialState = transitionBattleSpatialState(view.spatialState, BATTLE_SPATIAL_EVENT.START);
    }
    targetScene.openingRuns = plan.length;
    if (!plan.length) onComplete?.();
    for (const entry of plan) {
      const view = targetScene.unitViews.get(entry.id);
      view.container.setPosition(entry.origin.x, entry.origin.y);
      runApproach(targetScene, view, entry.destination, () => {
        targetScene.openingRuns -= 1;
        if (!targetScene.openingRuns && scene === targetScene) onComplete?.();
      }, entry);
    }
  }

  function playEntrance(speed, onComplete) {
    if (!scene?.unitViews) return false;
    playOpeningRuns(scene, planBattleEntrance(pendingBattle, speed), onComplete);
    return true;
  }

  function startMeleeEngagement(targetScene) {
    if (!targetScene?.unitViews || targetScene.combatStarted) return;
    const current = new Map([...targetScene.unitViews].map(([id, view]) => [id, copyPosition(view.container)]));
    playOpeningRuns(targetScene, planBattleEntrance(pendingBattle, 1, current));
  }

  function approachAttackTarget(targetScene, view, target, onReady, forAttack = true) {
    if (!view || !target || view.defeated || target.defeated) {
      onReady?.();
      return;
    }
    if (view.state === 'knockdown' && view.actionLockUntil > targetScene.time.now && !targetScene.reducedMotion) {
      schedulePresentationCall(targetScene, view.actionLockUntil - targetScene.time.now, () => approachAttackTarget(targetScene, view, target, onReady, forAttack));
      return;
    }
    const occupied = [...targetScene.unitViews.values()]
      .filter((ally) => ally !== view && ally.side === view.side && !ally.defeated)
      .map((ally) => ally.spatialState.persistentPosition);
    const live = target.container;
    if (battleDistance(view.container, live) <= view.attackReach) {
      onReady?.();
      return;
    }
    const planned = target.spatialState.persistentPosition;
    const destination = view.isMelee
      ? resolveMeleeApproach(view.container, planned, view.side, occupied)
      : resolveRangedApproach(view.container, planned, view.attackReach, occupied, view.side);
    if (!destination && target.approachRun && onReady) {
      target.approachRun.waiters.push(() => approachAttackTarget(targetScene, view, target, onReady, forAttack));
    } else if (destination) {
      const ready = onReady && (() => approachAttackTarget(targetScene, view, target, onReady, forAttack));
      runApproach(targetScene, view, destination, ready, null, forAttack);
    } else {
      onReady?.();
    }
  }

  function stopApproachRun(view) {
    const run = view.approachRun;
    if (!run) return null;
    view.approachRun = null;
    run.tween?.stop();
    run.entranceRig?.body.destroy();
    if (run.entranceRig) view.body.setVisible(true);
    const position = copyPosition(view.container);
    view.spatialState = { ...view.spatialState, combatPosition: position, persistentPosition: position };
    return run;
  }

  function retargetAfterDefeat(targetScene, defeated, retargets = []) {
    // The simulation can already have a result while the last hits are still playing.
    if (targetScene.resultSettled) return;
    defeated.knockoutRetargets = new Map(retargets);
    for (const [id, fighter] of targetScene.unitViews) {
      if (fighter.side === defeated.side || fighter.defeated || fighter.engagementTarget !== defeated) continue;
      // Actor lanes can show a later knockout first. Follow the recorded
      // replacements through any targets that have already fallen on screen.
      let next = targetScene.unitViews.get(defeated.knockoutRetargets.get(id));
      while (next?.defeated) next = targetScene.unitViews.get(next.knockoutRetargets?.get(id));
      fighter.engagementTarget = next;
      if (!next) {
        // Release actions waiting on a run after its final target falls.
        const run = stopApproachRun(fighter);
        if (run) {
          startIdleMotion(targetScene, fighter);
          run.waiters.forEach((ready) => ready());
        }
        continue;
      }
      const advance = () => {
        if (fighter.defeated || fighter.engagementTarget !== next || next.defeated
          || targetScene.resultSettled) return;
        if (targetScene.resultPending) {
          const lane = targetScene.battleEventLanes.get(id);
          const attacksNext = (entry) => entry?.context.actionKind === 'basic' && entry.event.type === 'damage'
            && targetScene.unitViews.get(entry.event.targetId) === next;
          if (!lane || !(attacksNext(lane.current) || lane.events.some(attacksNext))) return;
        }
        const recovery = fighter.actionLockUntil - targetScene.time.now;
        if (recovery > 0 && !targetScene.reducedMotion) {
          schedulePresentationCall(targetScene, recovery, advance);
          return;
        }
        const run = stopApproachRun(fighter);
        if (run) startIdleMotion(targetScene, fighter);
        // Keep recorded actions queued when a running fighter changes course.
        const resume = run?.waiters.length ? () => run.waiters.forEach((ready) => ready()) : undefined;
        approachAttackTarget(targetScene, fighter, next, resume, false);
      };
      advance();
    }
  }

  // The game engine still decides every hit and its damage.
  function spawnPreviewGhost(scene, view, tint) {
    const ghost = registerTransient(scene, view.stage1Rig.captureGhost(view.container.x, view.container.y, tint)
      .setDepth(view.container.depth - 1));
    scene.tweens.add({targets: ghost, alpha: 0, duration: 280 / cinderMotionSpeed(scene),
      onComplete: () => ghost.destroy()});
  }

  function playStage1Action(targetScene, view, state, onImpact, onContact, onFinished, previewTargets) {
    const rig = view.stage1Rig;
    const token = ++view.motionToken;
    // Never let a legacy pose or sprite obscure the approved rig.
    resetBodyTransform(targetScene, view);
    view.state = state;
    const opponent = view.engagementTarget;
    if (opponent && !opponent.defeated && Math.abs(opponent.container.x-view.container.x)>1) {view.approvedFacing=Math.sign(opponent.container.x-view.container.x);rig.setFacing(view.approvedFacing);}
    if (view.family === 'dusk' && ['attack', 'skill', 'ultimate'].includes(state)) {
      const targets = previewTargets?.filter(Boolean) ?? (opponent ? [opponent] : []);
      view.previewMotion = {targets, facing: view.approvedFacing || 1, ghostElapsed: 0};
    }
    view.actionLockUntil = targetScene.time.now + rig.duration(state) / Math.max(.5,targetScene.playbackSpeed || 1);
    if (state === 'attack') view.spatialState = transitionBattleSpatialState(view.spatialState,BATTLE_SPATIAL_EVENT.ATTACK);
    let settled = false;
    const settle = () => {
      if (settled) return;
      settled = true;
      if (view.stage1PendingImpact === settle) view.stage1PendingImpact = null;
      onImpact?.();
    };
    if (onImpact) view.stage1PendingImpact = settle;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (view.stage1PendingFinish === finish) view.stage1PendingFinish = null;
      settle();
      onFinished?.();
    };
    if (onFinished) view.stage1PendingFinish = finish;
    if (state !== 'hit') playRigSound(view, state);
    rig.play(state,{
      onMarker(marker) {
        if (view.motionToken !== token || view.defeated) return;
        if (rig.entry.previewRig) {
          rig.applyPose(marker.pose);
          targetScene.rosterPreviewEffects.duskMotion(view, marker.frame, 0);
          targetScene.rosterPreviewEffects.cue(view, marker, view.previewMotion?.targets[0]);
        }
        if (marker.type === 'ground_hit' && rig.stage2Vfx) {
          const direction = -view.approvedFacing;
          playStage2Impact(targetScene, view, {x: 14 * direction * rig.scaleFactor, y: rig.body.y - 2 * rig.scaleFactor}, 'dust');
          return;
        }
        if (marker.type !== 'impact' && marker.type !== 'release' && marker.type !== 'fortify_start') return;
        if (!rig.entry.previewRig) rig.applyPose(marker.pose);
        if (view.family === 'yssa' && marker.type === 'release') rig.stage2Vfx?.release();
        onContact?.(marker);
        if (marker.type === 'impact') settle();
      },
      onComplete() {
        settle();
        if (view.motionToken === token && !view.defeated) {
          view.actionLockUntil = 0;
          finishUnitAction(targetScene,view,token);
        }
        finish();
      }
    });
  }

  // Presentation only: existing damage events remain authoritative. No stun,
  // displacement, or additional hit is added to the game simulation.
  function animateKnockdown(targetScene, view) {
    if (!view || view.defeated || targetScene.reducedMotion || view.state === 'knockdown') return;
    const rig = view.stage1Rig;
    const speed = Math.max(.5, targetScene.playbackSpeed || 1);
    const authored = Boolean(rig?.entry.states.knockdown);
    const duration = authored ? rig.duration('knockdown') / speed : 700 / speed;
    const run = stopApproachRun(view);
    const waiters = run?.waiters || [];
    // Lock the presentation before settling interrupted action callbacks, so
    // queued attacks cannot overwrite the fall. Those actions are never lost.
    view.state = 'knockdown';
    view.actionLockUntil = targetScene.time.now + duration;
    ++view.motionToken;
    if (rig) {
      rig.player.cancelPendingCallbacks();
      view.stage1PendingImpact?.();
      view.stage1PendingFinish?.();
    }
    const resume = () => waiters.forEach(ready => ready());
    if (view.defeated) { resume(); return; }
    if (authored) {
      playStage1Action(targetScene, view, 'knockdown', null, null, resume);
      return;
    }
    // Other enemies have no approved skeletal knockdown clip. Use their own
    // idle artwork, pivoted at ground contact, with no container translation.
    const token = view.motionToken;
    resetBodyTransform(targetScene, view);
    setStandeeTexture(targetScene, view, 'idle');
    view.state = 'knockdown';
    const angle = view.side === 'enemy' ? 80 : -80;
    targetScene.tweens.add({ targets: view.body, angle, duration: duration * .32, ease: 'Quad.in' });
    schedulePresentationCall(targetScene, duration * .62, () => {
      if (!view.defeated && view.motionToken === token) {
        targetScene.tweens.add({ targets: view.body, angle: 0, duration: duration * .38, ease: 'Quad.out' });
      }
    });
    schedulePresentationCall(targetScene, duration, () => {
      if (!view.defeated && view.motionToken === token) {
        view.actionLockUntil = 0;
        finishUnitAction(targetScene, view, token);
      }
      resume();
    });
  }

  function animateAttack(targetScene, view) {
    if (!view || view.defeated || view.actionLockUntil > targetScene.time.now) return;
    if (view.stage1Rig) { playStage1Action(targetScene, view, 'attack'); return; }
    view.motionToken += 1;
    const token = view.motionToken;
    const direction = view.side === 'player' ? 1 : -1;
    const speed = Math.max(0.5, targetScene.playbackSpeed || 1);
    view.actionLockUntil = targetScene.time.now + 250 / speed;
    view.spatialState = transitionBattleSpatialState(view.spatialState, BATTLE_SPATIAL_EVENT.ATTACK);
    resetBodyTransform(targetScene, view);
    if (['yssa', 'lumen', 'pyreth', 'sera'].includes(view.family)) {
      animateRangedTraineePose(targetScene, view, token, 'attack');
      return;
    }
    if (hasFrontlineFrames(targetScene, view)) {
      animateFrontlineFrames(targetScene, view, token, 'attack');
      return;
    }
    if (view.family === 'cinder' && !targetScene.reducedMotion) {
      animateCinderAttack(targetScene, view, token, direction);
      return;
    }
    if (!view.isMelee) {
      setStandeeTexture(targetScene, view, 'attack');
      if (targetScene.reducedMotion) {
        schedulePresentationCall(targetScene, 90, () => finishUnitAction(targetScene, view, token));
        return;
      }
      const travel = view.role === 'mystic' ? 3 : 6;
      targetScene.tweens.add({
        targets: view.body,
        x: view.bodyBaseX + direction * travel,
        y: view.bodyBaseY - (view.family === 'lanternMoth' ? 2 : 0),
        scaleX: view.bodyScaleX * 1.02,
        scaleY: view.bodyScaleY * 0.99,
        duration: 110 / speed,
        yoyo: true,
        ease: 'Quad.out',
        onComplete: () => finishUnitAction(targetScene, view, token),
      });
      return;
    }
    setStandeeTexture(targetScene, view, 'move');
    if (targetScene.reducedMotion) {
      setStandeeTexture(targetScene, view, 'attack');
      schedulePresentationCall(targetScene, 90, () => finishUnitAction(targetScene, view, token));
      return;
    }
    targetScene.tweens.add({
      targets: view.body,
      scaleX: view.bodyScaleX * 0.98,
      scaleY: view.bodyScaleY * 1.02,
      duration: 75 / speed,
      ease: 'Quad.in',
      onComplete: () => {
        if (view.motionToken !== token) return;
        setStandeeTexture(targetScene, view, 'attack');
        targetScene.tweens.add({
          targets: view.body,
          scaleX: view.bodyScaleX * 1.04,
          scaleY: view.bodyScaleY * 0.98,
          duration: 95 / speed,
          yoyo: true,
          ease: 'Cubic.out',
          onComplete: () => finishUnitAction(targetScene, view, token),
        });
      },
    });
  }

  function animateSkill(targetScene, view) {
    if (!view || view.defeated) return;
    if (view.stage1Rig) {
      if (view.stage1Rig.entry.states.skill) playStage1Action(targetScene, view, 'skill');
      return;
    }
    view.motionToken += 1;
    const token = view.motionToken;
    const speed = Math.max(0.5, targetScene.playbackSpeed || 1);
    view.actionLockUntil = targetScene.time.now + 320 / speed;
    resetBodyTransform(targetScene, view);
    if (['yssa', 'lumen', 'pyreth', 'sera'].includes(view.family)) {
      animateRangedTraineePose(targetScene, view, token, 'skill');
      return;
    }
    if (view.family === 'cinder' && !targetScene.reducedMotion) {
      animateCinderAbility(targetScene, view, token, 'skill');
      return;
    }
    setStandeeTexture(targetScene, view, 'skill');
    targetScene.tweens.add({
      targets: view.body,
      y: view.bodyBaseY - 2,
      scaleX: view.bodyScaleX * 1.04,
      scaleY: view.bodyScaleY * 1.025,
      duration: targetScene.reducedMotion ? 82 : 165 / speed,
      yoyo: true,
      ease: 'Sine.inOut',
      onComplete: () => finishUnitAction(targetScene, view, token),
    });
  }

  function animateUltimate(targetScene, view) {
    if (!view || view.defeated) return;
    if (view.stage1Rig) { playStage1Action(targetScene, view, 'ultimate'); return; }
    view.motionToken += 1;
    const token = view.motionToken;
    const speed = Math.max(0.5, targetScene.playbackSpeed || 1);
    view.actionLockUntil = targetScene.time.now + 620 / speed;
    resetBodyTransform(targetScene, view);
    if (['yssa', 'lumen', 'pyreth', 'sera'].includes(view.family)) {
      animateRangedTraineePose(targetScene, view, token, 'ultimate');
      return;
    }
    if (hasFrontlineFrames(targetScene, view)) {
      animateFrontlineFrames(targetScene, view, token, 'ultimate');
      return;
    }
    if (view.family === 'cinder' && !targetScene.reducedMotion) {
      animateCinderAbility(targetScene, view, token, 'ultimate');
      return;
    }
    setStandeeTexture(targetScene, view, 'ultimate');
    targetScene.tweens.add({
      targets: view.body,
      y: view.bodyBaseY - 4,
      scaleX: view.bodyScaleX * 1.06,
      scaleY: view.bodyScaleY * 1.045,
      duration: targetScene.reducedMotion ? 96 : 260 / speed,
      yoyo: true,
      ease: 'Cubic.out',
      onComplete: () => finishUnitAction(targetScene, view, token),
    });
  }

  function animateDefeat(targetScene, view) {
    if (!view || view.defeated) return;
    view.motionToken += 1;
    view.defeated = true;
    view.pendingDefeat = false;
    const run = stopApproachRun(view);
    if (view.stage1Rig) {
      view.stage1Rig.player.cancelPendingCallbacks();
      view.stage1PendingImpact?.();
      view.stage1PendingFinish?.();
    }
    resetBodyTransform(targetScene, view);
    setStandeeTexture(targetScene, view, 'defeat');
    if (view.stage1Rig?.entry.emberViolet) {
      view.stage1Rig.play('defeat', {
        restart: false,
        onMarker: marker => targetScene.rosterPreviewEffects.cue(view, marker),
      });
    } else if (view.stage1Rig?.entry.previewRig && view.family !== 'venomWeaver') {
      const rig = view.stage1Rig;
      rig.applyPose(rig.player.setFrame(rig.entry.states.knockdown.markers[0]?.frame ?? 14));
      rig.player.setFrame(rig.player.getDurationFrames());
    }
    if (view.stage1Rig) playRigSound(view, 'defeat');
    view.aura.setAlpha(0.025);
    view.bossPresence.setAlpha(view.isBoss ? 0.06 : 0);
    view.hpBack.setAlpha(0.28);
    view.hpFill.setAlpha(0.2);
    view.barrierBack.setAlpha(0.1);
    view.barrierFill.setAlpha(0.08);
    view.energyBack.setAlpha(0.2);
    view.energyFill.setAlpha(0.16);
    view.statusBack.setVisible(false);
    view.statusText.setVisible(false);
    view.name.setAlpha(0.42);
    view.hudBack.setAlpha(0.3);
    view.container.setAlpha(0.76);
    if (view.stage1Rig) {
      run?.waiters.forEach(ready => ready());
      return;
    }
    targetScene.tweens.add({
      targets: view.body,
      y: view.bodyBaseY + (view.textureMap ? 3 : 10),
      angle: view.textureMap ? 0 : view.side === 'enemy' ? 12 : -12,
      alpha: 0.62,
      duration: targetScene.reducedMotion ? 100 : 300,
      ease: 'Cubic.out',
    });
    run?.waiters.forEach((ready) => ready());
  }

  // Asset frames carry the motion; one short-lived sprite per cue.
  function playEffectSheet(targetScene, target, name, options = {}) {
    if (!target || !targetScene.textures.exists(effectTexture(name))) return false;
    const effect = registerTransient(targetScene, targetScene.add.sprite(
      target.container.x, target.container.y + (options.yOffset ?? -22), effectTexture(name), 0
    ).setDepth(options.depth ?? 2080).setDisplaySize(
      (options.size ?? 108) * combatPresentation().effectScale,
      (options.size ?? 108) * combatPresentation().effectScale
    ));
    if (options.flipX) effect.setFlipX(true);
    const timer = targetScene.time.addEvent({
      delay: targetScene.reducedMotion ? 55
        : Math.max(38, (options.frameMs ?? 78) / Math.min(2, targetScene.playbackSpeed || 1)),
      repeat: 7,
      callback: () => {
        if (!effect.active) { timer.remove(); return; }
        const next = Number(effect.frame.name) + 1;
        if (next >= 8) effect.destroy();
        else effect.setFrame(next);
      },
    });
    return true;
  }

  function playStage2Impact(scene, view, anchor, kind) {
    const scale = view.stage1Rig?.scaleFactor ?? view.depthScale ?? 1;
    const {image, effect, paint} = createStage2Impact(scene, view.container.x + anchor.x, view.container.y + anchor.y, kind, scale);
    registerTransient(scene, image);
    paint();
    scene.tweens.add({
      targets: effect, elapsed: effect.dur, duration: effect.dur / cinderMotionSpeed(scene), ease: 'Linear',
      onUpdate: () => { if (image.active) paint(); },
      onComplete: () => { if (image.active) image.destroy(); },
    });
  }

  function playYassaArrows(scene, actor, target, kind, onArrive) {
    const rig = actor.stage1Rig;
    const scale = rig.scaleFactor;
    const direction = actor.approvedFacing;
    const arrow = rig.anchor('arrowTip');
    const x = actor.container.x + arrow.x;
    const y = actor.container.y + arrow.y;
    const isVolley = kind === 'ultimate';
    const arcs = isVolley ? [-44, -26, -9, 9, 26, 44] : [0];
    const endOffsets = isVolley ? [-14, -8, -2, 3, 9, 14] : [kind === 'skill' ? -2 : 0];
    const targetPoint = () => target.stage1Rig?.anchor('hurt') ?? {x: 0, y: -25};
    const initial = targetPoint();
    const distance = Math.hypot(target.container.x + initial.x - direction * 10 * scale - x, target.container.y + initial.y - y) / scale;
    const baseDuration = isVolley ? clamp(distance / 1.82, 140, 210)
      : clamp(distance / (kind === 'skill' ? 1.95 : 1.65), 120, 200);
    const speed = cinderMotionSpeed(scene);
    arcs.forEach((arc, index) => {
      const mainArrow = index === (isVolley ? 2 : 0);
      const heavy = kind === 'skill' || (isVolley && (index === 2 || index === 3));
      const bolt = registerTransient(scene, createCryoProjectile(scene, heavy)
        .setPosition(x, y).setScale(scale / 2).setDepth(2098).setName('stage2-cryo-arrow'));
      const flight = {progress: 0};
      const duration = (baseDuration + (isVolley ? index % 3 * 14 : 0)) / speed;
      function endpoint() {
        const hurt = targetPoint();
        return {x: hurt.x - direction * 10 * scale, y: hurt.y + endOffsets[index] * scale};
      }
      function position() {
        const end = endpoint();
        const endX = target.container.x + end.x;
        const endY = target.container.y + end.y;
        const controlX = x + (endX - x) * (isVolley ? 0.45 : 0.5);
        const controlY = (y + endY) / 2 + arc * scale;
        const t = flight.progress;
        const inv = 1 - t;
        bolt.setPosition(inv * inv * x + 2 * inv * t * controlX + t * t * endX,
          inv * inv * y + 2 * inv * t * controlY + t * t * endY)
          .setRotation(Math.atan2(inv * (controlY - y) + t * (endY - controlY),
            inv * (controlX - x) + t * (endX - controlX)));
      }
      position();
      scene.tweens.add({targets: flight, progress: 1, duration, ease: 'Linear',
        onUpdate: () => { if (bolt.active) position(); }});
      schedulePresentationCall(scene, duration, () => {
        if (bolt.active) bolt.destroy();
        playStage2Impact(scene, target, endpoint(), mainArrow && heavy ? 'shatter' : 'frost');
        if (mainArrow) onArrive();
      });
    });
  }

  function playCombatProjectile(targetScene, actor, target, kind, onArrive) {
    if (!actor || !target || actor.isMelee || targetScene.reducedMotion) return false;
    const yssa = actor.family === 'yssa';
    const ultimate = kind === 'ultimate';
    const direction = actor.side === 'enemy' ? -1 : 1;
    const fromX = actor.container.x + direction * (yssa ? 42 : 29);
    const fromY = actor.container.y - (yssa ? 21 : 30);
    const toX = target.container.x - direction * 12;
    const toY = target.container.y - 25;
    const dx = toX - fromX;
    const dy = toY - fromY;
    const distance = Math.hypot(dx, dy);
    const texture = projectileTexture(yssa ? 'frost-arrow' : 'spell-bolt');
    if (!targetScene.textures.exists(texture)) return false;
    const width = yssa ? (ultimate ? 70 : 56) : (ultimate ? 56 : 45);
    const bolt = registerTransient(targetScene, targetScene.add.image(fromX, fromY, texture)
      .setOrigin(0.78, 0.5)
      .setDepth(2098)
      .setAngle(Math.atan2(dy, dx) * 180 / Math.PI));
    bolt.setScale(width / bolt.width);
    if (!yssa) bolt.setTint(actor.accent);
    const duration = clamp(distance * (ultimate ? 1.15 : 0.95), 115, 285) / cinderMotionSpeed(targetScene);
    const flight = { progress: 0 };
    targetScene.tweens.add({
      targets: flight, progress: 1, duration, ease: 'Linear',
      onUpdate: () => {
        if (!bolt.active) return;
        const dx = target.container.x - direction * 12 - fromX;
        const dy = target.container.y - 25 - fromY;
        bolt.setPosition(fromX + dx * flight.progress, fromY + dy * flight.progress)
          .setRotation(Math.atan2(dy, dx));
      },
    });
    schedulePresentationCall(targetScene, duration, () => {
      bolt.destroy();
      onArrive();
    });
    return true;
  }

  function playLumenHealLink(targetScene, actor, target, kind, onArrive) {
    if (actor?.family !== 'lumen' || !target || targetScene.reducedMotion) return false;
    const fromX = actor.container.x + 30;
    const fromY = actor.container.y - 30;
    const toX = target.container.x;
    const toY = target.container.y - 23;
    if (Math.hypot(toX - fromX, toY - fromY) < 20) return false;
    const texture = projectileTexture('healing-blossom');
    if (!targetScene.textures.exists(texture)) return false;
    const blossom = registerTransient(targetScene, targetScene.add.image(fromX, fromY, texture)
      .setDepth(2098));
    blossom.setScale((kind === 'ultimate' ? 40 : 30) / blossom.width);
    const speed = Math.min(2.25, Math.max(0.5, targetScene.playbackSpeed || 1));
    const duration = Math.max(115, (kind === 'ultimate' ? 225 : 190) / speed);
    targetScene.tweens.add({
      targets: blossom,
      x: toX,
      y: toY,
      duration,
      ease: 'Sine.inOut',
      onComplete: () => blossom.destroy(),
    });
    schedulePresentationCall(targetScene, duration, onArrive);
    return true;
  }

  function playHealVfx(targetScene, target) {
    playEffectSheet(targetScene, target, 'heal', { size: 94, yOffset: -24, frameMs: 62 });
  }

  function playWardVfx(targetScene, target) {
    playEffectSheet(targetScene, target, 'buff', { size: 82, frameMs: 58 });
  }

  function updateWebbedRun(targetScene, view) {
    const run = view.approachRun;
    if (!run?.tween) return;
    const remaining = view.webUntil - targetScene.time.now;
    if (remaining <= 0) return;
    if (run.webOriginalScale == null) run.webOriginalScale = run.tween.timeScale;
    run.tween.timeScale = run.webOriginalScale * .6;
    schedulePresentationCall(targetScene, remaining, () => {
      if (view.approachRun === run && view.webUntil <= targetScene.time.now) {
        run.tween.timeScale = run.webOriginalScale;
      }
    });
  }

  function playWeaverStatus(targetScene, target, silk) {
    playFloat(targetScene, target, silk ? 'WEBBED' : 'VENOM', silk ? '#eaf4f5' : '#c9f27a', 'status');
    if (targetScene.reducedMotion) return;
    const fx = targetScene.add.graphics().setDepth(2071);
    registerTransient(targetScene, fx);
    if (silk) {
      const points = Array.from({length:8}, (_, i) => {
        const r = i * Math.PI / 4;
        return {x:Math.cos(r)*24, y:Math.sin(r)*13};
      });
      fx.lineStyle(1.2, 0xeaf4f5, .88);
      for (const p of points) fx.lineBetween(0, 0, p.x, p.y);
      for (const radius of [.4, .7, 1]) {
        fx.strokePoints(points.map(p => ({x:p.x*radius,y:p.y*radius})), true);
      }
    } else {
      for (let i=0; i<9; i++) {
        const angle = i*2.39996;
        fx.fillStyle(i%2 ? 0xb5ef59 : 0x75b326, .78);
        fx.fillCircle(Math.cos(angle)*(8+i*1.6), Math.sin(angle)*18, 2+i%3);
      }
    }
    targetScene.tweens.add({
      targets:fx, alpha:0, duration:(silk ? 900 : 520)/cinderMotionSpeed(targetScene),
      onUpdate: () => fx.setPosition(target.container.x, target.container.y + (silk ? 30 : 3)),
      onComplete: () => fx.destroy(),
    });
    fx.setPosition(target.container.x, target.container.y + (silk ? 30 : 3));
  }

  function playStatusVfx(targetScene, target, status) {
    const stunned = String(status).toLowerCase().includes('stun');
    playEffectSheet(targetScene, target, stunned ? 'stun' : 'debuff', {
      size: stunned ? 78 : 80, yOffset: stunned ? -55 : -16, depth: 2070, frameMs: 55,
    });
  }

  function playLabStunCue(targetScene, view, mode, token, duration) {
    if (!view || view.defeated || mode === 'pose') return;
    if (!targetScene.textures.exists(LAB_STUN_STARS.texture)) return;
    const mark = registerTransient(targetScene, targetScene.add.image(0, 0, LAB_STUN_STARS.texture, 0)
      .setDisplaySize(66, 33).setDepth(2180));
    const word = mode === 'text' ? registerTransient(targetScene, targetScene.add.text(0, 0, 'STUNNED', {
      fontFamily: 'system-ui, sans-serif', fontSize: '16px', fontStyle: 'bold',
      color: '#fff0bc', stroke: '#16101b', strokeThickness: 5, resolution: 2,
    }).setOrigin(.5, 1).setDepth(2181)) : null;
    const clock = { progress: 0 };
    let tween;
    const clear = () => {
      if (view.clearLabStunCue !== clear) return;
      view.clearLabStunCue = null;
      tween?.stop();
      if (mark.active) mark.destroy();
      if (word?.active) word.destroy();
    };
    view.clearLabStunCue = clear;
    const update = () => {
      if (!mark.active || view.motionToken !== token || view.defeated) { clear(); return; }
      const x = clamp(view.container.x, 60, BATTLEFIELD_WIDTH - 60);
      const y = Math.max(word ? 34 : 12, view.container.y + view.hudTop - 12);
      mark.setPosition(x, y);
      const frame = targetScene.reducedMotion ? 10 : Math.min(LAB_STUN_STARS.frames - 1,
        Math.floor(clock.progress * LAB_STUN_STARS.frames));
      if (mark.frame.name !== frame) mark.setFrame(frame);
      if (word?.active) {
        word.setPosition(x, y - 10);
        word.setAlpha(clamp((.44 - clock.progress) / .16, 0, 1));
        if (clock.progress >= .44) word.destroy();
      }
    };
    update();
    tween = targetScene.tweens.add({
      targets: clock, progress: 1, duration: duration * .84, ease: 'Linear',
      onUpdate: update, onComplete: clear,
    });
  }

  function showBattleHealth(targetScene, view, hp, animate, eventId) {
    if (eventId != null) {
      if (eventId < (view.lastHealthEventId ?? 0)) return;
      view.lastHealthEventId = eventId;
    }
    const health = clamp(hp / view.maxHp, 0, 1);
    setBarRatio(targetScene, view.hpFill, health, animate);
    view.hpFill.setFillStyle(health <= 0.25 ? 0xff9a66 : view.side === 'enemy' ? 0xe05c86 : 0x68d99e, 1);
    view.lowHealthMark.setVisible(health > 0 && health <= 0.25);
    const bossHud = targetScene.bossHud;
    if (!bossHud || targetScene.unitViews.get(bossHud.unitId) !== view) return;
    setBarRatio(targetScene, bossHud.hpFill, health, animate);
    bossHud.hpFill.setFillStyle(health <= 0.25 ? 0xff9a66 : 0xe05c86, 1);
    bossHud.hpValue.setText(`${Math.round(health * 100)}%`);
    bossHud.container.setAlpha(health > 0 ? 1 : 0.56);
  }

  function playBattleEvent(targetScene, event, context, nextEvent) {
    const actor = targetScene.unitViews?.get(event.actorId);
    const target = targetScene.unitViews?.get(event.targetId);
    const actionKind = context.actionKind || event.actionKind || (event.type === 'ultimate' || event.type === 'skill' ? event.type : 'basic');
    const suppressActorMotion = Boolean(context.suppressActorMotion);
    const basicAttack = actionKind === 'basic' && event.type === 'damage';
    const splash = event.primaryTargetId && event.primaryTargetId !== event.targetId;
    if (basicAttack && actor && target && !target.defeated) actor.engagementTarget = target;
    if (event.type === 'ultimate') {
      animateUltimate(targetScene, actor);
      if (actor) {
        const castRemaining = Math.max(170, actor.actionLockUntil - targetScene.time.now);
        schedulePresentationCall(targetScene, castRemaining, () => {
          targetScene.visualUltimateHolds.delete(event.actorId);
          targetScene.onUltimatePresented?.(event.actorId);
          const current = targetScene.unitViews?.get(event.actorId);
          if (!current) return;
          const energy = current.actualEnergy || 0;
          setBarRatio(targetScene, current.energyFill, energy, true);
          current.energyFill.setFillStyle(energy >= 1 ? 0xf0b24b : 0x76c5ff, 1);
          current.energyBack.setStrokeStyle(1, energy >= 1 ? 0xf0b24b : 0xb4d9ff, energy >= 1 ? 1 : 0.75);
          current.ultimateReadyMark.setVisible(energy >= 1 && !current.defeated);
        });
      }
      return;
    }
    if (event.type === 'skill') {
      animateSkill(targetScene, actor);
      return;
    }
    if (event.type === 'heal') {
      if (!suppressActorMotion) animateSkill(targetScene, actor);
      const resolveHeal = () => {
        if (target && Number.isFinite(event.targetHp)) showBattleHealth(targetScene, target, event.targetHp, true, event.eventId);
        playFloat(targetScene, target, `+${event.amount}`, '#a7f2c0', 'heal', {
          amount: event.amount,
          actionKind,
          eventId: event.eventId,
        });
        playHealVfx(targetScene, target);
      };
      if (!playLumenHealLink(targetScene, actor, target, actionKind, resolveHeal)) resolveHeal();
      return;
    }
    if (event.type === 'barrier') {
      if (!suppressActorMotion) animateSkill(targetScene, actor);
      if ((event.targetBarrier || 0) <= event.amount || (target?.family === 'cinder' && target.approvedFx && actor?.stage1Rig)) {
        const showWard = () => {
          if (target?.defeated) return;
          if(target.family === 'cinder' && target.approvedFx && actor?.stage1Rig){
            if (event.abilityName === 'Heated Guard' && actionKind === 'skill' && actor === target) target.approvedFx.glowUntil=targetScene.time.now+1800/Math.max(.5,targetScene.playbackSpeed||1);
            playFloat(targetScene,target,`+${event.amount} GUARD`,'#fde047','barrier',{approvedFloat:true,eventId:event.eventId});
          }else{if (!(target?.family === 'cinder' && actor === target && event.abilityName === 'Blazing Charge')) playWardVfx(targetScene,target);playFloat(targetScene,target,'BUFF','#f6d690','status',{eventId:event.eventId});}
        };
        const release = !context.stage1Marker && actionKind === 'ultimate' && actor?.state === 'ultimate'
          ? actor.frontlineRelease - targetScene.time.now : 0;
        if (release > 0) schedulePresentationCall(targetScene, release, showWard);
        else showWard();
      }
      return;
    }
    if (event.type === 'status') {
      if (event.abilityName !== 'Stun') return;
      const trial = labStun && ['pose', 'icon', 'text'].includes(event.labStunCue) ? event.labStunCue : null;
      if (labStun) target?.clearLabStunCue?.();
      if (!trial) playFloat(targetScene, target, 'STUN', '#f6d690', 'status', {
        actionKind: 'status',
        eventId: event.eventId,
      });
      if (labStun && !targetScene.reducedMotion && target?.stage1Rig && !target.defeated &&
          !target.approachRun && ['cinder', 'forestScout'].includes(target.family)) {
        const duration = 2000 / Math.max(.5, targetScene.playbackSpeed || 1);
        const token = ++target.motionToken;
        target.state = 'stun';
        target.actionLockUntil = targetScene.time.now + duration;
        target.stage1PendingImpact?.();
        target.stage1PendingFinish?.();
        target.stage1Rig.playLabStun(2000, () => {
          if (target.motionToken !== token) return;
          target.actionLockUntil = 0;
          finishUnitAction(targetScene, target, token, true);
        });
        if (trial) playLabStunCue(targetScene, target, trial, token, duration);
        else playStatusVfx(targetScene, target, 'Stun');
        return;
      }
      if (trial) {
        if (target) playLabStunCue(targetScene, target, trial, target.motionToken, 2000 / cinderMotionSpeed(targetScene));
        return;
      }
      if ((target?.stage1Rig?.stage2Vfx || target?.stage1Rig?.entry.previewRig) && !target.defeated && !target.approachRun
        && (target.state === 'idle' || target.state === 'hit')) {
        const token = ++target.motionToken;
        target.state = 'stun';
        const duration = 2000 / Math.max(.5, targetScene.playbackSpeed || 1);
        target.actionLockUntil = targetScene.time.now + duration;
        const rig = target.stage1Rig;
        if (rig.entry.states.stun_in) {
          rig.play('stun_in', {
            onMarker: marker => targetScene.rosterPreviewEffects.cue(target, marker),
            onComplete: () => { if (target.motionToken === token) rig.play('stun'); },
          });
        } else {
          rig.play('stun');
          if (rig.entry.previewRig) targetScene.rosterPreviewEffects.flash(target);
        }
        schedulePresentationCall(targetScene, duration, () => {
          if (target.defeated || target.motionToken !== token) return;
          target.actionLockUntil = 0;
          finishUnitAction(targetScene, target, token);
        });
      } else {
        playStatusVfx(targetScene, target, 'Stun');
      }
      return;
    }
    if (event.type !== 'damage') return;
    const isStatusDamage = isPeriodicDamage(event);
    const resolvedActionKind = isStatusDamage ? 'status' : actionKind;
    const damageLabel = actor?.stage1Rig ? `-${event.amount}${event.absorbed>0 ? ` (${event.absorbed} ABS)` : ''}` : event.amount > 0 ? `-${event.amount}` : `WARD ${event.absorbed || 0}`;
    const resolveImpact = () => {
      context.onImpact?.();
      if (target?.defeated) return;
      playFloat(
        targetScene,
        target,
        damageLabel,
        actor?.stage1Rig ? (actor.family==='cinder'?'#fbbf24':'#38bdf8') : event.amount > 0 ? '#fff0d2' : '#a8edf2',
        event.amount > 0 ? 'damage' : 'barrier',
        {
          amount: event.amount || event.absorbed || 0,
          approvedFloat:Boolean(actor?.stage1Rig),
          actionKind: resolvedActionKind,
          eventId: event.eventId,
        }
      );
      if (!target) return;
      if (['Silk Snare', 'Venom Burst', 'Venom'].includes(event.abilityName) && event.targetHp > 0) {
        const silk = event.abilityName === 'Silk Snare';
        if (silk) {
          target.webUntil = targetScene.time.now + 1100 / cinderMotionSpeed(targetScene);
          updateWebbedRun(targetScene, target);
        }
        playWeaverStatus(targetScene, target, silk);
      }
      if (Number.isFinite(event.targetHp)) {
        showBattleHealth(targetScene, target, event.targetHp, !context.basicAttackLesson, event.eventId);
      }
      if (target.stage1Rig && event.targetHp !== 0 && (event.amount > 0 || event.absorbed > 0)) {
        playRigSound(target, event.amount === 0 && target.family === 'cinder' ? 'block' : 'hit');
      }
      if (event.targetHp === 0 && !target.defeated) {
        animateDefeat(targetScene, target);
        retargetAfterDefeat(targetScene, target, event.retargets);
      } else if (context.shieldRam || (actor?.family === 'cinder' && event.abilityName === 'Blazing Charge'
        && resolvedActionKind === 'ultimate' && target.side !== actor.side)) {
        if (context.shieldRam) target.stage1Rig?.stage2Vfx?.flash(0.78, '#b8f4ff');
        animateKnockdown(targetScene, target);
      } else if (context.skipHitReaction) {
        return;
      } else if (target.stage1Rig?.reactToHit && !['knockdown', 'stun'].includes(target.state)) {
        if (event.amount > 0 || event.absorbed > 0) target.stage1Rig.reactToHit();
      } else if (target.stage1Rig && target.state === 'idle' && !target.approachRun && !target.defeated) {
        playStage1Action(targetScene,target,'hit');
      }
    };
    const speed = Math.max(0.5, targetScene.playbackSpeed || 1);
    if (basicAttack && !isStatusDamage) {
      const strike = () => {
        const startedAt = targetScene.time.now;
        let strikeFinished = false;
        const finishStrike = () => {
          if (strikeFinished) return;
          strikeFinished = true;
          resolveImpact();
          nextEvent(targetScene.time.now - startedAt);
        };
        if (target?.defeated) {
          finishStrike();
          return;
        }
        if (actor?.stage1Rig && target && !actor.defeated) {
          playStage1Action(targetScene, actor, actor.stage1Rig.entry.abilities[event.abilityName] || 'attack', finishStrike, (marker) => {
            if (actor.family === 'yssa' && marker.type === 'release') {
              playYassaArrows(targetScene, actor, target, 'basic', () => {
                target.stage1Rig?.stage2Vfx?.flash(0.52, '#9ee8ff');
                finishStrike();
              });
              return;
            }
            if (actor.stage1Rig.entry.previewRig) {
              targetScene.rosterPreviewEffects.contact(actor, target, 'attack', marker, finishStrike);
              return;
            }
            if (actor.family === 'briarGuard' && marker.type === 'impact') {
              playStage2Impact(targetScene, actor, actor.stage1Rig.anchor('attack'), 'strike');
              target.stage1Rig?.stage2Vfx?.flash(0.55, '#ffd8a8');
              return;
            }
            playStage1Contact(targetScene, actor, target, event.targetHp === 0, marker.anchor || 'attack');
          });
          return;
        }
        animateAttack(targetScene, actor);
        if (targetScene.reducedMotion || !actor || actor.defeated || !target) {
          finishStrike();
          return;
        }
        if (!actor.isMelee) {
          const releaseDelay = RANGED_ATTACK_REACH.has(actor.family) && actor.family !== 'lanternMoth'
            ? 95 / cinderMotionSpeed(targetScene)
            : 80 / speed;
          schedulePresentationCall(targetScene, releaseDelay, () => {
            const release = () => approachAttackTarget(targetScene, actor, target, () => {
              if (actor.defeated || target.defeated
                || !playCombatProjectile(targetScene, actor, target, 'basic', finishStrike)) finishStrike();
            });
            if (actor.approachRun) actor.approachRun.waiters.push(release);
            else release();
          });
          return;
        }
        const contact = hasFrontlineFrames(targetScene, actor)
          ? frontlineImpact(actor, 'attack') / cinderMotionSpeed(targetScene)
          : actor.family === 'cinder' ? cinderPunchTiming(targetScene).contact : (75 + 95) / speed;
        schedulePresentationCall(targetScene, contact, finishStrike);
      };
      if (actor?.isMelee) approachAttackTarget(targetScene, actor, target, strike);
      else strike();
      return true;
    }
    if (context.stage1Marker) { resolveImpact(); return; }
    if (!suppressActorMotion && !isStatusDamage) animateAttack(targetScene, actor);
    if (!splash && !isStatusDamage && playCombatProjectile(targetScene, actor, target, resolvedActionKind, resolveImpact)) return;
    const charge = CINDER_MOTION_PROFILE.ultimate;
    const chargeDelay = resolvedActionKind === 'ultimate' && !targetScene.reducedMotion
      ? (actor?.frontlineRelease != null && actor.state === 'ultimate'
        ? Math.max(0, actor.frontlineRelease - targetScene.time.now)
        : actor?.family === 'cinder' ? (charge.windupMs + charge.driveMs) / cinderMotionSpeed(targetScene) : 0) : 0;
    if (chargeDelay > 0) schedulePresentationCall(targetScene, chargeDelay, resolveImpact);
    else resolveImpact();
  }

  function setBarRatio(targetScene, bar, ratio, animate) {
    if (animate && bar.targetRatio === ratio) return;
    targetScene.tweens.killTweensOf(bar);
    bar.targetRatio = ratio;
    if (!animate || targetScene.reducedMotion) {
      bar.scaleX = ratio;
      return;
    }
    if (Math.abs(bar.scaleX - ratio) < 0.001) {
      bar.scaleX = ratio;
      return;
    }
    targetScene.tweens.add({
      targets: bar,
      scaleX: ratio,
      duration: 115 / Math.max(0.5, targetScene.playbackSpeed || 1),
      ease: 'Quad.out',
    });
  }

  function playSkeletalCastEffect(scene, view, kind, anchorName) {
    if (!view || view.defeated || scene.reducedMotion) return;
    const anchor = view.stage1Rig?.anchor(anchorName) ?? {x: 0, y: -25};
    const guard = kind === 'guard';
    const surge = kind === 'surge';
    const barrage = kind === 'barrage';
    const color = guard || surge ? 0xb0e880 : 0xb4edff;
    const radius = surge ? 40 : guard ? 26 : barrage ? 27 : 19;
    const effect = registerTransient(scene, scene.add.graphics()
      .setPosition(view.container.x + anchor.x, view.container.y + anchor.y).setDepth(2080).setName(kind));
    effect.lineStyle(guard ? 3 : 2, color, 0.95);
    effect.strokeEllipse(0, 0, radius * 2, surge ? radius * 0.7 : radius * 1.55);
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      const x = Math.cos(angle), y = Math.sin(angle) * (surge ? 0.42 : 1);
      if (guard || surge) {
        effect.lineBetween(x * radius * 0.68, y * radius * 0.68, x * radius * 1.24, y * radius * 1.24);
        continue;
      }
      effect.fillStyle(i % 2 ? color : 0x72c9fe, 0.9);
      effect.fillTriangle(x * radius * 0.42 - y * 3, y * radius * 0.42 + x * 3,
        x * radius * 1.38, y * radius * 1.38,
        x * radius * 0.42 + y * 3, y * radius * 0.42 - x * 3);
    }
    effect.setScale(guard ? 0.75 : 0.5);
    scene.tweens.add({
      targets: effect, scale: surge ? 2.4 : 1.35, alpha: 0,
      duration: (guard ? 520 : 330) / cinderMotionSpeed(scene),
      ease: 'Cubic.out', onComplete: () => effect.destroy(),
    });
  }

  // The normal app auto-casts at full charge. Route the actual ability event and
  // its authoritative effects through the same manifest markers as the preview.
  // A cast's effects are emitted together by GameSession, not invented here.
  function presentStage1Cast(targetScene, actor, entry, lane, done) {
    const { event } = entry;
    const rig = actor?.stage1Rig;
    const state = rig?.entry.abilities[event.abilityName];
    if (!rig || !state || !['ultimate','skill'].includes(event.type)) return false;
    const effects = [];
    while (lane.events.length) {
      const next = lane.events[0];
      const e = next.event;
      if (e.turn !== event.turn || e.actorId !== event.actorId ||
          e.abilityName !== event.abilityName || next.context.actionKind !== (entry.context?.actionKind || event.actionKind || event.type) ||
          !['damage','barrier','heal'].includes(e.type)) break;
      effects.push(lane.events.shift());
    }
    const start = targetScene.time.now;
    const primary = effects.find(x=>x.event.type==='damage');
    if (primary) actor.engagementTarget=targetScene.unitViews.get(primary.event.primaryTargetId || primary.event.targetId) || actor.engagementTarget;
    let effectIndex = 0;
    let flights = 0;
    let castFinished = false;
    function emitEffect(marker, presentation = {}) {
      const cue = effects[effectIndex++];
      if (!cue) return;
      const target = targetScene.unitViews.get(cue.event.targetId);
      if (marker && cue.event.type === 'damage' && target && !target.defeated && rig.entry.previewRig) {
        const area = state === 'ultimate' && ['pyreth', 'denmother-varkai', 'tavian'].includes(actor.family);
        flights++;
        const arrive = () => {
          playBattleEvent(targetScene, cue.event, {...cue.context, suppressActorMotion:true, stage1Marker:true}, () => {});
          if (area) while (effectIndex < effects.length) {
            const affected = targetScene.unitViews.get(effects[effectIndex].event.targetId);
            if (affected) targetScene.rosterPreviewEffects.areaReaction(affected, actor.family);
            emitEffect(null);
          }
          if (--flights === 0 && castFinished) complete();
        };
        targetScene.rosterPreviewEffects.contact(actor, target, state, marker, arrive, effectIndex - 1);
        return;
      }
      if (marker && cue.event.type === 'damage' && target && !target.defeated && actor.family !== 'briarGuard') {
        playStage1Contact(targetScene, actor, target, state === 'ultimate' || cue.event.targetHp === 0, marker.anchor || 'attack');
      }
      playBattleEvent(targetScene, cue.event, {
        ...cue.context, ...presentation, suppressActorMotion: true, stage1Marker: true,
      }, () => {});
    }
    function complete() {
      castFinished = true;
      if (flights > 0) return;
      // An interrupted cast still presents the engine's remaining effects.
      while (effectIndex < effects.length) emitEffect(null);
      if (event.type === 'ultimate') {
        targetScene.visualUltimateHolds.delete(event.actorId);
        targetScene.onUltimatePresented?.(event.actorId);
        const current = targetScene.unitViews.get(event.actorId);
        if (current) {
          const energy = current.actualEnergy || 0;
          setBarRatio(targetScene, current.energyFill, energy, true);
          current.energyFill.setFillStyle(energy >= 1 ? 0xf0b24b : 0x76c5ff, 1);
          current.energyBack.setStrokeStyle(1, energy >= 1 ? 0xf0b24b : 0xb4d9ff, energy >= 1 ? 1 : 0.75);
          current.ultimateReadyMark.setVisible(energy >= 1 && !current.defeated);
        }
      }
      done(targetScene.time.now - start);
    }
    if (actor.defeated) { complete(); return true; }
    playStage1Action(targetScene, actor, state, null, marker => {
      // Authoritative damage events only; Blazing Charge no longer grants a barrier.
      // Extra markers do not invent hits.
      if(marker.type==='release'&&state==='skill'&&event.abilityName==='Heated Guard'&&actor.approvedFx)actor.approvedFx.glowUntil=targetScene.time.now+1800/Math.max(.5,targetScene.playbackSpeed||1);
      if (actor.family === 'yssa' && marker.type === 'release' && primary) {
        const target = targetScene.unitViews.get(primary.event.targetId);
        if (!target || target.defeated) return;
        flights++;
        playYassaArrows(targetScene, actor, target, state, () => {
          target.stage1Rig?.stage2Vfx?.flash(0.72, '#9ee8ff');
          while (effectIndex < effects.length) {
            const cue = effects[effectIndex];
            emitEffect(null, {skipHitReaction: effects.slice(effectIndex + 1)
              .some(next => next.event.type === 'damage' && next.event.targetId === cue.event.targetId)});
          }
          if (--flights === 0 && castFinished) complete();
        });
        return;
      }
      if (actor.family === 'briarGuard') {
        if (state === 'skill' && marker.type === 'release') playSkeletalCastEffect(targetScene, actor, 'guard', 'shield');
        if (state === 'ultimate') {
          const shield = rig.anchor('shield');
          const direction = actor.approvedFacing;
          if (marker.type === 'fortify_start') {
            playStage2Impact(targetScene, actor, {x: shield.x + direction * 10 * rig.scaleFactor, y: shield.y}, 'fortify_pulse');
          }
          if (marker.type === 'impact') {
            playStage2Impact(targetScene, actor, {x: shield.x + direction * 12 * rig.scaleFactor, y: shield.y}, 'surge_finisher');
            while (effectIndex < effects.length) emitEffect(marker, {shieldRam: true});
          }
          return;
        }
      }
      if (effectIndex < effects.length) emitEffect(marker);
      else if (state === 'ultimate' && actor.family === 'cinder' && marker.type === 'impact' && primary) {
        // Second authored contact is presentation-only; never emit another damage event.
        const target = targetScene.unitViews.get(primary.event.targetId);
        if (target) playStage1Contact(targetScene, actor, target, true, marker.anchor || 'attack');
      }
      // Blazing Charge can splash to additional enemies. Keep the same authored
      // motion, but drain actual splash events at the impact rather than dropping them.
      if (state==='ultimate' && actor.family==='cinder' && marker.type==='impact') {
        while (effects[effectIndex]?.event.type==='damage' && effects[effectIndex].event.primaryTargetId && effects[effectIndex].event.targetId!==effects[effectIndex].event.primaryTargetId) emitEffect(marker);
      }
    }, complete, effects.filter(cue => cue.event.type === 'damage')
      .map(cue => targetScene.unitViews.get(cue.event.targetId)));
    return true;
  }

  function dispatchBattleEvents(targetScene, actorId, elapsed = 0) {
    const lane = targetScene.battleEventLanes.get(actorId);
    const next = lane.events.shift();
    if (!next) {
      targetScene.battleEventLanes.delete(actorId);
      for (const [id, view] of targetScene.unitViews) {
        if (view.pendingDefeat && !targetScene.queuedHits.has(id)) animateDefeat(targetScene, view);
      }
      return;
    }
    lane.active = true;
    const { event, delay, context } = next;
    lane.current = next;
    schedulePresentationCall(targetScene, Math.max(0, delay - elapsed), () => {
      const present = () => {
        const castActor = targetScene.unitViews.get(event.actorId);
        if (presentStage1Cast(targetScene, castActor, next, lane,
          (duration) => dispatchBattleEvents(targetScene, actorId, duration))) return;
        const continuedByAction = playBattleEvent(targetScene, event, context,
          (impactTime) => dispatchBattleEvents(targetScene, actorId, impactTime));
        if (!continuedByAction) dispatchBattleEvents(targetScene, actorId);
      };
      const actor = targetScene.unitViews.get(event.actorId);
      const basicAttack = event.type === 'damage' && context.actionKind === 'basic' && !isPeriodicDamage(event);
      const rigStun = event.type === 'status' && event.abilityName === 'Stun' && (actor?.stage1Rig?.stage2Vfx || actor?.stage1Rig?.entry.previewRig);
      const prepare = () => {
        if (basicAttack && targetScene.unitViews.get(event.targetId)?.defeated) {
          present();
          return;
        }
        if (actor?.approachRun && (context.actionKind !== 'status' || rigStun)) {
          actor.approachRun.waiters.push(prepare);
          return;
        }
        const startsAttack = event.type === 'ultimate' || event.type === 'skill' || basicAttack || rigStun;
        const recovery = startsAttack && actor && !actor.defeated && !(actor.stage1Rig && actor.state === 'hit')
          ? actor.actionLockUntil - targetScene.time.now : 0;
        if (recovery > 0 && !targetScene.reducedMotion) {
          schedulePresentationCall(targetScene, recovery, prepare);
          return;
        }
        const target = actor && !actor.isMelee ? rangedEventTarget(targetScene, event, lane.events) : null;
        if (target && !target.defeated) approachAttackTarget(targetScene, actor, target, present);
        else present();
      };
      prepare();
    });
  }

  function rangedEventTarget(targetScene, event, queuedEvents) {
    let attack = event;
    const cast = event.type === 'skill' || event.type === 'ultimate';
    if (cast) {
      // The cast announcement has no target. Its damage events follow it in this batch.
      attack = null;
      for (const { event: effect, context } of queuedEvents) {
        if (effect.turn !== event.turn || effect.actorId !== event.actorId
          || effect.type === 'skill' || effect.type === 'ultimate') break;
        if (effect.type === 'damage' && !isPeriodicDamage(effect) && context.actionKind === event.type) {
          attack = effect;
          break;
        }
      }
    }
    if (attack?.type !== 'damage' || isPeriodicDamage(attack)) return null;
    if (!cast && attack.primaryTargetId && attack.primaryTargetId !== attack.targetId) return null;
    const target = targetScene.unitViews.get(attack.primaryTargetId ?? attack.targetId);
    const actor = targetScene.unitViews.get(attack.actorId);
    return target?.side !== actor?.side ? target : null;
  }

  function applyBattleState(targetScene, battle, replayEvents = true) {
    if (!targetScene?.unitViews || !battle || battle.deployment) return;
    const units = [...(battle.player || []), ...(battle.enemies || [])];
    const incomingDamage = new Set();
    if (replayEvents) {
      (battle.events || []).forEach((event) => {
        const fresh = event.eventId != null ? event.eventId > lastProcessedEventId : !processedEvents.has(eventKey(event));
        if (!fresh) return;
        if (event.type === 'ultimate') targetScene.visualUltimateHolds.add(event.actorId);
        if (event.type === 'damage') incomingDamage.add(event.targetId);
      });
    }
    units.forEach((unit) => {
      const view = targetScene.unitViews.get(unit.id);
      if (!view) return;
      const barrier = clamp((unit.barrier || 0) / Math.max(1, unit.maxHp), 0, 1);
      const actualEnergy = clamp((unit.ultimateCharge || 0) / 100, 0, 1);
      view.actualEnergy = actualEnergy;
      view.actualBarrier=unit.barrier||0;
      const energy = targetScene.visualUltimateHolds.has(unit.id) || targetScene.chargeHolds?.has(unit.id)
        ? 1 : actualEnergy;
      view.maxHp = Math.max(1, unit.maxHp || 1);
      const deferHealth = replayEvents && (incomingDamage.has(unit.id) || targetScene.queuedHits.has(unit.id));
      if (!deferHealth) {
        showBattleHealth(targetScene, view, unit.hp, replayEvents);
        view.pendingDefeat = unit.hp <= 0;
      }
      setBarRatio(targetScene, view.barrierFill, barrier, replayEvents);
      view.barrierFill.setAlpha(barrier > 0 ? 0.9 : 0);
      view.barrierBack.setAlpha(barrier > 0 ? 0.9 : 0);
      setBarRatio(targetScene, view.energyFill, energy, replayEvents);
      view.energyFill.setFillStyle(energy >= 1 ? 0xf0b24b : 0x76c5ff, 1);
      view.energyBack.setStrokeStyle(1, energy >= 1 ? 0xf0b24b : 0xb4d9ff, energy >= 1 ? 1 : 0.75);
      view.ultimateReadyMark.setVisible(energy >= 1 && unit.hp > 0);
      const statuses = statusLabels(unit);
      if (replayEvents && unit.hp > 0) {
        if ((unit.burnActions > 0 && !view.previousBurn) || (unit.chillActions > 0 && !view.previousChill)) {
          playStatusVfx(targetScene, view, 'Debuff');
          playFloat(targetScene, view, 'DEBUFF', '#c6a5f5', 'status');
        }
      }
      view.previousBurn = unit.burnActions || 0;
      view.previousChill = unit.chillActions || 0;
      const statusCopy = statuses.join('\n');
      if (view.statusText.text !== statusCopy) {
        view.statusText.setText(statusCopy);
        const statusHeight = statuses.length * 11 + 4;
        view.statusBack.setDisplaySize(40, statusHeight);
        view.statusText.y = 35 - statuses.length * 11;
        view.statusBack.y = view.statusText.y + statusHeight / 2 - 2;
        const statusColor = statuses.includes('STUN')
          ? { text: '#ffe8b0', stroke: 0xffd37a }
          : statuses.includes('BURN')
          ? { text: '#ffd0a2', stroke: 0xff8a38 }
          : statuses.includes('CHILL')
            ? { text: '#d8efff', stroke: 0x72c9ff }
            : statuses.includes('GUARD')
              ? { text: '#fff0c9', stroke: 0xf0b24b }
              : { text: '#d9fbff', stroke: 0x70e6ef };
        view.statusText.setColor(statusColor.text);
        view.statusBack.setStrokeStyle(1, statusColor.stroke, 0.52);
      }
      view.statusText.setVisible(statuses.length > 0 && unit.hp > 0);
      view.statusBack.setVisible(statuses.length > 0 && unit.hp > 0);
      if (unit.hp > 0) {
        view.container.setAlpha(1);
        view.name.setAlpha(1);
      }
    });

    if (targetScene.bossHud) {
      const boss = units.find((unit) => unit.id === targetScene.bossHud.unitId);
      const bossBarrier = boss ? clamp((boss.barrier || 0) / Math.max(1, boss.maxHp), 0, 1) : 0;
      setBarRatio(targetScene, targetScene.bossHud.barrierFill, bossBarrier, replayEvents);
      targetScene.bossHud.barrierBack.setAlpha(bossBarrier > 0 ? 0.92 : 0);
      targetScene.bossHud.barrierFill.setAlpha(bossBarrier > 0 ? 0.96 : 0);
    }
    runtimeBattleDiagnostics.stageId = battle.stageId || null;
    runtimeBattleDiagnostics.unitCount = units.length;
    runtimeBattleDiagnostics.boss = units.find((unit) => unit.isBoss || unit.name === BOSS_NAME)?.name || null;

    const events = battle.events || [];
    if (!replayEvents) {
      events.forEach((event) => {
        if (event.eventId != null) lastProcessedEventId = Math.max(lastProcessedEventId, event.eventId);
        else processedEvents.add(eventKey(event));
      });
      units.forEach((unit) => {
        const view = targetScene.unitViews.get(unit.id);
        if (view?.pendingDefeat) animateDefeat(targetScene, view);
      });
      return;
    }
    const fresh = [];
    events.forEach((event) => {
      if (event.eventId != null) {
        if (event.eventId <= lastProcessedEventId) return;
        lastProcessedEventId = event.eventId;
      } else {
        const key = eventKey(event);
        if (processedEvents.has(key)) return;
        processedEvents.add(key);
      }
      fresh.push(event);
    });
    queueBattleEvents(targetScene, fresh, battle.basicAttackLesson);
  }

  function queueBattleEvents(targetScene, events, basicAttackLesson) {
    const abilityActions = new Map();
    events
      .filter((event) => event.type === 'ultimate' || event.type === 'skill')
      .forEach((event) => abilityActions.set(`${event.turn}:${event.actorId}`, event.type));
    const byActor = new Map();
    for (const event of events) {
      const actionKind = event.actionKind
        || (event.type === 'ultimate' || event.type === 'skill' ? event.type : abilityActions.get(`${event.turn}:${event.actorId}`))
        || (isPeriodicDamage(event) ? 'status' : 'basic');
      const actorId = actionKind === 'status' || event.type === 'status' || isPeriodicDamage(event)
        ? null : event.actorId ?? null;
      if (!byActor.has(actorId)) byActor.set(actorId, []);
      byActor.get(actorId).push({ event, actionKind });
    }

    for (const [actorId, actorEvents] of byActor) {
      const lane = targetScene.battleEventLanes.get(actorId) ?? { events: [], active: false };
      targetScene.battleEventLanes.set(actorId, lane);
      const schedule = buildEventSchedule(actorEvents.map(({ event }) => event), targetScene.reducedMotion, targetScene.playbackSpeed);
      let previousDelay = 0;
      schedule.forEach(({ event, delay }, index) => {
        const { actionKind } = actorEvents[index];
        const suppressActorMotion = event.type !== 'ultimate'
          && event.type !== 'skill'
          && (actionKind === 'ultimate' || actionKind === 'skill' || actionKind === 'status');
        const hits = targetScene.queuedHits;
        let onImpact;
        if (event.type === 'damage') {
          hits.set(event.targetId, (hits.get(event.targetId) || 0) + 1);
          onImpact = () => {
            const remaining = hits.get(event.targetId) - 1;
            if (remaining) hits.set(event.targetId, remaining);
            else hits.delete(event.targetId);
          };
        }
        lane.events.push({
          event,
          delay: delay - previousDelay,
          context: { actionKind, suppressActorMotion, basicAttackLesson, onImpact },
        });
        previousDelay = delay;
      });
    }
    for (const [actorId, lane] of targetScene.battleEventLanes) {
      if (!lane.active) dispatchBattleEvents(targetScene, actorId);
    }

  }

  function startGame(Phaser, token) {
    if (!host || token !== generation) return;
    class ArcaneBattleScene extends Phaser.Scene {
      constructor() {
        super('ArcaneBattleScene');
        this.reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
        this.frameSamples = [];
        this.queuedHits = new Map();
        this.battleEventLanes = new Map();
        this.diagnosticFrameCounter = 0;
        this.lastFrameAt = null;
        this.transientEffects = [];
        this.peakTransientEffects = 0;
        this.playbackSpeed = 1;
        this.combatStarted = false;
      }

      preload() {
        traceBattleLoad('scene-preload-start', { stageId: pendingBattle?.stageId || null });
        this.load.on('loaderror', (file) => {
          traceBattleLoad('scene-asset-error', { key: file?.key || null, url: file?.src || file?.url || null });
        });
        this.load.once('complete', (_loader, completed, failed) => {
          traceBattleLoad('scene-preload-end', {
            stageId: pendingBattle?.stageId || null,
            completed: completed ?? null,
            failed: failed ?? null,
          });
        });
        this.stage1Candidate = stage1Eligible(pendingBattle,this.reducedMotion);
        // Preload both small rig sets in formation so swaps can reuse textures.
        if (!this.reducedMotion && (this.stage1Candidate || pendingBattle?.deployment)) preloadStage1Rigs(this, pendingBattle);
        for (const [family,unit] of [['cinder',{heroDefId:'hero_cinder_vale'}],['forestScout',{name:'Forest Scout'}], ...(pendingBattle?.enemies?.some(unit => unit.name === 'Venom Weaver') ? [['venomWeaver',{name:'Venom Weaver'}]] : [])]) {
          this.load.image('approved-idle-'+family,approvedCharacterArt(unit).standee);
        }
        const background = getBattlefieldArt(pendingBattle?.stageId);
        if (background && !usesTransparentBattleCanvas(pendingBattle)) {
          this.load.image(PRODUCTION_TEXTURES.background, background.src);
        }
        PROJECTILE_ART.forEach((name) => this.load.image(projectileTexture(name), projectileUrl(name)));
        if (labStun) for (const texture of LAB_STATUS_SHEETS) this.load.spritesheet(
          texture, `${PRODUCTION_ASSET_BASE}/effects/${texture}.webp`, {frameWidth:128,frameHeight:128},
        );
        if (labStun) this.load.spritesheet(LAB_STUN_STARS.texture, `${PRODUCTION_ASSET_BASE}/effects/lab-stun-stars.png`, {
          frameWidth: LAB_STUN_STARS.frameWidth, frameHeight: LAB_STUN_STARS.frameHeight,
        });
        Object.keys(EFFECT_SHEETS).forEach((name) => {
          this.load.spritesheet(effectTexture(name), effectUrl(name), {
            frameWidth: 192, frameHeight: 192, endFrame: 7,
          });
        });
        const families = new Set(
          [...(pendingBattle?.player || []), ...(pendingBattle?.enemies || [])]
            .map(productionTextureFamily)
            .filter(Boolean)
        );
        if (families.has('cinder') && !this.reducedMotion && !pendingBattle?.deployment) {
          preloadCharacterRig(this, CINDER_RIG_KEY, `${PRODUCTION_ASSET_BASE}/rigs/cinder-vale`);
        }
        families.forEach((family) => {
          const motion = FRONTLINE_FRAMES[family];
          if (motion && !this.reducedMotion && !pendingBattle?.deployment) {
            this.load.spritesheet(motion.texture, motion.url, { frameWidth: CINDER_CELL, frameHeight: CINDER_CELL });
          }
          Object.entries(textureMapForFamily(family)).forEach(([state, texture]) => {
            this.load.image(texture, productionAssetUrl(family, state));
          });
        });
      }

      create() {
        if (token !== generation) return;
        const units = [...(pendingBattle?.player || []), ...(pendingBattle?.enemies || [])];
        if (units.some((unit) => {
          const idle = productionTextureMap(unit)?.idle;
          const family=battleRigFamily(unit);
          if(family && (stage1TexturesReady(this,family)||this.textures.exists('approved-idle-'+family))) return false;
          return idle && !this.textures.exists(idle);
        })) {
          setRendererState(host, 'fallback');
          completeMount('fallback', new Error('Battlefield character art could not load'));
          return;
        }
        initialBattleSceneCreated = true;
        this.stage1Ready = this.stage1Candidate && stage1TexturesReady(this);
        scene = this;
        this.rosterPreviewEffects = createRosterPreviewEffects(this, BATTLEFIELD_WIDTH, BATTLEFIELD_HEIGHT);
        this.visualUltimateHolds = new Set();
        drawBattlefield(this, pendingPresentation, pendingBattle);
        buildUnitViews(this, pendingBattle);
        if (!this.reducedMotion && !pendingBattle?.deployment) {
          const runTextures = new Map();
          for (const view of this.unitViews.values()) {
            if (view.stage1Rig) {
              addRigWeaponEffects(this, view);
              continue;
            }
            if (!runTextures.has(view.family)) {
              runTextures.set(view.family, prepareMeleeRunTextures(this, view));
            }
            view.runTextures = runTextures.get(view.family);
          }
        }
        applyBattleState(this, pendingBattle, false);
        if (pendingBattle && !pendingBattle.deployment && !pendingBattle.tick && !pendingBattle.result && !this.reducedMotion) {
          for (const view of this.unitViews.values()) {
            const x = view.side === 'player' ? -BATTLE_ENTRANCE_MARGIN : BATTLEFIELD_WIDTH + BATTLE_ENTRANCE_MARGIN;
            view.container.setX(x);
          }
        }
        setRendererState(host, 'ready');
        runtimeBattleDiagnostics = {
          ...runtimeBattleDiagnostics,
          state: 'ready',
          stageId: pendingBattle?.stageId || null,
          reducedMotion: this.reducedMotion,
          unitCount: this.unitViews?.size || 0,
          boss: pendingBattle?.enemies?.find((unit) => unit.isBoss || unit.name === BOSS_NAME)?.name || null,
          activeEffects: 0,
          peakEffects: 0,
          frameMetrics: null,
          positioning: positioningDiagnostics(this),
        };
        traceBattleLoad('scene-ready', {
          stageId: pendingBattle?.stageId || null,
          reducedMotion: this.reducedMotion,
          unitCount: this.unitViews?.size || 0,
          textureCount: this.textures?.list ? Object.keys(this.textures.list).length : null,
        });
        preloadedImages.clear();
        completeMount('ready');
      }

      update(_time, delta) {
        const adjustedDelta = this.rosterPreviewEffects?.animationDelta(delta) ?? delta;
        if (this.eiraLabTrial) {
          this.eiraLabTrial.advance(adjustedDelta * (this.eiraLabSpeed || 1));
          runtimeBattleDiagnostics.eiraLab = this.eiraLabTrial.diagnostics();
        }
        this.unitViews?.forEach(view => {
          const rig = view.stage1Rig;
          if (!rig || view.approachRun || (view.defeated && rig.entry.previewRig
            && ((!rig.entry.emberViolet && view.family !== 'venomWeaver') || rig.player.isCompleted()))) return;
          if (pendingBattle?.deployment) { if (view.family === 'cinder') rig.update(Math.max(0, Number(delta)||0)); return; }
          const speed = Math.max(.5,this.playbackSpeed || 1);
          if (view.state !== 'idle' && view.state !== 'stun' && !view.defeated && !rig.player.isCompleted()) {
            view.actionLockUntil = this.time.now + (rig.player.getDurationFrames()-rig.player.getFrame())*1000/rig.project.fps/speed;
          }
          rig.update(adjustedDelta * speed);
          if (view.previewMotion) {
            this.rosterPreviewEffects.duskMotion(view, rig.player.getFrame(), adjustedDelta * speed,
              tint => spawnPreviewGhost(this, view, tint));
          }
        });
        this.unitViews?.forEach(syncGroundContact);
        if (this.unitViews) this.rosterPreviewEffects?.update(adjustedDelta * cinderMotionSpeed(this), [...this.unitViews.values()]);

        // Result controls follow the last actual cue, rather than a fixed timeout.
        if (this.resultPending && !this.openingRuns && !this.battleEventLanes.size && !this.pendingPresentationCalls
          && ![...this.unitViews.values()].some((view) => view.approachRun || (view.stage1Rig && view.state !== 'idle' && !view.stage1Rig.player.isCompleted()))
          && !this.transientEffects.some(effect => effect?.active) && !this.rosterPreviewEffects?.active()) {
          this.resultPending = false;
          this.resultSettled = true;
          this.unitViews.forEach(view => {
            if (!view.defeated) {
              resetBodyTransform(this, view);
              setStandeeTexture(this, view, 'idle');
            }
          });
          traceBattleLoad('battle-result-presented');
          this.onResultPresented?.();
        }
        this.diagnosticFrameCounter += 1;
        const now = globalThis.performance?.now?.() ?? Date.now();
        if (this.lastFrameAt != null) {
          const delta = now - this.lastFrameAt;
          if (delta > 0 && delta < 1000) {
            this.frameSamples.push(delta);
            if (this.frameSamples.length > FRAME_SAMPLE_LIMIT) this.frameSamples.shift();
          }
        }
        this.lastFrameAt = now;
        this.transientEffects = this.transientEffects.filter((effect) => effect?.active);
        runtimeBattleDiagnostics.activeEffects = this.transientEffects.length;
        runtimeBattleDiagnostics.peakEffects = this.peakTransientEffects;
        if (this.frameSamples.length <= 5 || this.diagnosticFrameCounter % 30 === 0) {
          runtimeBattleDiagnostics.frameMetrics = frameMetrics(this.frameSamples);
        }
      }
    }

    class BattleGame extends Phaser.Game {
      frameCredit = 0;
      frameElapsed = 0;

      step(time, delta) {
        if (this.pendingDestroy || this.isPaused) return super.step(time, delta);
        const interval = 1000 / frameRateLimit;
        this.frameCredit += delta;
        this.frameElapsed += delta;
        // Keep the cadence aligned to display refreshes despite small RAF jitter.
        const intervals = Math.floor((this.frameCredit + 0.5) / interval);
        if (intervals < 1) return;
        this.frameCredit -= intervals * interval;
        const elapsed = this.frameElapsed;
        this.frameElapsed = 0;
        super.step(time, elapsed);
      }
    }

    try {
      game = new BattleGame({
        type: Phaser.WEBGL,
        parent: host.id,
        width: BATTLEFIELD_WIDTH,
        height: BATTLEFIELD_HEIGHT,
        backgroundColor: usesTransparentBattleCanvas(pendingBattle) ? 'rgba(0,0,0,0)' : '#061522',
        transparent: usesTransparentBattleCanvas(pendingBattle),
        audio: { noAudio: true },
        render: { antialias: true, roundPixels: true, powerPreference: 'high-performance' },
        scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
        fps: { target: 60, min: 30, smoothStep: false },
        scene: ArcaneBattleScene,
      });
    } catch (error) {
      setRendererState(host, 'fallback');
      completeMount('fallback', error);
    }
  }

  function mount(nextHost, battle, presentation) {
    destroy();
    generation += 1;
    const token = generation;
    host = nextHost;
    pendingBattle = battle;
    pendingPresentation = presentation;
    processedEvents.clear();
    lastProcessedEventId = 0;
    traceBattleLoad('mount-start', { stageId: battle?.stageId || null });
    runtimeBattleDiagnostics = {
      state: 'loading',
      stageId: battle?.stageId || null,
      reducedMotion: globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false,
      boss: battle?.enemies?.find((unit) => unit.isBoss || unit.name === BOSS_NAME)?.name || null,
      unitCount: (battle?.player?.length || 0) + (battle?.enemies?.length || 0),
      activeEffects: 0,
      peakEffects: 0,
      frameMetrics: null,
      frameRateLimit,
      positioning: null,
    };
    if (!host) return Promise.resolve({ state: 'missing-host', error: null });
    setRendererState(host, 'loading');
    void preloadEncounterResources(battle);
    return new Promise((resolve) => {
      settleMount = resolve;
      ensurePhaser()
        .then((Phaser) => startGame(Phaser, token))
        .catch((error) => {
          if (token !== generation) return;
          setRendererState(host, 'fallback');
          completeMount('fallback', error);
        });
    });
  }

  function updateDeployment(battle) {
    if (!scene || !pendingBattle?.deployment || !battle?.deployment) return false;
    const units = [...battle.player, ...battle.enemies];
    if (units.some((unit) => {
      const key = productionTextureMap(unit)?.idle;
      const family=approvedRigFamily(unit);
      if(family && (stage1TexturesReady(scene,family)||scene.textures.exists('approved-idle-'+family))) return false;
      return key && !scene.textures.exists(key);
    })) return false;
    for (const view of scene.unitViews.values()) {
      scene.tweens.killTweensOf(view.body);
      view.container.destroy(true);
    }
    pendingBattle = battle;
    buildUnitViews(scene, battle);
    runtimeBattleDiagnostics.unitCount = units.length;
    runtimeBattleDiagnostics.positioning = positioningDiagnostics(scene);
    return true;
  }

  function sync(battle, options = {}) {
    pendingBattle = battle;
    if (scene) {
      scene.playbackSpeed = clamp((Number(options.speed) || 1) * combatPresentation().motionSpeed, 0.6, 7.2);
      scene.chargeHolds = options.chargeHolds;
      scene.onUltimatePresented = options.onUltimatePresented;
      scene.onResultPresented = options.onResultPresented;
      if (scene.resultSettled) return;
      if (battle?.result) scene.resultPending = true;
      if (options.started) startMeleeEngagement(scene);
      applyBattleState(scene, battle, true);
      runtimeBattleDiagnostics.positioning = positioningDiagnostics(scene);
    }
  }

  function destroy() {
    generation += 1;
    scene = null;
    const panel = host?.closest('.phaser-battle-panel');
    panel?.classList.remove('renderer-loading', 'renderer-ready', 'renderer-fallback');
    if (game) {
      game.destroy(true);
      game = null;
    }
    host = null;
    pendingBattle = null;
    pendingPresentation = null;
    processedEvents.clear();
    lastProcessedEventId = 0;
    runtimeBattleDiagnostics = { ...runtimeBattleDiagnostics, state: 'destroyed', activeEffects: 0 };
    if (settleMount) completeMount('destroyed');
  }

  return {
    preload: preloadBattleResources,
    preloadEncounter: preloadEncounterResources,
    mount,
    sync,
    setFrameRateLimit(fps) {
      frameRateLimit = fps;
      if (scene) {
        scene.frameSamples.length = 0;
        scene.lastFrameAt = null;
        runtimeBattleDiagnostics.frameRateLimit = fps;
        runtimeBattleDiagnostics.frameMetrics = null;
      }
    },
    updateDeployment,
    playEntrance,
    setLabEffects(enabled) {
      if (!scene) return;
      scene.labEffects = enabled;
      for (const effect of scene.transientEffects || []) if (effect.active) effect.setVisible(enabled);
      for (const view of scene.unitViews.values()) view.weaponEffects?.setVisible(enabled);
    },
    async playLabEiraTrial(key, speed, isCurrent) {
      if (!labStun || !scene || scene.reducedMotion) return false;
      const targetScene = scene;
      const scout = [...targetScene.unitViews.values()].find(view => view.family === 'forestScout');
      const playerView = [...targetScene.unitViews.values()].find(view => view.side === 'player');
      if (!scout?.stage1Rig || !playerView) return false;
      const { loadEiraLabArt, createEiraLabTrial } = await import('./eira-lab-trial.js');
      await loadEiraLabArt(targetScene);
      if (scene !== targetScene || !targetScene.sys.isActive() || !isCurrent()) return false;
      targetScene.eiraLabTrial?.destroy();
      scout.stage1Rig.play('idle', {blendMs:0});
      targetScene.eiraLabSpeed = speed;
      targetScene.eiraLabTrial = createEiraLabTrial(targetScene, {
        key, scout, playerView, lineX: BATTLEFIELD_WIDTH * .70, lineY: BATTLEFIELD_HEIGHT * .64,
        footOffset: STANDEE_CONTACT_OFFSET_Y, width: BATTLEFIELD_WIDTH,
        onImpact: () => { playRigSound(scout, 'hit'); playStage1Action(targetScene, scout, 'hit'); }
      });
      return true;
    },
    setLabEiraSpeed(speed) { if (labStun && scene?.eiraLabTrial) scene.eiraLabSpeed = speed; },
    clearLabEiraTrial() {
      if (!labStun || !scene) return;
      scene.eiraLabTrial?.destroy();
      scene.eiraLabTrial = null;
      delete runtimeBattleDiagnostics.eiraLab;
    },
    prepareLabStunComparison() {
      if (!labStun || !scene) return false;
      for (const view of scene.unitViews.values()) {
        stopApproachRun(view);
        const x = view.side === 'player' ? BATTLEFIELD_CENTER_X - 92 : BATTLEFIELD_CENTER_X + 92;
        const y = BATTLEFIELD_HEIGHT * .59;
        view.container.setPosition(x, y).setDepth(Math.round(y + STANDEE_CONTACT_OFFSET_Y));
        view.spatialState = { ...view.spatialState, combatPosition: {x, y}, persistentPosition: {x, y} };
        startIdleMotion(scene, view);
      }
      return true;
    },
    playLabStatusPreview(unitId, key) {
      if (!labStun || !scene) return false;
      const targetScene = scene;
      const view = targetScene.unitViews.get(unitId);
      const index = LAB_STATUS_PREVIEWS.indexOf(key);
      if (!view || view.defeated || index < 0) return false;
      const texture = LAB_STATUS_SHEETS[Math.floor(index / 4)];
      if (!targetScene.textures.exists(texture)) return false;
      targetScene.clearLabStatusPreview?.();
      for (const unit of targetScene.unitViews.values()) unit.clearLabStunCue?.();
      const firstFrame = (index % 4) * LAB_STATUS_FRAMES;
      const marker = registerTransient(targetScene, targetScene.add.image(
        view.container.x, view.container.y + STANDEE_CONTACT_OFFSET_Y - 46, texture, firstFrame,
      ).setDepth(2090));
      const clock = {progress:0};
      let tween;
      const clear = () => {
        if (targetScene.clearLabStatusPreview !== clear) return;
        targetScene.clearLabStatusPreview = null;
        tween?.stop();
        if (marker.active) marker.destroy();
      };
      targetScene.clearLabStatusPreview = clear;
      const advance = () => {
        if (!marker.active || view.defeated) { clear(); return; }
        marker.setPosition(view.container.x, view.container.y + STANDEE_CONTACT_OFFSET_Y - 46);
        const frame = firstFrame + (targetScene.reducedMotion ? 8
          : Math.min(LAB_STATUS_FRAMES - 1, Math.floor(clock.progress * LAB_STATUS_FRAMES)));
        if (marker.frame.name !== frame) marker.setFrame(frame);
      };
      advance();
      tween = targetScene.tweens.add({targets:clock, progress:1,
        duration:1450 / Math.max(.5, targetScene.playbackSpeed || 1), ease:'Linear', onUpdate:advance, onComplete:clear});
      return true;
    },
    clearLabStatusPreview() {
      if (labStun) scene?.clearLabStatusPreview?.();
    },
    clearLabStunCues() {
      if (labStun) for (const view of scene?.unitViews?.values() || []) view.clearLabStunCue?.();
    },
    testLabClip(unitId, key) {
      const view = scene?.unitViews?.get(unitId);
      if (!view?.stage1Rig) return;
      if (key === 'knockdown') animateKnockdown(scene, view);
      else if (key === 'getup') finishUnitAction(scene, view, view.motionToken);
      else if (view.stage1Rig.entry.states[key]) {
        playRigSound(view, key);
        playStage1Action(scene, view, key);
      }
    },
    getUnitPosition(battle, unitId) {
      const unit = pendingBattle === battle && scene?.unitViews?.get(unitId);
      return unit ? copyPosition(unit.container) : undefined;
    },
    hasRigSound(battle, event) {
      const rig = pendingBattle === battle && scene?.unitViews?.get(event.actorId)?.stage1Rig;
      if (!rig || isPeriodicDamage(event)) return false;
      const state = rig.entry.abilities[event.abilityName] || (event.type === 'damage' && !event.actionKind ? 'attack' : null);
      return Boolean(state && rig.entry.sfx[state]);
    },
    isResultPresentationPending: () => Boolean(scene?.resultPending),
    destroy,
    getDiagnostics: getBattleLoadDiagnostics,
  };
}
