import { normalizeActivity, recordActivity, activityBoard, claimActivityChest } from './recurring-quests.js';
import { WILD_FOREST_LOCATION_IDS, CATCHUP_AFTER_MS, CATCHUP_LESSON_MULTIPLIER, normalizedCatchupMs, campaignEnemyScale, campaignDepthScale, campaignPartialScale, campaignLessonRate } from './campaign-balance.js';
import { newAcquisitionState, normalizeAcquisition, fixedEquipmentReward, awardFirstClear, farmingStatus, startFarming, claimFarming, specialStatus, claimSpecial, rewardSummary, normalizeIdleGearMs, idleGearPreview, claimIdleGear, forgeStatus, forgeRecipe, upgradeForge, craftForge } from './equipment-acquisition.js';
import { newEquipmentState, normalizeEquipment, syncEquipment, grantLegacyShield, equipmentAction, LEGACY_SHIELD_ID, canEquip } from './equipment.js';
import { IDLE_SCROLL_MULTIPLIER } from './enemy-balance.js';
import {
  AFFINITY_ADVANTAGES,
  CHAPTER_DEFINITIONS,
  CLASS_DEFAULTS,
  CURRENCY,
  FIRST_LEVEL_XP,
  FOREST_GATE_SHIELD,
  FOREST_GATE_STAGE_3_TRAINING_BONUS,
  FOREST_GATE_STAGE_4_MIN_LEVEL,
  HERO_DEFINITIONS,
  LAUNCH_HERO_IDS,
  LOCATION_DEFINITIONS,
  QUEST_DEFINITIONS,
  STAGE_DEFINITIONS,
  TRAINEE_SKILL_UNLOCK_LEVEL,
  getBattleBacklineSlots,
  getBattleFrontlineSlots,
  getChapterById,
  getHeroDefinition,
  getLocationById,
  getLocationsForChapter,
  getRegionPresentation,
  getStageById,
  getStageIndex,
  getStagesForLocation,
} from './data.js';

// Intervals use 1,000 combat milliseconds for the former shared turn length.
const DEFAULT_ATTACK_INTERVAL = 1000;
const TRAINING_STAT_GROWTH = 0.04;
const CRITICAL_HIT_MULTIPLIER = 1.5;
export const COMBATANT_RANKS = Object.freeze({
  COMMON: { levelCap: 20, multiplier: 1, fragmentCost: 10 },
  RARE: { levelCap: 40, multiplier: 1.2, fragmentCost: 20 },
  EPIC: { levelCap: 60, multiplier: 1.44, fragmentCost: 40 },
  LEGENDARY: { levelCap: 80, multiplier: 1.73, fragmentCost: 70 },
  MYTHIC: { levelCap: 100, multiplier: 2.07, fragmentCost: 100 },
  ASCENDED: { levelCap: 120, multiplier: 2.49, fragmentCost: null },
});
const RANK_ORDER = Object.keys(COMBATANT_RANKS);
const ORIGIN_CAPS = {
  COMMON: 'EPIC', RARE: 'LEGENDARY', EPIC: 'MYTHIC', LEGENDARY: 'ASCENDED',
};
const COMMON_LEGENDARY_IDS = new Set(['hero_cinder_vale', 'hero_frost_warden_kael']);

function normalizeRank(rank) {
  if (rank === 'ELITE' || rank === 'UNCOMMON') return 'RARE';
  return Object.hasOwn(COMBATANT_RANKS, rank) ? rank : 'COMMON';
}

export function getHeroRankProgress(hero) {
  const definition = getHeroDefinition(hero.heroDefId);
  const origin = normalizeRank(hero.originRarity || definition?.rarity || hero.rarity);
  const cap = origin === 'COMMON' && COMMON_LEGENDARY_IDS.has(hero.heroDefId)
    ? 'LEGENDARY'
    : origin === 'EPIC' && definition?.ascendedEligible === true
      ? 'ASCENDED' : ORIGIN_CAPS[origin] || origin;
  const index = clamp(RANK_ORDER.indexOf(normalizeRank(hero.trainingRank)), RANK_ORDER.indexOf(origin), RANK_ORDER.indexOf(cap));
  const rank = RANK_ORDER[index];
  const next = rank === cap ? null : RANK_ORDER[index + 1];
  return { origin, cap, index, rank, next, levelCap: COMBATANT_RANKS[rank].levelCap,
    fragmentCost: next ? COMBATANT_RANKS[rank].fragmentCost : null };
}

export function isSecondarySkillUnlocked(combatant) {
  return combatant.side === 'enemy' || combatant.level >= TRAINEE_SKILL_UNLOCK_LEVEL;
}

const STORAGE_KEY = 'darkness_kingdom_cocos_save';
const LEGACY_STORAGE_KEY = 'darkness_kingdom_save';

const SHARD_VALUES = Object.freeze({
  COMMON: 1,
  UNCOMMON: 2,
  RARE: 5,
  EPIC: 15,
  LEGENDARY: 50,
  MYTHIC: 150,
  ASCENDED: 300,
});

const BANNER_RATES = Object.freeze({
  BASIC: { COMMON: 55, UNCOMMON: 28, RARE: 14, EPIC: 3 },
  ADVANCED: { RARE: 50, EPIC: 35, LEGENDARY: 15 },
});

const BANNER_CONFIG = Object.freeze({
  BASIC: { unlockKey: 'BASIC_SUMMON', currency: CURRENCY.CRYSTALS, cost1: 100, cost10: 900, pityRarity: 'EPIC', pityMax: 30 },
  ADVANCED: { unlockKey: 'ADVANCED_SUMMON', currency: CURRENCY.PREMIUM_CRYSTALS, cost1: 100, cost10: 900, pityRarity: 'LEGENDARY', pityMax: 80 },
});

const FORMATION_LIMITS = Object.freeze({ FRONT: 3, BACK: 3, MIDDLE: 3 });
// Retain a complete ten-combatant turn, including multi-target ability events.
// Consumers use eventId to process only new events; storage remains bounded.
const BATTLE_EVENT_HISTORY_LIMIT = 128;
const IDLE_REWARD_CAP_MS = 8 * 60 * 60 * 1000;
const IDLE_CRYSTAL_INTERVAL_MS = 2 * 60 * 60 * 1000;
const EXPEDITION_SAVE_VERSION = 3;
const EXPEDITION_MIGRATION_ID = 'chapter-location-stage-v1';
const LAUNCH_BATTLE_MIGRATION_ID = 'launch-battle-content-v1';
const EARLY_ROSTER_MIGRATION_ID = 'forest-gate-opening-v2';
const STAGE_3_TRAINING_REWARD_ID = 'forest-gate-stage-3-training-reward-v1';

const LEGACY_ROLE_MAP = Object.freeze({
  WARRIOR: 'GUARDIAN',
  TANK: 'GUARDIAN',
  MAGE: 'MYSTIC',
  HEALER: 'MYSTIC',
  ARCHER: 'STRIKER',
  ASSASSIN: 'STRIKER',
});

const LEGACY_AFFINITY_MAP = Object.freeze({
  FIRE: 'FLAME',
  ICE: 'FROST',
  EARTH: 'ARCANE',
  SHADOW: 'ARCANE',
  LIGHT: 'ARCANE',
});

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function createStorageFallback() {
  const data = new Map();
  return {
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
    removeItem(key) {
      data.delete(key);
    },
  };
}

function makeId(prefix = 'id') {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

function createHeroInstance(definition, overrides = {}) {
  const basicAbility = definition.basicAbility || { id: definition.normalAbilityIds?.[0] || 'Basic Attack', effect: 'DAMAGE', power: 1 };
  const skillAbility = definition.skillAbility || { id: definition.normalAbilityIds?.[1] || 'Focused Skill', effect: 'DAMAGE_LOWEST', power: 1.3 };
  const ultimateAbility = definition.ultimateAbility || { id: definition.ultimateAbilityId || 'Ultimate', effect: 'DAMAGE_ALL', power: 1.25 };
  return {
    id: overrides.id || makeId('hero'),
    heroDefId: definition.id,
    name: definition.title ? `${definition.name} ${definition.title}` : definition.name,
    heroClass: definition.defaultRow ? definition.heroClass : LEGACY_ROLE_MAP[definition.heroClass] || definition.heroClass,
    affinity: definition.defaultRow ? definition.affinity : LEGACY_AFFINITY_MAP[definition.affinity] || definition.affinity,
    defaultRow: definition.defaultRow || CLASS_DEFAULTS[LEGACY_ROLE_MAP[definition.heroClass] || definition.heroClass]?.row || 'FRONT',
    rarity: overrides.originRarity || normalizeRank(definition.rarity),
    originRarity: overrides.originRarity || normalizeRank(definition.rarity),
    progressionVersion: 1,
    level: overrides.level || 1,
    trainingRank: getHeroRankProgress({ ...overrides, heroDefId: definition.id, originRarity: overrides.originRarity || normalizeRank(definition.rarity) }).rank,
    xp: overrides.xp || 0,
    shieldEquipped: false,
    ultimateCharge: overrides.ultimateCharge || 0,
    basicAbility,
    skillAbility,
    ultimateAbility,
    normalAbilityIds: [basicAbility.id, skillAbility.id],
    ultimateAbilityId: ultimateAbility.id,
    ultimateAbilityId2: null,
    baseStats: definition.baseStats,
  };
}

function normalizeHeroRecord(hero) {
  if (!hero || typeof hero !== 'object') return null;
  const { stars, starSlots, awakeningShards, ...record } = hero;
  const definition = getHeroDefinition(hero.heroDefId);
  const legacyRank = hero.trainingRank;
  // Retain past purchases without awarding an unapproved refund.
  if (!record.legacyTraining && (starSlots > 0 || stars > 1 || awakeningShards > 0
    || (legacyRank && normalizeRank(legacyRank) !== getHeroRankProgress({ ...hero, originRarity: definition?.rarity }).rank))) {
    record.legacyTraining = Object.fromEntries(Object.entries({ stars, starSlots, awakeningShards, trainingRank: legacyRank })
      .filter(([, value]) => value !== undefined));
  }
  if (definition && LAUNCH_HERO_IDS.includes(definition.id)) {
    const canonical = createHeroInstance(definition, {
      id: hero.id,
      level: hero.level,
      originRarity: record.progressionVersion === 1 ? record.originRarity : undefined,
      trainingRank: legacyRank,
      xp: hero.xp,
      ultimateCharge: hero.ultimateCharge || 0,
    });
    return { ...record, ...canonical, progressionVersion: 1 };
  }
  const heroClass = LEGACY_ROLE_MAP[hero.heroClass] || hero.heroClass || 'GUARDIAN';
  const affinity = LEGACY_AFFINITY_MAP[hero.affinity] || hero.affinity || 'ARCANE';
  const basicAbility = hero.basicAbility || { id: hero.normalAbilityIds?.[0] || 'Basic Attack', effect: 'DAMAGE', power: 1 };
  const skillAbility = hero.skillAbility || { id: hero.normalAbilityIds?.[1] || 'Focused Skill', effect: 'DAMAGE_LOWEST', power: 1.3 };
  const ultimateAbility = hero.ultimateAbility || { id: hero.ultimateAbilityId || 'Ultimate', effect: 'DAMAGE_ALL', power: 1.25 };
  const { origin, rank } = getHeroRankProgress(record);
  return {
    ...record,
    originRarity: origin,
    trainingRank: rank,
    heroClass,
    affinity,
    defaultRow: hero.defaultRow || CLASS_DEFAULTS[heroClass]?.row || 'FRONT',
    basicAbility,
    skillAbility,
    ultimateAbility,
    normalAbilityIds: [basicAbility.id, skillAbility.id],
    ultimateAbilityId: ultimateAbility.id,
    ultimateAbilityId2: null,
  };
}

function makeDefaultSave() {
  const starterDef = getHeroDefinition('hero_cinder_vale');
  const starterHero = createHeroInstance(starterDef);
  return {
    version: EXPEDITION_SAVE_VERSION,
    currencies: {
      [CURRENCY.GOLD]: 500,
      [CURRENCY.LESSON_SCROLLS]: 0,
      [CURRENCY.CRYSTALS]: 500,
      [CURRENCY.PREMIUM_CRYSTALS]: 300,
      [CURRENCY.FRAGMENTS]: 0,
    },
    forestGateShield: { owned: false, heroId: null },
    equipment: newEquipmentState(),
    equipmentAcquisition: newAcquisitionState(),
    heroes: [starterHero],
    activeSquad: [{ heroId: starterHero.id, row: 'FRONT', slotIndex: 0 }],
    expeditionProgress: {
      chapterId: 'chapter-1',
      activeLocationId: 'forest-gate',
      lastActiveLocationId: 'forest-gate',
      clearedStageIds: [],
      chapterMapUnlocked: false,
      chapterSelectUnlocked: false,
      pendingChapterMapReveal: false,
      cosmetics: [],
    },
    campaignProgress: { stageCleared: null, regionCleared: 0 },
    migrations: [EXPEDITION_MIGRATION_ID, LAUNCH_BATTLE_MIGRATION_ID],
    unlockedSystems: [],
    summon: { pityCounters: { BASIC: 0, ADVANCED: 0 }, lastResults: [] },
    questClaims: [],
    recurringActivity: normalizeActivity(null),
    regionCacheClaims: [],
    idle: { lastClaimTime: Date.now(), wildForestClaimedMs: 0, gearCarryMs: 0 },
    log: ['Cinder Vale joined your academy.'],
    lastSaveTime: Date.now(),
  };
}

function legacyClearedStageIds(stageCleared) {
  const legacyLocationOrder = [
    ['1-1', 'forest-gate'],
    ['1-2', 'sprite-grove'],
    ['1-3', 'wolf-den'],
    ['1-4', 'ancient-roots'],
    ['1-5', 'deeper-woods'],
    ['1-6', 'heart-of-the-curse'],
    ['1-7', 'heart-of-the-curse'],
  ];
  const legacyIndex = legacyLocationOrder.findIndex(([id]) => id === stageCleared);
  if (legacyIndex < 0) return [];
  const completedLocations = new Set(legacyLocationOrder.slice(0, legacyIndex + 1).map(([, locationId]) => locationId));
  return STAGE_DEFINITIONS.filter((stage) => completedLocations.has(stage.locationId)).map((stage) => stage.id);
}

export function computeHeroStats(hero) {
  const classBase = CLASS_DEFAULTS[hero.heroClass] || CLASS_DEFAULTS.GUARDIAN;
  const { origin, rank } = getHeroRankProgress(hero);
  const originBonus = 1.08 ** RANK_ORDER.indexOf(origin);
  const originMultiplier = COMBATANT_RANKS[origin].multiplier;
  const rankMultiplier = COMBATANT_RANKS[rank].multiplier;
  const levelMultiplier = 1 + Math.max(0, hero.level - 1) * TRAINING_STAT_GROWTH;
  const hasTargetStats = hero.baseStats?.speed != null;
  const base = hasTargetStats ? hero.baseStats : classBase;
  const scale = (value) => {
    const normalized = hasTargetStats ? value / (originMultiplier * originBonus) : value;
    return Math.round(normalized * levelMultiplier * rankMultiplier * originBonus);
  };
  const gear = hero.equipmentBonuses || (hero.shieldEquipped ? { defense: FOREST_GATE_SHIELD.defense } : {});
  return {
    hp: scale(base.hp) + (gear.hp || 0),
    defense: scale(base.defense) + (gear.defense || 0),
    damage: scale(base.damage) + (gear.damage || 0),
    speed: base.speed + (gear.speed || 0),
    crit: base.crit,
    ...(gear.speed ? { equipmentSpeed: gear.speed } : {}),
    ...(gear.dodge ? { dodge: Math.min(25,gear.dodge) } : {}),
  };
}

export function combatPowerFromStats(stats) {
  return Math.floor(stats.hp * 0.45 + stats.defense * 2.1 + stats.damage * 4.5 + (stats.equipmentSpeed || 0)*3 + (stats.dodge || 0)*10);
}

function scaleStats(stats, multiplier = 1) {
  return {
    ...stats,
    hp: Math.max(1, Math.floor((stats.hp || 0) * multiplier)),
    defense: Math.max(1, Math.floor((stats.defense || 0) * multiplier)),
    damage: Math.max(1, Math.floor((stats.damage || 0) * multiplier)),
  };
}

function affinityMultiplier(attacker, target) {
  const advantage = AFFINITY_ADVANTAGES[attacker.affinity];
  if (!advantage) return 1;
  if (advantage.strongVs === target.affinity) return 1.3;
  if (advantage.weakVs === target.affinity) return 0.75;
  return 1;
}

function stagePower(stage) {
  return (stage?.enemies || []).reduce((sum, enemy) => {
    const stats = enemy.stats || {};
    return sum + combatPowerFromStats({
      hp: stats.hp || 0,
      defense: stats.defense || 0,
      damage: stats.damage || 0,
    });
  }, 0);
}

function encounterLevel(stage) {
  if (stage.enemyLevel != null) return stage.enemyLevel;

  // Generated encounters outside Forest Gate keep the level-4 Stage 6 power benchmark.
  const benchmark = getStageById('forest-gate-6');
  const benchmarkPower = stagePower(benchmark) / benchmark.enemies.length;
  const powerRatio = (stagePower(stage) / stage.enemies.length) / benchmarkPower;
  const benchmarkLevel = FOREST_GATE_STAGE_4_MIN_LEVEL;
  const enemyLevelGrowth = 0.08;
  const benchmarkGrowth = 1 + (benchmarkLevel - 1) * enemyLevelGrowth;
  const level = 1 + Math.round((powerRatio * benchmarkGrowth - 1) / enemyLevelGrowth);
  return Math.max(benchmarkLevel, level);
}

function pickWeighted(weights, random) {
  const entries = Object.entries(weights);
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = random() * total;
  for (const [key, weight] of entries) {
    roll -= weight;
    if (roll <= 0) return key;
  }
  return entries[0][0];
}

export class GameSession {
  constructor(options = {}) {
    this.storage = options.storage || globalThis.localStorage || createStorageFallback();
    this.random = options.random || Math.random;
    this.getBattlePosition = options.getBattlePosition;
    this.developerMode = false;
    this.saveData = this.load();
    this.battle = null;
  }

  load() {
    try {
      const raw = this.storage.getItem(STORAGE_KEY) || this.storage.getItem(LEGACY_STORAGE_KEY);
      if (!raw) return makeDefaultSave();
      const parsed = JSON.parse(raw);
      return this.normalizeSave(parsed);
    } catch {
      return makeDefaultSave();
    }
  }

  normalizeSave(data) {
    const fresh = makeDefaultSave();
    const incoming = data && typeof data === 'object' ? data : {};
    const incomingExpedition = incoming.expeditionProgress && typeof incoming.expeditionProgress === 'object'
      ? incoming.expeditionProgress
      : {};
    const migrations = Array.isArray(incoming.migrations) ? [...incoming.migrations] : [];
    let clearedStageIds = Array.isArray(incomingExpedition.clearedStageIds)
      ? incomingExpedition.clearedStageIds.filter((stageId) => Boolean(getStageById(stageId) && !getStageById(stageId).special))
      : [];

    if (!migrations.includes(EXPEDITION_MIGRATION_ID)) {
      if (clearedStageIds.length === 0) {
        clearedStageIds = legacyClearedStageIds(incoming.campaignProgress?.stageCleared);
      }
      migrations.push(EXPEDITION_MIGRATION_ID);
    }

    const clearedSet = new Set(clearedStageIds);
    const routeExpansionMigration = 'wild-forest-expanded-routes';
    const legacyHeartUnlocked = incomingExpedition.legacyHeartUnlocked || (
      !migrations.includes(routeExpansionMigration) &&
      [['forest-gate', 10], ['sprite-grove', 12], ['wolf-den', 6], ['ancient-roots', 7]].every(
        ([id, count]) => Array.from({ length: count }, (_, i) => clearedSet.has(`${id}-${i + 1}`)).every(Boolean)
      )
    );
    if (!migrations.includes(routeExpansionMigration)) migrations.push(routeExpansionMigration);
    const forestGateComplete = getStagesForLocation('forest-gate').every((stage) => clearedSet.has(stage.id));
    const heartComplete = getStagesForLocation('heart-of-the-curse').every((stage) => clearedSet.has(stage.id));
    const requestedLocationId = incomingExpedition.lastActiveLocationId || incomingExpedition.activeLocationId || 'forest-gate';
    const safeLocationId = getLocationById(requestedLocationId) ? requestedLocationId : 'forest-gate';

    const merged = {
      ...fresh,
      ...incoming,
      version: EXPEDITION_SAVE_VERSION,
      currencies: { ...fresh.currencies, ...(incoming.currencies || {}) },
      expeditionProgress: {
        ...fresh.expeditionProgress,
        ...incomingExpedition,
        chapterId: getChapterById(incomingExpedition.chapterId) ? incomingExpedition.chapterId : 'chapter-1',
        activeLocationId: safeLocationId,
        lastActiveLocationId: safeLocationId,
        clearedStageIds: Array.from(clearedSet),
        legacyHeartUnlocked: Boolean(legacyHeartUnlocked),
        chapterMapUnlocked: Boolean(incomingExpedition.chapterMapUnlocked || forestGateComplete),
        chapterSelectUnlocked: Boolean(incomingExpedition.chapterSelectUnlocked || heartComplete),
        pendingChapterMapReveal: Boolean(incomingExpedition.pendingChapterMapReveal),
        cosmetics: Array.isArray(incomingExpedition.cosmetics) ? incomingExpedition.cosmetics : [],
      },
      campaignProgress: { ...fresh.campaignProgress, ...(incoming.campaignProgress || {}) },
      migrations,
      summon: {
        ...fresh.summon,
        ...(incoming.summon || {}),
        pityCounters: { ...fresh.summon.pityCounters, ...(incoming.summon?.pityCounters || {}) },
      },
      idle: { ...fresh.idle, ...(incoming.idle || {}), wildForestClaimedMs: normalizedCatchupMs(incoming.idle?.wildForestClaimedMs), gearCarryMs: normalizeIdleGearMs(incoming.idle?.gearCarryMs) },
    };
    const allChapterStagesCleared = STAGE_DEFINITIONS.every((stage) => clearedSet.has(stage.id));
    const chapterCosmetic = CHAPTER_DEFINITIONS[0]?.completionCosmetic;
    if (allChapterStagesCleared && chapterCosmetic && !merged.expeditionProgress.cosmetics.includes(chapterCosmetic)) {
      merged.expeditionProgress.cosmetics.push(chapterCosmetic);
    }
    if (!Array.isArray(merged.heroes) || merged.heroes.length === 0) merged.heroes = fresh.heroes;
    merged.heroes = merged.heroes.map(normalizeHeroRecord).filter(Boolean);
    const savedScrolls = incoming.currencies?.[CURRENCY.LESSON_SCROLLS] ?? incoming.xpShards;
    merged.currencies[CURRENCY.LESSON_SCROLLS] = Number.isSafeInteger(savedScrolls) ? Math.max(0, savedScrolls) : 0;
    delete merged.xpShards;
    for (const hero of merged.heroes) {
      hero.xp = Number.isSafeInteger(hero.xp) ? Math.max(0, hero.xp) : 0;
    }
    if (clearedSet.has('forest-gate-3') && !migrations.includes(STAGE_3_TRAINING_REWARD_ID)) {
      merged.currencies[CURRENCY.LESSON_SCROLLS] += FOREST_GATE_STAGE_3_TRAINING_BONUS.xpShards;
      merged.currencies[CURRENCY.GOLD] += FOREST_GATE_STAGE_3_TRAINING_BONUS.gold;
      migrations.push(STAGE_3_TRAINING_REWARD_ID);
    }
    const savedShield = incoming.forestGateShield;
    const ownsShield = savedShield?.owned === true || clearedSet.has('forest-gate-3');
    const shieldHolder = ownsShield && merged.heroes.some((hero) => hero.id === savedShield?.heroId)
      ? savedShield.heroId : null;
    merged.forestGateShield = { owned: ownsShield, heroId: shieldHolder };
    for (const hero of merged.heroes) hero.shieldEquipped = hero.id === shieldHolder;
    merged.unlockedSystems = Array.isArray(merged.unlockedSystems) ? merged.unlockedSystems : [];
    merged.log = Array.isArray(merged.log) ? merged.log.slice(-8) : fresh.log;
    if (!migrations.includes(LAUNCH_BATTLE_MIGRATION_ID)) {
      const migrationGifts = [
        ['forest-gate-2', 'hero_yssa_driftborn', 'Yssa Driftborn joined your academy through the launch roster migration.'],
        ['forest-gate-5', 'hero_lumen_solis', 'Lumen Solis joined your academy through the launch roster migration.'],
      ];
      for (const [stageId, heroDefId, message] of migrationGifts) {
        if (!clearedSet.has(stageId) || merged.heroes.some((hero) => hero.heroDefId === heroDefId)) continue;
        const definition = getHeroDefinition(heroDefId);
        if (!definition) continue;
        merged.heroes.push(createHeroInstance(definition));
        merged.log.push(message);
      }
      if (clearedSet.has('forest-gate-10') && !merged.unlockedSystems.includes('BASIC_SUMMON')) {
        merged.unlockedSystems.push('BASIC_SUMMON');
      }
      migrations.push(LAUNCH_BATTLE_MIGRATION_ID);
    }
    const recruitsForNextStage = [];
    if (!migrations.includes(EARLY_ROSTER_MIGRATION_ID)) {
      for (const stage of getStagesForLocation('forest-gate')) {
        if (!clearedSet.has(stage.id)) continue;
        for (const milestone of stage.milestoneRewards || []) {
          if (milestone.type === 'unlockSystem' && !merged.unlockedSystems.includes(milestone.system)) {
            merged.unlockedSystems.push(milestone.system);
          }
          if (milestone.type !== 'giftHero' || merged.heroes.some((hero) => hero.heroDefId === milestone.heroDefId)) continue;
          const definition = getHeroDefinition(milestone.heroDefId);
          if (!definition) continue;
          const recruit = createHeroInstance(definition);
          merged.heroes.push(recruit);
          if (!clearedSet.has('forest-gate-3') || (stage.id === 'forest-gate-4' && !clearedSet.has('forest-gate-5'))) {
            recruitsForNextStage.push(recruit);
          }
          merged.log.push(milestone.hint);
        }
      }
      migrations.push(EARLY_ROSTER_MIGRATION_ID);
    }
    if (clearedSet.has('heart-of-the-curse-21')
      && !merged.heroes.some((hero) => hero.heroDefId === 'hero_archmage_eloris')) {
      const eloris = getHeroDefinition('hero_archmage_eloris');
      if (eloris) merged.heroes.push(createHeroInstance(eloris));
    }
    if (clearedSet.has('forest-gate-4')) {
      if (!merged.unlockedSystems.includes('BASIC_SUMMON')) merged.unlockedSystems.push('BASIC_SUMMON');
      const lumen = getHeroDefinition('hero_lumen_solis');
      if (lumen && !merged.heroes.some((hero) => hero.heroDefId === lumen.id)) {
        const recruit = createHeroInstance(lumen);
        merged.heroes.push(recruit);
        if (!clearedSet.has('forest-gate-5')) recruitsForNextStage.push(recruit);
      }
    } else {
      merged.unlockedSystems = merged.unlockedSystems.filter((system) => system !== 'BASIC_SUMMON');
    }
    if (!Array.isArray(merged.activeSquad)) merged.activeSquad = [];
    merged.activeSquad = this.normalizeActiveSquad(merged.activeSquad, merged.heroes);
    if (merged.activeSquad.length === 0 && !(Array.isArray(incoming.activeSquad) && incoming.activeSquad.length === 0)) {
      merged.activeSquad = this.normalizeActiveSquad(
        merged.heroes.slice(0, 5).map((hero) => ({ heroId: hero.id, row: hero.defaultRow || CLASS_DEFAULTS[hero.heroClass]?.row || 'FRONT' })),
        merged.heroes
      );
    }
    for (const recruit of recruitsForNextStage) {
      merged.activeSquad = this.normalizeActiveSquad(
        [...merged.activeSquad, { heroId: recruit.id, row: recruit.defaultRow }], merged.heroes
      );
    }
    merged.questClaims = Array.isArray(merged.questClaims) ? merged.questClaims : [];
    merged.recurringActivity = normalizeActivity(incoming.recurringActivity);
    merged.regionCacheClaims = Array.isArray(merged.regionCacheClaims) ? merged.regionCacheClaims : [];
    normalizeEquipment(merged,incoming.equipment);
    normalizeAcquisition(merged,incoming.equipmentAcquisition);
    merged.log = merged.log.slice(-8);
    return merged;
  }

  save() {
    this.saveData.lastSaveTime = Date.now();
    this.storage.setItem(STORAGE_KEY, JSON.stringify(this.saveData));
  }

  reset() {
    this.storage.removeItem(STORAGE_KEY);
    this.saveData = makeDefaultSave();
    this.battle = null;
    this.save();
  }

  addLog(message) {
    this.saveData.log.push(message);
    this.saveData.log = this.saveData.log.slice(-8);
  }

  get heroes() {
    return this.saveData.heroes;
  }

  get currencies() {
    return this.saveData.currencies;
  }

  getCurrencyBalance(currency) {
    return this.developerMode ? Infinity : (this.currencies[currency] || 0);
  }

  canAfford(currency, amount) {
    return this.getCurrencyBalance(currency) >= amount;
  }

  isUnlocked(system) {
    return this.saveData.unlockedSystems.includes(system);
  }

  unlock(system) {
    if (!system || this.isUnlocked(system)) return;
    this.saveData.unlockedSystems.push(system);
    this.addLog(`${system.replaceAll('_', ' ')} unlocked.`);
  }

  get expeditionProgress() {
    return this.saveData.expeditionProgress;
  }

  getClearedStageIds() {
    return new Set(this.expeditionProgress.clearedStageIds || []);
  }

  getLocationProgress(locationId) {
    const location = getLocationById(locationId);
    if (!location) return null;
    const stages = getStagesForLocation(locationId);
    const clearedSet = this.getClearedStageIds();
    const cleared = stages.filter((stage) => clearedSet.has(stage.id)).length;
    const total = stages.length;
    const complete = total > 0 && cleared >= total;
    const currentStage = stages.find((stage) => !clearedSet.has(stage.id)) || null;
    return {
      location,
      stages,
      total,
      cleared,
      percent: total ? Math.round((cleared / total) * 100) : 0,
      complete,
      unlocked: this.isLocationUnlocked(locationId),
      currentStageId: currentStage?.id || null,
      farmingUnlocked: cleared >= Math.min(total, location.farmingUnlockStage || total),
    };
  }

  isLocationUnlocked(locationId) {
    const location = getLocationById(locationId);
    if (!location) return false;
    if (this.developerMode) return true;
    const rule = location.unlockRule || { type: 'STARTER' };
    if (rule.type === 'STARTER') return true;
    const completion = (id) => {
      const stages = getStagesForLocation(id);
      const cleared = this.getClearedStageIds();
      const count = stages.filter((stage) => cleared.has(stage.id)).length;
      return { complete: stages.length > 0 && count >= stages.length, percent: stages.length ? Math.round((count / stages.length) * 100) : 0 };
    };
    if (rule.type === 'LOCATION_COMPLETE') return completion(rule.locationId).complete;
    if (rule.type === 'LOCATION_PERCENTAGES') {
      return (rule.requirements || []).every((requirement) => completion(requirement.locationId).percent >= requirement.percent);
    }
    if (rule.type === 'COMPLETED_LOCATION_COUNT') {
      const completed = LOCATION_DEFINITIONS.filter((item) => completion(item.id).complete).length;
      return completed >= (rule.count || 0);
    }
    if (rule.type === 'REQUIRED_LOCATIONS_COMPLETE') {
      if (location.id === 'heart-of-the-curse' && this.expeditionProgress.legacyHeartUnlocked) return true;
      return (rule.locationIds || []).every((id) => completion(id).complete);
    }
    return false;
  }

  getLocationList(chapterId = this.expeditionProgress.chapterId || 'chapter-1') {
    return getLocationsForChapter(chapterId).map((location) => ({
      ...location,
      ...this.getLocationProgress(location.id),
    }));
  }

  getActiveLocation() {
    const preferred = this.expeditionProgress.lastActiveLocationId || this.expeditionProgress.activeLocationId || 'forest-gate';
    if (this.isLocationUnlocked(preferred)) return getLocationById(preferred);
    return this.getLocationList().find((location) => location.unlocked)?.location || getLocationById('forest-gate');
  }

  setActiveLocation(locationId) {
    if (!this.isLocationUnlocked(locationId)) return false;
    this.expeditionProgress.activeLocationId = locationId;
    this.expeditionProgress.lastActiveLocationId = locationId;
    this.save();
    return true;
  }

  consumeChapterMapReveal() {
    const pending = Boolean(this.expeditionProgress.pendingChapterMapReveal);
    this.expeditionProgress.pendingChapterMapReveal = false;
    if (pending) this.save();
    return pending;
  }

  getCurrentStage(locationId = this.getActiveLocation()?.id) {
    const progress = this.getLocationProgress(locationId);
    if (!progress?.unlocked) return null;
    return getStageById(progress.currentStageId);
  }

  getLastClearedIndex() {
    const cleared = this.getClearedStageIds();
    return STAGE_DEFINITIONS.reduce((last, stage, index) => cleared.has(stage.id) ? Math.max(last, index) : last, -1);
  }

  isStageCleared(stageId) {
    return this.getClearedStageIds().has(stageId);
  }

  getStageEntryBlock(stageId) {
    if (this.developerMode) return null;
    if (stageId === 'forest-gate-4' && !this.getActiveHeroes().some((hero) => hero.level >= FOREST_GATE_STAGE_4_MIN_LEVEL)) return 'TRAIN';
    return null;
  }

  canBattleStage(stageId) {
    const stage = getStageById(stageId);
    if (!stage || !this.isLocationUnlocked(stage.locationId)) return false;
    if (stage.special) return this.getSpecialStatus(stage.locationId).canStart;
    if (this.developerMode) return true;
    const progress = this.getLocationProgress(stage.locationId);
    return progress?.currentStageId === stageId && !this.getStageEntryBlock(stageId);
  }

  getStageRewardPreview(stageId) {
    const stage = getStageById(stageId);
    if (!stage) return { firstClear: false, traineeXp: 0, lessonScrolls: 0, rewards: { gold: 0, xp: 0, crystals: 0, premiumCrystals: 0 }, milestoneRewards: [] };
    if(stage.special) return {firstClear:false,special:true,traineeXp:0,lessonScrolls:0,rewards:{},milestoneRewards:[]};
    const firstClear = !this.isStageCleared(stageId);
    const xpReward = (stage.rewards.xp || 0) + (stage.rewards.xpShards || 0);
    const traineeXp = stage.id === 'forest-gate-3' ? 540 : stage.id === 'forest-gate-2' ? 40 : Math.floor(xpReward / 4);
    const lessonScrolls = ['forest-gate-2', 'forest-gate-3'].includes(stage.id) ? 120 : xpReward - traineeXp;
    return {
      firstClear,
      traineeXp: firstClear ? traineeXp : 0,
      lessonScrolls: firstClear ? lessonScrolls : 0,
      rewards: firstClear ? stage.rewards : { gold: 0, xp: 0, crystals: 0, premiumCrystals: 0 },
      milestoneRewards: firstClear ? (stage.milestoneRewards || []) : [],
      equipmentReward: firstClear ? fixedEquipmentReward(stage,this.getClearedStageIds()) : {items:[],materials:0},
    };
  }

  getFarmingStatus(locationId,now) { return farmingStatus(this,locationId,now); }
  startFarming(locationId,now) { return startFarming(this,locationId,now); }
  claimFarming(now) { return claimFarming(this,now); }
  getSpecialStatus(locationId,now) { return specialStatus(this,locationId,now); }

  isWildForestComplete() {
    return WILD_FOREST_LOCATION_IDS.every(id => this.getLocationProgress(id)?.complete);
  }

  getCampaignEnemyScale(stage) {
    if(!stage||stage.special||!WILD_FOREST_LOCATION_IDS.includes(stage.locationId)) return 1;
    let outside=0, partial=0;
    for (const id of WILD_FOREST_LOCATION_IDS) {
      if(id===stage.locationId)continue;
      const p=this.getLocationProgress(id);
      outside+=p?.cleared||0;
      if(p&&!p.complete)partial+=p.cleared;
    }
    return Math.max(.5,campaignDepthScale(stage,outside)+campaignPartialScale(stage,partial));
  }

  getBalancedCampaignStage(stage) {
    const scale = this.getCampaignEnemyScale(stage);
    if (scale === 1) return stage;
    const enemies = stage.enemies.map(enemy => ({ ...enemy, stats: { ...enemy.stats, ...Object.fromEntries(['hp','damage','defense'].map(key => [key, Math.round(enemy.stats[key] * scale)])) } }));
    return { ...stage, enemies, recommendedPower: stagePower({ enemies }) };
  }

  getIdleRewardRates() {
    const depth = Math.max(1, this.getClearedStageCount() + 1);
    const complete = this.isWildForestComplete();
    const claimed = normalizedCatchupMs(this.saveData.idle.wildForestClaimedMs);
    const baseXp = (60 + depth * 24) * (this.isLocationUnlocked('heart-of-the-curse') ? IDLE_SCROLL_MULTIPLIER : 1);
    return {
      goldPerHour: 110 + depth * 38,
      xpPerHour: campaignLessonRate(baseXp, complete, claimed),
      catchupActive: !complete && claimed >= CATCHUP_AFTER_MS,
      catchupRemainingMs: complete ? 0 : CATCHUP_AFTER_MS - claimed,
      catchupMultiplier: CATCHUP_LESSON_MULTIPLIER,
      wildForestComplete: complete,
      crystalsPerInterval: 12 + Math.floor(depth / 5) * 2,
      intervalMs: IDLE_CRYSTAL_INTERVAL_MS,
      capMs: IDLE_REWARD_CAP_MS,
      stageDepth: depth,
    };
  }

  getIdleRewardPreview(now = Date.now()) {
    const idle = this.saveData.idle || {};
    const rates = this.getIdleRewardRates();
    const elapsedMs = clamp(Math.max(0, now - (idle.lastClaimTime || now)), 0, rates.capMs);
    const hours = elapsedMs / (60 * 60 * 1000);
    const fullCrystalIntervals = Math.floor(elapsedMs / rates.intervalMs);
    return {
      elapsedMs,
      capMs: rates.capMs,
      capped: elapsedMs >= rates.capMs,
      hours,
      rates,
      equipmentPreview: idleGearPreview(this, elapsedMs),
      rewards: {
        gold: Math.floor(rates.goldPerHour * hours),
        xp: Math.floor(rates.xpPerHour * hours),
        crystals: fullCrystalIntervals * rates.crystalsPerInterval,
      },
    };
  }

  claimIdleRewards(now = Date.now()) {
    const preview = this.getIdleRewardPreview(now);
    const rewards = preview.rewards;
    const total = (rewards.gold || 0) + (rewards.xp || 0) + (rewards.crystals || 0);
    // Never move the claim clock backwards or count the same elapsed interval twice.
    if (!Number.isSafeInteger(now) || now <= (this.saveData.idle.lastClaimTime || 0)) {
      return { ok: false, message: 'No idle rewards ready yet.', rewards: { gold: 0, xp: 0, crystals: 0 } };
    }
    if (total <= 0) {
      this.save();
      return { ok: false, message: 'No idle rewards ready yet.', rewards };
    }
    this.saveData.idle.lastClaimTime = now;
    if (!preview.rates.wildForestComplete) {
      this.saveData.idle.wildForestClaimedMs = normalizedCatchupMs(normalizedCatchupMs(this.saveData.idle.wildForestClaimedMs) + Math.floor(preview.elapsedMs));
    }
    this.addCurrency(CURRENCY.GOLD, rewards.gold || 0);
    this.addCurrency(CURRENCY.CRYSTALS, rewards.crystals || 0);
    this.addLessonScrolls(rewards.xp || 0);
    const equipmentReward=claimIdleGear(this,preview.equipmentPreview);
    recordActivity(this,'idleMs',Math.floor(preview.elapsedMs),now);
    if(equipmentReward.items.length||equipmentReward.materials)this.addLog('Passive equipment: '+rewardSummary(equipmentReward));
    this.addLog(`Claimed idle tribute: +${rewards.gold} gold, +${rewards.xp} Lesson Scrolls${rewards.crystals ? `, +${rewards.crystals} crystals` : ''}.`);
    this.save();
    return { ok: true, message: 'Idle rewards claimed.', rewards, equipmentReward };
  }

  getRosterPower() {
    const synergy = this.getSquadSynergy();
    return this.getActiveHeroes().reduce((sum, hero) => sum + combatPowerFromStats(scaleStats(computeHeroStats(hero), synergy.statMultiplier)), 0);
  }

  getSquadSynergy() {
    const active = this.getActiveHeroes();
    const counts = active.reduce((map, hero) => {
      map[hero.affinity] = (map[hero.affinity] || 0) + 1;
      return map;
    }, {});
    const values = Object.values(counts);
    const uniqueCount = values.length;
    const largestCount = values.length ? Math.max(...values) : 0;
    let baseBonus = 0;
    let title = 'Scattered Oaths';
    let detail = 'Too many lone affinities to awaken a major court blessing.';

    if (largestCount >= 5) {
      baseBonus = 24;
      title = 'Sovereign Court';
      detail = 'Five champions of one affinity bind the whole warband into a single court.';
    } else if (largestCount === 4) {
      baseBonus = 18;
      title = 'Dominant Court';
      detail = 'Four heroes of one affinity seize control of the battle rhythm.';
    } else if (largestCount === 3) {
      baseBonus = 12;
      title = 'Triune Court';
      detail = 'Three aligned affinities create a strong offensive bond.';
    } else if (uniqueCount >= 3) {
      baseBonus = 6;
      title = 'Arcane Triad';
      detail = 'Flame, Frost, and Arcane form a balanced academy resonance.';
    }

    const bonusPct = baseBonus;
    const notes = [];
    if (baseBonus) notes.push(`+${baseBonus}% court blessing`);
    if (!notes.length) notes.push('No active blessing');

    return {
      counts,
      uniqueCount,
      largestCount,
      title,
      detail,
      bonusPct,
      summary: notes.join(' / '),
      statMultiplier: 1 + bonusPct / 100,
    };
  }

  getCampaignSummary(chapterId = this.expeditionProgress.chapterId || 'chapter-1') {
    const chapter = getChapterById(chapterId) || CHAPTER_DEFINITIONS[0];
    const locations = this.getLocationList(chapter.id);
    const total = locations.reduce((sum, item) => sum + item.total, 0);
    const cleared = locations.reduce((sum, item) => sum + item.cleared, 0);
    const requiredComplete = (chapter.requiredLocationIds || []).every((id) => this.getLocationProgress(id)?.complete);
    const fullComplete = locations.every((item) => item.complete);
    return {
      chapterId: chapter.id,
      region: chapter.chapter,
      name: chapter.name,
      total,
      cleared,
      percent: total ? Math.round((cleared / total) * 100) : 0,
      requiredComplete,
      fullComplete,
      chapterMapUnlocked: this.developerMode || Boolean(this.expeditionProgress.chapterMapUnlocked),
      chapterSelectUnlocked: this.developerMode || Boolean(this.expeditionProgress.chapterSelectUnlocked),
      activeLocationId: this.getActiveLocation()?.id || 'forest-gate',
      nextUnlock: this.expeditionProgress.chapterSelectUnlocked ? 'CHAPTER_TWO' : null,
      presentation: getRegionPresentation(chapter.chapter),
    };
  }

  getRegionCacheList() {
    return [];
  }

  claimRegionCache() {
    return { ok: false, message: 'Location milestone caches were retired. First-clear stage rewards are granted automatically.' };
  }

  getClearedStageCount() {
    return this.getClearedStageIds().size;
  }

  getActivityBoard(period, now) { return activityBoard(this, period, now); }
  visitActivityBoard(now) { if(recordActivity(this,'visit',1,now))this.save(); }
  claimActivityChest(period, threshold, key, now) { return claimActivityChest(this,period,threshold,key,now); }

  getQuestProgress(quest) {
    if (quest.metric === 'CLEAR_STAGES') return this.getClearedStageCount();
    if (quest.metric === 'OWN_HEROES') return this.heroes.length;
    if (quest.metric === 'ROSTER_POWER') return this.getRosterPower();
    if (quest.metric === 'CLEAR_REGION') return this.expeditionProgress.chapterSelectUnlocked ? 1 : 0;
    return 0;
  }

  getQuestList() {
    return QUEST_DEFINITIONS.map((quest) => {
      const progress = this.getQuestProgress(quest);
      const claimed = this.saveData.questClaims.includes(quest.id);
      return {
        ...quest,
        progress,
        percent: Math.min(100, Math.floor((progress / Math.max(1, quest.target)) * 100)),
        complete: progress >= quest.target,
        claimed,
      };
    });
  }

  claimQuest(questId) {
    const quest = this.getQuestList().find((item) => item.id === questId);
    if (!quest) return { ok: false, message: 'Quest not found.' };
    if (quest.claimed) return { ok: false, message: 'Quest already claimed.' };
    if (!quest.complete) return { ok: false, message: 'Quest is not complete yet.' };
    const rewards = quest.rewards || {};
    this.addCurrency(CURRENCY.GOLD, rewards.gold || 0);
    this.addCurrency(CURRENCY.CRYSTALS, rewards.crystals || 0);
    this.addCurrency(CURRENCY.PREMIUM_CRYSTALS, rewards.premiumCrystals || 0);
    this.addCurrency(CURRENCY.FRAGMENTS, rewards.awakeningShards || 0);
    this.saveData.questClaims.push(quest.id);
    this.addLog(`Quest complete: ${quest.title}.`);
    this.save();
    return { ok: true, message: 'Quest reward claimed.', rewards };
  }

  getStageThreat(stageId) {
    const stage = getStageById(stageId);
    if (!stage) return { label: 'UNKNOWN', ratio: 0, recommendedPower: 0, enemyPower: 0 };
    const rosterPower = this.getRosterPower();
    const balanced = this.getBalancedCampaignStage(stage);
    const recommendedPower = balanced.recommendedPower || stagePower(balanced);
    const ratio = rosterPower / Math.max(1, recommendedPower);
    const label = ratio >= 1.35 ? 'EASY' : ratio >= 0.96 ? 'FAIR' : ratio >= 0.72 ? 'HARD' : 'DEADLY';
    return { label, ratio, recommendedPower, enemyPower: stagePower(balanced) };
  }

  getHero(heroId) {
    return this.heroes.find((hero) => hero.id === heroId) || null;
  }

  getActiveHeroes() {
    return this.saveData.activeSquad
      .map((entry) => ({ entry, hero: this.getHero(entry.heroId) }))
      .filter(({ hero }) => hero)
      .slice(0, 5)
      .map(({ entry, hero }) => ({ ...hero, row: entry.row || hero.defaultRow || CLASS_DEFAULTS[hero.heroClass]?.row || 'FRONT', formationSlot: entry.slotIndex }));
  }

  normalizeActiveSquad(entries, heroes = this.heroes) {
    const knownHeroes = new Map(heroes.map((hero) => [hero.id, hero]));
    const counts = { FRONT: 0, BACK: 0, MIDDLE: 0 };
    const used = new Set();
    const normalized = [];
    for (const entry of entries || []) {
      const heroId = typeof entry === 'string' ? entry : entry?.heroId;
      const hero = knownHeroes.get(heroId);
      if (!hero || used.has(heroId) || normalized.length >= 5) continue;
      const preferredRow = Object.hasOwn(FORMATION_LIMITS, entry?.row)
        ? entry.row
        : hero.defaultRow || CLASS_DEFAULTS[hero.heroClass]?.row || 'FRONT';
      const row = [preferredRow, ...Object.keys(FORMATION_LIMITS)]
        .find((candidate) => counts[candidate] < FORMATION_LIMITS[candidate]);
      if (!row) continue;
      counts[row] += 1;
      used.add(heroId);
      normalized.push({ heroId, row, slotIndex: Number.isInteger(entry?.slotIndex) ? entry.slotIndex : null });
    }
    for (const row of Object.keys(FORMATION_LIMITS)) {
      const members = normalized.filter((entry) => entry.row === row);
      const preferred = row === 'FRONT' ? [0, 1]
        : members.length === 1 ? [1] : members.length === 2 ? [0, 2] : [0, 1, 2];
      const occupied = new Set();
      for (const entry of members) {
        if (entry.slotIndex == null || entry.slotIndex < 0 || entry.slotIndex >= FORMATION_LIMITS[row] || occupied.has(entry.slotIndex)) entry.slotIndex = null;
        else occupied.add(entry.slotIndex);
      }
      for (const entry of members) {
        if (entry.slotIndex != null) continue;
        entry.slotIndex = [...preferred, ...Array.from({ length: FORMATION_LIMITS[row] }, (_, i) => i)]
          .find((index) => !occupied.has(index));
        occupied.add(entry.slotIndex);
      }
    }
    return normalized;
  }

  getFormationRows() {
    const active = this.getActiveHeroes();
    return Object.fromEntries(Object.keys(FORMATION_LIMITS).map((row) => [
      row,
      active.filter((hero) => hero.row === row).sort((a, b) => a.formationSlot - b.formationSlot),
    ]));
  }

  getFormationCounts() {
    const rows = this.getFormationRows();
    return {
      ...Object.fromEntries(Object.entries(rows).map(([row, heroes]) => [row, heroes.length])),
      total: Object.values(rows).reduce((total, heroes) => total + heroes.length, 0),
      limits: FORMATION_LIMITS,
    };
  }

  chooseFormationRow(hero, preferredRow = hero.defaultRow || CLASS_DEFAULTS[hero.heroClass]?.row || 'FRONT') {
    const counts = this.getFormationCounts();
    return [preferredRow, ...Object.keys(FORMATION_LIMITS)]
      .find((row) => counts[row] < FORMATION_LIMITS[row]) ?? null;
  }

  toggleSquad(heroId) {
    const existingIndex = this.saveData.activeSquad.findIndex((entry) => entry.heroId === heroId);
    if (existingIndex >= 0) {
      if (this.saveData.activeSquad.length > 1) this.saveData.activeSquad.splice(existingIndex, 1);
      this.save();
      return;
    }
    if (this.saveData.activeSquad.length >= 5) return;
    const hero = this.getHero(heroId);
    if (!hero) return;
    const row = this.chooseFormationRow(hero);
    if (!row) return;
    this.saveData.activeSquad = this.normalizeActiveSquad([...this.saveData.activeSquad, { heroId, row }]);
    this.save();
  }

  removeHeroFromFormation(heroId) {
    const index = this.saveData.activeSquad.findIndex((entry) => entry.heroId === heroId);
    if (index < 0) return false;
    this.saveData.activeSquad.splice(index, 1);
    this.save();
    return true;
  }

  placeHeroInFormation(heroId, row, slotIndex) {
    if (!this.getHero(heroId) || !Object.hasOwn(FORMATION_LIMITS, row)) return false;
    const limit = FORMATION_LIMITS[row];
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= limit) return false;
    const squad = this.normalizeActiveSquad(this.saveData.activeSquad).map((entry) => ({ ...entry }));
    const source = squad.find((entry) => entry.heroId === heroId);
    const destination = squad.find((entry) => entry.row === row && entry.slotIndex === slotIndex);
    if (source && source.heroId === destination?.heroId) return true;
    if (!source && squad.length >= 5 && !destination) return false;
    // Swapping preserves the squad size and keeps each position unique.
    if (destination && source) {
      destination.row = source.row;
      destination.slotIndex = source.slotIndex;
    }
    if (source) { source.row = row; source.slotIndex = slotIndex; }
    else if (destination) {
      squad.splice(squad.indexOf(destination), 1);
      squad.push({ heroId, row, slotIndex });
    } else squad.push({ heroId, row, slotIndex });
    this.saveData.activeSquad = this.normalizeActiveSquad(squad);
    this.save();
    return true;
  }

  setHeroRow(heroId, row) {
    if (!Object.hasOwn(FORMATION_LIMITS, row)) return false;
    const entry = this.saveData.activeSquad.find((item) => item.heroId === heroId);
    if (!entry) return false;
    const counts = this.getFormationCounts();
    if (entry.row === row) return true;
    if (counts[row] >= FORMATION_LIMITS[row]) return false;
    entry.row = row;
    entry.slotIndex = null;
    this.saveData.activeSquad = this.normalizeActiveSquad(this.saveData.activeSquad);
    this.save();
    return true;
  }

  spend(currency, amount) {
    if (!this.canAfford(currency, amount)) return false;
    if (!this.developerMode) this.currencies[currency] -= amount;
    return true;
  }

  addCurrency(currency, amount) {
    this.currencies[currency] = (this.currencies[currency] || 0) + amount;
  }

  addLessonScrolls(amount) {
    this.addCurrency(CURRENCY.LESSON_SCROLLS, amount);
  }

  xpThreshold(hero) {
    return FIRST_LEVEL_XP + (hero.level - 1) * 70;
  }

  lessonScrollCost(hero) {
    return Math.max(0, this.xpThreshold(hero) - hero.xp);
  }

  get lessonScrolls() {
    return this.currencies[CURRENCY.LESSON_SCROLLS];
  }

  getForgeStatus(){return forgeStatus(this);}
  getForgeRecipe(type,slot,rarity){return forgeRecipe(this,type,slot,rarity);}
  upgradeForge(){return upgradeForge(this);}
  craftForge(type,slot,rarity){return craftForge(this,type,slot,rarity);}

  equipmentAction(action,id,heroId) {
    const result=equipmentAction(this,action,id,heroId);
    if(result.ok&&action==='upgrade'&&recordActivity(this,'upgrades'))this.save();
    return result;
  }

  toggleForestGateShield(heroId) {
    const item=this.saveData.equipment.items.find(entry=>entry.id===LEGACY_SHIELD_ID);
    if(!item || !this.getHero(heroId)) return {ok:false,message:'Shield unavailable.'};
    // Compatibility adapter for existing calls; transfers only to compatible classes.
    if(item.heroId && item.heroId!==heroId) {
      const hero=this.getHero(heroId);
      if(!canEquip(hero,item)) return {ok:false,message:'Incompatible combatant class.'};
      const prior=item.heroId;
      item.heroId=null;
      const result=this.equipmentAction('equip',item.id,heroId);
      if(!result.ok) item.heroId=prior;
      return result;
    }
    return this.equipmentAction(item.heroId===heroId?'unequip':'equip',item.id,heroId);
  }

  canLevelUp(hero) {
    return hero.level < getHeroRankProgress(hero).levelCap
      && this.canAfford(CURRENCY.LESSON_SCROLLS, this.lessonScrollCost(hero));
  }

  levelUp(heroId) {
    const hero = this.getHero(heroId);
    if (!hero) return { ok: false, message: 'Combatant not found.' };
    if (hero.level >= getHeroRankProgress(hero).levelCap) return { ok: false, message: 'Current rank level cap reached.' };
    const scrollCost = this.lessonScrollCost(hero);
    if (!this.spend(CURRENCY.LESSON_SCROLLS, scrollCost)) return { ok: false, message: 'Not enough Lesson Scrolls.' };
    hero.xp = Math.max(0, hero.xp - this.xpThreshold(hero));
    hero.level += 1;
    recordActivity(this,'levels');
    this.addLog(`${hero.name} reached level ${hero.level}.`);
    this.save();
    const unlock = hero.level === TRAINEE_SKILL_UNLOCK_LEVEL && hero.skillAbility?.id;
    const message = unlock ? `${hero.name} unlocked ${unlock}.` : `${hero.name} leveled up.`;
    return { ok: true, message };
  }

  promoteHero(heroId) {
    const hero = this.getHero(heroId);
    if (!hero) return { ok: false, message: 'Combatant not found.' };
    const progress = getHeroRankProgress(hero);
    if (!progress.next) return { ok: false, message: 'Maximum rank reached.' };
    if (hero.level < progress.levelCap) return { ok: false, message: `Reach level ${progress.levelCap} first.` };
    if (!this.spend(CURRENCY.FRAGMENTS, progress.fragmentCost)) {
      return { ok: false, message: 'Not enough Fragments.' };
    }
    hero.trainingRank = progress.next;
    this.save();
    return { ok: true, message: `${hero.name} reached ${progress.next}.` };
  }

  addHeroFromDefinition(definition, rarity = definition.rarity) {
    const existing = this.heroes.find((hero) => hero.heroDefId === definition.id);
    if (existing) {
      const shards = SHARD_VALUES[rarity] || 1;
      this.addCurrency(CURRENCY.FRAGMENTS, shards);
      return { hero: existing, isNew: false, shards };
    }
    const hero = createHeroInstance(definition);
    this.heroes.push(hero);
    if (this.saveData.activeSquad.length < 5) {
      const row = this.chooseFormationRow(hero);
      if (row) this.saveData.activeSquad.push({ heroId: hero.id, row });
    }
    return { hero, isNew: true, shards: 0 };
  }

  applyMilestone(milestone) {
    if (milestone.type === 'unlockSystem') {
      this.unlock(milestone.system);
    }
    if (milestone.type === 'giftShield') {
      this.saveData.forestGateShield.owned = true;
      grantLegacyShield(this.saveData);
      syncEquipment(this.saveData);
    }
    if (milestone.type === 'giftHero' && !this.heroes.some((hero) => hero.heroDefId === milestone.heroDefId)) {
      const definition = getHeroDefinition(milestone.heroDefId);
      if (definition) {
        const result = this.addHeroFromDefinition(definition);
        if (result.isNew) this.addLog(milestone.hint);
      }
    }
  }

  makePlayerCombatants(stage = null) {
    const synergy = this.getSquadSynergy();
    return this.getActiveHeroes().map((hero) => {
      const stats = scaleStats(computeHeroStats(hero), synergy.statMultiplier);
      const attackInterval = Math.round(DEFAULT_ATTACK_INTERVAL * 100 / stats.speed);
      // Presentation trial: keep trainees alive across the longer encounters.
      if (stage) stats.hp = Math.floor(stats.hp * 1.5);
      return {
        id: hero.id,
        heroId: hero.id,
        heroDefId: hero.heroDefId,
        name: hero.name,
        level: hero.level,
        heroClass: hero.heroClass,
        affinity: hero.affinity,
        rarity: hero.rarity,
        trainingRank: getHeroRankProgress(hero).rank,
        row: hero.row === 'MIDDLE' ? 'BACK' : hero.row,
        ...(hero.row === 'MIDDLE' ? { formationColumn: 'MIDDLE' } : {}),
        formationSlot: hero.formationSlot,
        side: 'player',
        attackInterval,
        nextActionAt: attackInterval,
        stats,
        maxHp: stats.hp,
        hp: stats.hp,
        barrier: 0,
        guardActions: 0,
        burnActions: 0,
        burnDamage: 0,
        chillActions: 0,
        stunActions: 0,
        normalActionCount: 0,
        ultimateCharge: 0,
        basicAbility: hero.basicAbility,
        skillAbility: hero.skillAbility,
        ultimateAbility: hero.ultimateAbility,
        ultimateName: hero.ultimateAbilityId,
      };
    });
  }

  makeEnemyCombatants(stage) {
    stage = this.getBalancedCampaignStage(stage);
    const defaultLevel = stage.enemies.some((enemy) => enemy.level == null) ? encounterLevel(stage) : null;
    return stage.enemies.map((enemy) => ({
      id: enemy.id,
      name: enemy.name,
      level: enemy.level ?? defaultLevel,
      heroClass: enemy.heroClass,
      affinity: enemy.affinity,
      rarity: enemy.trainingRank || enemy.rarity || 'COMMON',
      trainingRank: enemy.trainingRank || enemy.rarity || 'COMMON',
      originRarity: enemy.originRarity || enemy.rarity || 'COMMON',
      row: enemy.row,
      formationSlot: enemy.formationSlot,
      side: 'enemy',
      attackInterval: enemy.attackInterval ?? DEFAULT_ATTACK_INTERVAL,
      nextActionAt: enemy.attackInterval ?? DEFAULT_ATTACK_INTERVAL,
      isBoss: stage.encounterType === 'BOSS' && enemy.name === stage.name,
      stats: enemy.stats,
      maxHp: enemy.stats.hp,
      hp: enemy.stats.hp,
      barrier: 0,
      guardActions: 0,
      burnActions: 0,
      burnDamage: 0,
      chillActions: 0,
      stunActions: 0,
      normalActionCount: 0,
      ultimateCharge: 0,
      basicAbility: enemy.basicAbility,
      skillAbility: enemy.skillAbility,
      ultimateAbility: enemy.ultimateAbility,
      ultimateName: enemy.ultimateAbility?.id || `${enemy.name} Surge`,
    }));
  }

  beginBattle(stageId = this.getCurrentStage()?.id) {
    const stage = getStageById(stageId);
    if (!stage || !this.canBattleStage(stage.id) || this.getActiveHeroes().length === 0) return null;
    const enemies = this.makeEnemyCombatants(stage);
    const guardian = stage.briarWard && enemies.find((enemy) => enemy.name === 'Briar Guard');
    this.battle = {
      stageId: stage.id,
      basicAttackLesson: stage.basicAttackLesson,
      tick: 0,
      actionTime: 0,
      result: null,
      collected: false,
      rewardReceipt: null,
      player: this.makePlayerCombatants(stage),
      enemies,
      briarWard: guardian ? { ...stage.briarWard, guardianId: guardian.id, remaining: stage.briarWard.seals, contributors: [], fired: false } : null,
      log: [`Battle started: ${stage.id} ${stage.name}`],
      events: [],
      eventSequence: 0,
      presentationActionKind: null,
      lastHitId: null,
      lastActorId: null,
      lastTargetId: null,
      lastAction: null,
    };
    return this.battle;
  }

  recordBattleEvent(event) {
    if (!this.battle) return;
    this.battle.eventSequence = (this.battle.eventSequence || 0) + 1;
    const actionKind = event.actionKind
      || (event.type === 'skill' || event.type === 'ultimate' ? event.type
        : this.battle.presentationActionKind === 'passive' ? 'skill' : this.battle.presentationActionKind);
    const stamped = {
      eventId: this.battle.eventSequence,
      turn: this.battle.tick,
      ...event,
      ...(actionKind ? { actionKind } : {}),
    };
    this.battle.events.push(stamped);
    this.battle.events = this.battle.events.slice(-BATTLE_EVENT_HISTORY_LIMIT);
    this.battle.lastAction = stamped;
    if (!['Burn', 'Venom'].includes(event.abilityName) && event.type !== 'status') {
      if (event.actorId) this.battle.lastActorId = event.actorId;
      if (event.type === 'damage' && event.actorId && event.targetId) {
        this.battle.lastTargetId = event.primaryTargetId ?? event.targetId;
      }
    }
  }

  getLiving(side) {
    const list = side === 'player' ? this.battle?.player : this.battle?.enemies;
    return (list || []).filter((combatant) => combatant.hp > 0);
  }

  chooseTarget(targets) {
    const front = targets.filter((target) => target.row === 'FRONT');
    const guarded = front.filter((target) => target.guardActions > 0);
    const pool = guarded.length ? guarded : front.length ? front : targets;
    return pool[Math.floor(this.random() * pool.length)] || null;
  }

  chooseRearLaneTarget(attacker, targets) {
    const player = attacker.side === 'player';
    const allies = player ? this.battle?.player : this.battle?.enemies;
    const opponents = player ? this.battle?.enemies : this.battle?.player;
    const laneGroup = attacker.formationColumn === 'MIDDLE'
      ? [attacker] : (allies || []).filter((unit) => unit.formationColumn !== 'MIDDLE');
    const origin = getBattleBacklineSlots(laneGroup).find(({ unit }) => unit.id === attacker.id);
    if (!origin) return null;
    // Use the original lineup so knockouts never move the remaining lanes.
    const front = getBattleFrontlineSlots(opponents || [], player ? 'enemy' : 'player')
      .filter(({ unit, slotIndex }) => slotIndex != null && targets.includes(unit));
    const guards = front.filter(({ unit }) => unit.guardActions > 0);
    const candidates = guards.length ? guards : front;
    return candidates.reduce((nearest, entry) => {
      if (!nearest || Math.abs(entry.formationY - origin.formationY) < Math.abs(nearest.formationY - origin.formationY)) return entry;
      return nearest;
    }, null)?.unit;
  }

  chooseNearestTarget(attacker, targets) {
    const origin = this.getBattlePosition?.(this.battle, attacker.id);
    if (!origin) return null;
    let nearest = null;
    let nearestDistance = Infinity;
    for (const target of targets) {
      const position = this.getBattlePosition(this.battle, target.id);
      if (!position) continue;
      const distance = Math.hypot(origin.x - position.x, origin.y - position.y);
      if (distance < nearestDistance) {
        nearest = target;
        nearestDistance = distance;
      }
    }
    return nearest;
  }

  chooseAttackTarget(attacker, targets) {
    const lockedTarget = targets.find((unit) => unit.id === attacker.attackTargetId);
    const replacingAfterFrontFalls = attacker.side === 'enemy' && attacker.attackTargetId && !lockedTarget
      && targets.length > 1 && targets.every((unit) => unit.row !== 'FRONT');
    const target = lockedTarget
      || (replacingAfterFrontFalls ? this.chooseNearestTarget(attacker, targets) : null)
      || (attacker.row === 'BACK' ? this.chooseRearLaneTarget(attacker, targets) : null)
      || (targets.length ? this.chooseTarget(targets) : null);
    attacker.attackTargetId = target?.id;
    return target;
  }

  lockBattleOpeningTargets() {
    if (!this.battle || this.battle.result || this.battle.openingTargetsLocked) return;
    const players = this.getLiving('player');
    const enemies = this.getLiving('enemy');
    const orderedFront = (units, side) => getBattleFrontlineSlots(units, side)
      .filter((entry) => entry.slotIndex != null)
      .sort((a, b) => a.formationY - b.formationY);
    const playerFront = orderedFront(players, 'player');
    const enemyFront = orderedFront(enemies, 'enemy');
    // Use lane matchups in full battles. The opening basic-attack lessons keep their authored targeting.
    if (!this.battle.basicAttackLesson && playerFront.length >= 2 && enemyFront.length >= 2) {
      for (const [attackers, defenders] of [[playerFront, enemyFront], [enemyFront, playerFront]]) {
        attackers.forEach(({ unit, formationY }, index) => {
          const target = index === 0 ? defenders[0]
            : index === attackers.length - 1 ? defenders.at(-1)
              : defenders.reduce((nearest, entry) => Math.abs(entry.formationY - formationY) < Math.abs(nearest.formationY - formationY)
                ? entry : nearest);
          if (!unit.attackTargetId) unit.attackTargetId = target.unit.id;
        });
      }
    }
    for (const player of players) this.chooseAttackTarget(player, enemies);
    for (const enemy of enemies) this.chooseAttackTarget(enemy, players);
    this.battle.openingTargetsLocked = true;
  }

  lowestHealthTarget(targets, row = null) {
    const living = targets.filter((target) => target.hp > 0 && (!row || target.row === row));
    return living.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.hp - b.hp)[0] || null;
  }

  calculateDamage(attacker, target, power = 1) {
    if (target.stats.dodge > 0 && this.random()*100 < target.stats.dodge) return 0;
    const raw = attacker.stats.damage * power * (1 + this.random() * 0.18);
    const critical = attacker.stats.crit > 0 && this.random() * 100 < attacker.stats.crit;
    const reduced = raw * (critical ? CRITICAL_HIT_MULTIPLIER : 1) * (1 - target.stats.defense / (target.stats.defense + 500));
    return Math.max(1, Math.floor(reduced * affinityMultiplier(attacker, target)));
  }

  expireTemporaryBarrier(unit) {
    if (!unit.temporaryBarriers?.length) return;
    const now = this.battle.actionTime ?? 0;
    unit.temporaryBarriers = unit.temporaryBarriers.filter(({ expiresAt, amount }) => {
      if (expiresAt > now && amount > 0) return true;
      unit.barrier = Math.max(0, unit.barrier - amount);
      return false;
    });
  }

  hit(attacker, target, amount, abilityName = null, primaryTargetId = null, actionKind = null) {
    this.expireTemporaryBarrier(target);
    const previousHp = target.hp;
    if (amount === 0) {
      this.battle.log.push(target.name + ' dodged.');
      this.battle.log = this.battle.log.slice(-5);
      return 0;
    }
    const barrierAbsorbed = Math.min(target.barrier || 0, amount);
    target.barrier = Math.max(0, (target.barrier || 0) - barrierAbsorbed);
    let temporaryAbsorption = barrierAbsorbed;
    for (const barrier of target.temporaryBarriers || []) {
      const used = Math.min(barrier.amount, temporaryAbsorption);
      barrier.amount -= used;
      temporaryAbsorption -= used;
    }
    const ward = this.battle.briarWard;
    const wardAbsorbed = ward?.remaining > 0 && ward.guardianId === target.id
      ? Math.max(0, amount - barrierAbsorbed - Math.max(0, target.hp - 1)) : 0;
    const absorbed = barrierAbsorbed + wardAbsorbed;
    const healthDamage = Math.max(0, amount - absorbed);
    target.hp = Math.max(0, target.hp - healthDamage);
    const retargets = [];
    if (target.hp === 0) {
      const survivors = this.getLiving(target.side);
      for (const fighter of this.getLiving(target.side === 'player' ? 'enemy' : 'player')) {
        if (fighter.attackTargetId !== target.id) continue;
        const next = this.chooseAttackTarget(fighter, survivors);
        if (next) retargets.push([fighter.id, next.id]);
      }
    }
    this.battle.lastHitId = target.id;
    this.recordBattleEvent({
      type: 'damage',
      actorId: attacker?.id || null,
      targetId: target.id,
      actorName: attacker?.name || abilityName || 'Status effect',
      targetName: target.name,
      abilityName,
      amount: healthDamage,
      absorbed,
      targetHp: target.hp,
      targetMaxHp: target.maxHp,
      targetBarrier: target.barrier,
      ...(actionKind ? { actionKind } : {}),
      ...(primaryTargetId ? { primaryTargetId } : {}),
      ...(retargets.length ? { retargets } : {}),
    });
    const barrierText = absorbed ? ` (${absorbed} barrier)` : '';
    this.battle.log.push(`${attacker?.name || abilityName || 'Status effect'} hit ${target.name} for ${healthDamage}${barrierText}.`);
    if (target.hp <= 0) this.battle.log.push(`${target.name} fell.`);
    this.battle.log = this.battle.log.slice(-5);
    if (healthDamage > 0 && target.hp > 0) {
      const event = { target, crossedHalf: previousHp * 2 >= target.maxHp && target.hp * 2 < target.maxHp };
      if (this.battle.ultimateDamageEvents) this.battle.ultimateDamageEvents.push(event);
      else this.reactToDamage(event);
    }
    return healthDamage;
  }

  reactToDamage({ target, crossedHalf }) {
    if (target.hp <= 0) return;
    for (const ally of this.getLiving(target.side)) {
      const trigger = ally.skillAbility?.trigger;
      if ((trigger === 'SELF_DAMAGED' && ally === target) || trigger === 'ALLY_DAMAGED'
        || (trigger === 'ALLY_BELOW_HALF' && crossedHalf && target.hp * 2 < target.maxHp && !target.recovery)) {
        this.triggerPassive(ally, target);
      }
    }
  }

  triggerPassive(combatant, target) {
    const ability = combatant.skillAbility;
    const now = this.battle.actionTime ?? 0;
    if (combatant.hp <= 0 || ability?.kind !== 'PASSIVE' || !isSecondarySkillUnlocked(combatant)
      || now < (combatant.secondaryReadyAt ?? 0)) return false;
    combatant.secondaryReadyAt = now + (ability.cooldownMs ?? 0);
    const previous = this.battle.presentationActionKind;
    this.battle.presentationActionKind = 'passive';
    try {
      // Mark the existing presentation events as skill effects without treating them as basic attacks.
      this.recordAbilityEvent('skill', combatant, ability);
      this.executeAbility(combatant, ability, target);
    } finally {
      this.battle.presentationActionKind = previous;
    }
    return true;
  }

  healTarget(attacker, target, amount, abilityName) {
    if (!target) return false;
    const applied = Math.min(amount, target.maxHp - target.hp);
    if (applied <= 0) return false;
    target.hp += applied;
    this.recordBattleEvent({
      type: 'heal',
      actorId: attacker.id,
      targetId: target.id,
      actorName: attacker.name,
      targetName: target.name,
      abilityName,
      amount: applied,
      targetHp: target.hp,
      targetMaxHp: target.maxHp,
    });
    this.battle.log.push(`${attacker.name} healed ${target.name} for ${applied}.`);
    this.battle.log = this.battle.log.slice(-5);
    return true;
  }

  healLowest(attacker, targets, power, abilityName) {
    const target = this.lowestHealthTarget(targets.filter((unit) => unit.hp < unit.maxHp));
    return this.healTarget(attacker, target, Math.max(1, Math.floor(attacker.stats.damage * power)), abilityName);
  }

  grantBarrier(attacker, targets, power, abilityName, lifetimeMs) {
    const amount = Math.max(1, Math.floor(attacker.stats.damage * power));
    for (const target of targets.filter((unit) => unit?.hp > 0)) {
      this.expireTemporaryBarrier(target);
      const cap = Math.max(1, Math.floor(target.maxHp * 0.6));
      const before = target.barrier || 0;
      target.barrier = Math.min(cap, before + amount);
      const applied = target.barrier - before;
      if (applied <= 0) continue;
      if (lifetimeMs) {
        target.temporaryBarriers ??= [];
        target.temporaryBarriers.push({ amount: applied, expiresAt: (this.battle.actionTime ?? 0) + lifetimeMs });
        target.temporaryBarriers.sort((a, b) => a.expiresAt - b.expiresAt);
      }
      this.recordBattleEvent({
        type: 'barrier',
        actorId: attacker.id,
        targetId: target.id,
        actorName: attacker.name,
        targetName: target.name,
        abilityName,
        amount: applied,
        targetBarrier: target.barrier,
      });
    }
  }

  applyBurn(attacker, target, ability) {
    if (!target || target.hp <= 0) return;
    if (this.random() >= (ability.statusChance ?? 1)) return;
    target.burnActions = Math.max(target.burnActions || 0, ability.duration || 1);
    target.burnDamage = Math.max(target.burnDamage || 0, Math.max(1, Math.floor(attacker.stats.damage * (ability.statusPower || 0.25))));
    target.burnSourceId = attacker.id;
  }

  applyChill(target, duration = 1) {
    if (!target || target.hp <= 0) return;
    target.chillActions = Math.max(target.chillActions || 0, duration);
  }

  applyStun(target, chance) {
    if (!target || target.hp <= 0 || target.stunActions > 0 || this.random() >= chance) return;
    target.stunActions = 1;
  }

  recordAbilityEvent(type, combatant, ability) {
    this.recordBattleEvent({
      type,
      actorId: combatant.id,
      actorName: combatant.name,
      abilityName: ability.id,
    });
    this.battle.log.push(`${combatant.name} used ${ability.id}.`);
    this.battle.log = this.battle.log.slice(-5);
  }

  executeAbility(combatant, ability, triggeredTarget = null) {
    const basic = ability === combatant.basicAbility;
    const allies = combatant.side === 'player' ? this.battle.player : this.battle.enemies;
    const enemies = combatant.side === 'player' ? this.battle.enemies : this.battle.player;
    const livingAllies = allies.filter((unit) => unit.hp > 0);
    const livingEnemies = enemies.filter((unit) => unit.hp > 0);
    const chooseAttackTarget = (targets) => this.chooseAttackTarget(combatant, targets);
    const focusedArea = ability.effect?.startsWith('DAMAGE_ALL') || ['CHARGE_SPLASH', 'CHARGE_SPLASH_BARRIER'].includes(ability.effect);
    const primary = focusedArea ? chooseAttackTarget(livingEnemies) : null;
    const hitTarget = (target, power = ability.power || 1) => {
      if (!target || target.hp <= 0) return;
      const damage = this.calculateDamage(combatant, target, power);
      this.hit(combatant, target, damage, ability.id, primary?.id, basic ? 'basic' : null);
      if (!damage) return false;
      if (basic && isSecondarySkillUnlocked(combatant) && combatant.skillAbility?.trigger === 'FOURTH_BASIC') {
        combatant.successfulBasics = (combatant.successfulBasics || 0) + 1;
        if (combatant.successfulBasics % 4 === 0) {
          const backliner = this.lowestHealthTarget(enemies, 'BACK');
          if (backliner) this.triggerPassive(combatant, backliner);
        }
      }
      return true;
    };

    switch (ability.effect) {
      case 'BARRIER_GUARD_SELF':
        this.grantBarrier(combatant, [combatant], ability.power || 1, ability.id, ability.barrierMs);
        if (!ability.barrierMs) combatant.guardActions = Math.max(combatant.guardActions || 0, ability.duration || 1);
        break;
      case 'CHARGE_SPLASH':
      case 'CHARGE_SPLASH_BARRIER': { 
        hitTarget(primary, ability.power);
        livingEnemies.filter((target) => target.id !== primary?.id).slice(0, 2).forEach((target) => hitTarget(target, ability.splashPower || 0.8));
        if (ability.effect === 'CHARGE_SPLASH_BARRIER' && ability.id !== 'Blazing Charge') this.grantBarrier(combatant, [combatant], ability.barrierPower || 1, ability.id);
        break;
      }
      case 'DAMAGE_WEB': {
        const target = chooseAttackTarget(livingEnemies);
        if (hitTarget(target) && target.hp > 0) {
          target.webUntil = this.battle.actionTime + target.attackInterval * ability.duration;
        }
        break;
      }
      case 'DAMAGE_VENOM': {
        const target = chooseAttackTarget(livingEnemies);
        if (hitTarget(target) && target.hp > 0) {
          target.venom = {
            source: combatant,
            damage: Math.max(1, Math.floor(combatant.stats.damage * ability.statusPower)),
            remaining: ability.duration,
          };
        }
        break;
      }
      case 'DAMAGE_BURN': { 
        const target = chooseAttackTarget(livingEnemies);
        if (hitTarget(target)) this.applyBurn(combatant, target, ability);
        break;
      }
      case 'DAMAGE_ALL_BURN':
        livingEnemies.forEach((target) => {
          if (hitTarget(target)) this.applyBurn(combatant, target, ability);
        });
        break;
      case 'HEAL_LOWEST':
        this.healLowest(combatant, livingAllies, ability.power || 1, ability.id);
        break;
      case 'HEAL_OVER_TIME': {
        const target = triggeredTarget || this.lowestHealthTarget(livingAllies.filter((unit) => unit.hp < unit.maxHp));
        if (target) {
          target.recovery = {
            actor: combatant,
            abilityId: ability.id,
            amount: Math.max(1, Math.floor(combatant.stats.damage * ability.power)),
            remaining: ability.duration,
          };
        }
        break;
      }
      case 'HEAL_ALL_BARRIER':
        livingAllies.forEach((target) => this.healTarget(combatant, target, Math.max(1, Math.floor(combatant.stats.damage * (ability.power || 1))), ability.id));
        this.grantBarrier(combatant, livingAllies, ability.barrierPower || 0.5, ability.id);
        break;
      case 'BARRIER_LOWEST':
        this.grantBarrier(combatant, [this.lowestHealthTarget(livingAllies)], ability.power || 1, ability.id);
        break;
      case 'DAMAGE_ALL_CHILL':
        livingEnemies.forEach((target) => {
          if (hitTarget(target)) this.applyChill(target, ability.duration || 1);
        });
        break;
      case 'DAMAGE_ALL_STUN': {
        const struck = livingEnemies.filter((target) => hitTarget(target));
        this.applyStun(this.chooseTarget(struck.filter((target) => target.hp > 0)), ability.stunChance ?? 0.25);
        break;
      }
      case 'DAMAGE_WEAKEST':
        hitTarget(livingEnemies.reduce((weakest, target) => !weakest || target.hp < weakest.hp ? target : weakest, null));
        break;
      case 'DAMAGE_LOWEST':
        hitTarget(chooseAttackTarget(livingEnemies));
        break;
      case 'THREE_HITS':
        for (let index = 0; index < (ability.hits || 3); index += 1) {
          const targets = enemies.filter((target) => target.hp > 0);
          if (!targets.length) break;
          hitTarget(chooseAttackTarget(targets));
        }
        break;
      case 'BARRIER_TWO':
        this.grantBarrier(combatant, [...livingAllies].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp).slice(0, 2), ability.power || 1, ability.id, ability.barrierMs);
        break;
      case 'BARRIER_ALL_GUARD':
        this.grantBarrier(combatant, livingAllies, ability.power || 1, ability.id);
        combatant.guardActions = Math.max(combatant.guardActions || 0, ability.duration || 1);
        break;
      case 'DAMAGE_BACK_LOWEST':
        hitTarget(triggeredTarget || this.lowestHealthTarget(livingEnemies, 'BACK') || chooseAttackTarget(livingEnemies));
        break;
      case 'THREE_LOWEST': {
        const struck = new Set();
        for (let index = 0; index < (ability.hits || 3); index += 1) {
          let target = this.lowestHealthTarget(enemies.filter((enemy) => !struck.has(enemy)));
          if (!target) {
            target = this.lowestHealthTarget(enemies);
            if (!target) break;
            struck.clear();
          }
          struck.add(target);
          hitTarget(target);
        }
        break;
      }
      case 'HEAL_ALL_CLEANSE':
        livingAllies.forEach((target) => {
          this.healTarget(combatant, target, Math.max(1, Math.floor(combatant.stats.damage * (ability.power || 1))), ability.id);
          delete target.venom;
          target.webUntil = 0;
          target.burnActions = 0;
          target.burnDamage = 0;
          target.chillActions = 0;
          target.stunActions = 0;
        });
        break;
      case 'DAMAGE_FRONT': {
        const frontline = livingEnemies.filter((target) => target.row === 'FRONT');
        const targets = frontline.length ? frontline : livingEnemies;
        if (ability.repeatTarget && !frontline.length) break;
        const focus = chooseAttackTarget(targets);
        if (!focus) break;
        if (ability.repeatTarget) {
          for (let hit = 0; hit < ability.hits; hit += 1) hitTarget(focus);
          break;
        }
        const lane = (target) => target.formationSlot ?? 0;
        const adjacent = targets.filter((target) => target !== focus)
          .sort((a, b) => Math.abs(lane(a) - lane(focus)) - Math.abs(lane(b) - lane(focus)));
        [focus, ...adjacent].slice(0, ability.hits ?? targets.length).forEach((target) => hitTarget(target));
        break;
      }
      case 'AMPLIFY_ULTIMATE':
        combatant.ultimatePowerMultiplier = ability.power;
        break;
      case 'DAMAGE_CLUSTER':
      case 'DAMAGE_CLUSTER_FREEZE': {
        const focus = chooseAttackTarget(livingEnemies);
        if (!focus) break;
        const adjacent = livingEnemies.filter((target) => target !== focus)
          .sort((a, b) => Number(b.row === focus.row) - Number(a.row === focus.row)
            || Math.abs((a.formationSlot ?? 0) - (focus.formationSlot ?? 0))
              - Math.abs((b.formationSlot ?? 0) - (focus.formationSlot ?? 0)));
        const multiplier = combatant.ultimatePowerMultiplier ?? 1;
        combatant.ultimatePowerMultiplier = 1;
        [focus, ...adjacent].slice(0, ability.hits).forEach((target) => {
          if (hitTarget(target, ability.power * multiplier) && ability.effect === 'DAMAGE_CLUSTER_FREEZE') this.applyStun(target, 1);
        });
        break;
      }
      case 'DAMAGE_ALL':
        livingEnemies.forEach((target) => hitTarget(target));
        break;
      case 'DAMAGE_CHILL': { 
        const target = chooseAttackTarget(livingEnemies);
        if (hitTarget(target)) this.applyChill(target, ability.duration || 1);
        break;
      }
      case 'DAMAGE':
      default:
        hitTarget(chooseAttackTarget(livingEnemies));
        break;
    }
    this.checkBattleEnd();
  }

  useSkill(combatant) {
    const ability = combatant.skillAbility || { id: 'Focused Skill', effect: 'DAMAGE_LOWEST', power: 1.3 };
    const now = this.battle.actionTime ?? 0;
    if (combatant.hp <= 0 || !isSecondarySkillUnlocked(combatant) || ability.kind === 'PASSIVE'
      || now < (combatant.secondaryReadyAt ?? 0) || this.battle.presentationActionKind === 'ultimate') return false;
    if (['HEAL_LOWEST', 'HEAL_OVER_TIME'].includes(ability.effect) && !this.getLiving(combatant.side).some((ally) => ally.hp < ally.maxHp)) return false;
    if (ability.repeatTarget && !this.getLiving(combatant.side === 'player' ? 'enemy' : 'player').some((enemy) => enemy.row === 'FRONT')) return false;
    if (ability.cooldownMs) combatant.secondaryReadyAt = now + ability.cooldownMs;
    const previousActionKind = this.battle.presentationActionKind;
    this.battle.presentationActionKind = 'skill';
    try {
      this.recordAbilityEvent('skill', combatant, ability);
      this.executeAbility(combatant, ability);
    } finally {
      this.battle.presentationActionKind = previousActionKind;
    }
    return true;
  }

  useUltimate(combatantId) {
    if (!this.battle || this.battle.result) return false;
    const combatant = [...this.battle.player, ...this.battle.enemies].find((unit) => unit.id === combatantId);
    if (!combatant || combatant.ultimateCharge < 100 || combatant.hp <= 0) return false;
    combatant.ultimateCharge = 0;
    const ability = combatant.ultimateAbility || { id: combatant.ultimateName || 'Ultimate', effect: 'DAMAGE_ALL', power: 1.25 };
    const previousActionKind = this.battle.presentationActionKind;
    this.battle.presentationActionKind = 'ultimate';
    this.battle.ultimateDamageEvents = [];
    try {
      const passive = combatant.skillAbility;
      if (isSecondarySkillUnlocked(combatant) && passive?.kind === 'PASSIVE' && passive.trigger === 'BEFORE_ULTIMATE') {
        this.triggerPassive(combatant);
      }
      this.recordAbilityEvent('ultimate', combatant, ability);
      this.executeAbility(combatant, ability);
    } finally {
      this.battle.presentationActionKind = previousActionKind;
      const damageEvents = this.battle.ultimateDamageEvents;
      delete this.battle.ultimateDamageEvents;
      if (!this.battle.result) damageEvents.forEach((event) => this.reactToDamage(event));
    }
    return true;
  }

  advanceActionEffects(combatant) {
    if (combatant.venom) {
      const venom = combatant.venom;
      if (--venom.remaining === 0) delete combatant.venom;
      this.hit(venom.source, combatant, venom.damage, 'Venom', null, 'status');
      this.checkBattleEnd();
      if (combatant.hp <= 0 || this.battle.result) return false;
    }
    if (combatant.burnActions > 0) {
      combatant.burnActions -= 1;
      const source = [...this.battle.player, ...this.battle.enemies].find((unit) => unit.id === combatant.burnSourceId) || null;
      this.hit(source, combatant, combatant.burnDamage || 1, 'Burn');
      if (combatant.burnActions <= 0) combatant.burnDamage = 0;
      this.checkBattleEnd();
      if (combatant.hp <= 0 || this.battle.result) return false;
    }
    if (combatant.recovery) {
      const recovery = combatant.recovery;
      this.healTarget(recovery.actor, combatant, recovery.amount, recovery.abilityId);
      if (--recovery.remaining === 0) delete combatant.recovery;
    }
    if (combatant.chillActions > 0) {
      combatant.chillActions -= 1;
      this.recordBattleEvent({ type: 'status', actorId: combatant.id, targetId: combatant.id, actorName: combatant.name, targetName: combatant.name, abilityName: 'Chill' });
      return false;
    }
    if (combatant.stunActions > 0) {
      combatant.stunActions -= 1;
      this.recordBattleEvent({ type: 'status', actorId: combatant.id, targetId: combatant.id, actorName: combatant.name, targetName: combatant.name, abilityName: 'Stun' });
      return false;
    }
    return true;
  }

  getNextBattleActionAt() {
    if (!this.battle || this.battle.result) return Infinity;
    const ward = this.battle.briarWard;
    return Math.min(ward?.remaining > 0 ? ward.deadline : Infinity, ...[...this.battle.player, ...this.battle.enemies]
      .filter((unit) => unit.hp > 0)
      .map((unit) => unit.nextActionAt));
  }

  stepBattle() {
    if (!this.battle || this.battle.result) return this.battle;
    this.lockBattleOpeningTargets();
    const actionTime = this.getNextBattleActionAt();
    if (!Number.isFinite(actionTime)) return this.battle;
    this.battle.actionTime = actionTime;
    for (const unit of [...this.getLiving('player'), ...this.getLiving('enemy')]) this.expireTemporaryBarrier(unit);
    this.battle.tick += 1;
    const ward = this.battle.briarWard;
    const actionOrder = [...this.getLiving('player'), ...this.getLiving('enemy')]
      .filter((unit) => unit.nextActionAt === actionTime)
      .sort((a, b) => b.stats.damage - a.stats.damage);
    for (const combatant of actionOrder) {
      if (this.battle.result || combatant.hp <= 0) continue;
      combatant.nextActionAt += combatant.attackInterval;
      const previousGuardActions = combatant.guardActions || 0;
      if (!this.advanceActionEffects(combatant)) {
        if (previousGuardActions > 0) combatant.guardActions = Math.max(0, previousGuardActions - 1);
        continue;
      }
      if (ward?.remaining > 0 && combatant.side === 'player' && !ward.contributors.includes(combatant.id)) {
        ward.contributors.push(combatant.id);
        ward.remaining -= 1;
      }
      combatant.ultimateCharge = clamp(combatant.ultimateCharge + 22, 0, 100);
      // Basic-attack lessons suppress secondary skills, not ultimate energy.
      if (this.battle.basicAttackLesson && (combatant.side === 'enemy' || !isSecondarySkillUnlocked(combatant))) {
        if (combatant.side === 'enemy' && combatant.ultimateCharge >= 100) this.useUltimate(combatant.id);
        else this.executeAbility(combatant, combatant.basicAbility);
        if (previousGuardActions > 0) combatant.guardActions = Math.max(0, previousGuardActions - 1);
        continue;
      }
      if (combatant.ultimateCharge >= 100 && combatant.side === 'enemy') {
        this.useUltimate(combatant.id);
        if (previousGuardActions > 0) combatant.guardActions = Math.max(0, previousGuardActions - 1);
        continue;
      }
      combatant.normalActionCount = (combatant.normalActionCount || 0) + 1;
      const skill = combatant.skillAbility;
      const trySkill = skill?.kind !== 'PASSIVE' && (skill?.kind === 'ACTIVE'
        ? combatant.normalActionCount >= 3 : combatant.normalActionCount % 3 === 0);
      if (!trySkill || !this.useSkill(combatant)) this.executeAbility(combatant, combatant.basicAbility || { id: 'Basic Attack', effect: 'DAMAGE', power: 1 });
      if (previousGuardActions > 0) combatant.guardActions = Math.max(0, previousGuardActions - 1);
    }
    if (!this.battle.result && ward?.remaining > 0 && actionTime >= ward.deadline) {
      ward.fired = true;
      const guardian = this.battle.enemies.find((enemy) => enemy.id === ward.guardianId);
      this.recordAbilityEvent('skill', guardian, { id: 'Briar Ward' });
      for (const trainee of this.getLiving('player')) {
        this.hit(guardian, trainee, trainee.hp + trainee.barrier, 'Briar Ward');
      }
    }
    this.checkBattleEnd();
    return this.battle;
  }

  checkBattleEnd() {
    if (!this.battle) return null;
    const playerAlive = this.battle.player.some((unit) => unit.hp > 0);
    const enemyAlive = this.battle.enemies.some((unit) => unit.hp > 0);
    if (!enemyAlive) this.battle.result = 'player_win';
    if (!playerAlive) this.battle.result = 'enemy_win';
    return this.battle.result;
  }

  collectBattleRewards() {
    if (!this.battle || this.battle.result !== 'player_win' || this.battle.collected) return null;
    const stage = getStageById(this.battle.stageId);
    if (!stage) return null;
    if(stage.special){
      this.battle.collected=true;
      const equipmentReward=claimSpecial(this,stage);
      const receipt={stageId:stage.id,locationId:stage.locationId,special:true,firstClear:false,traineeXp:0,lessonScrolls:0,rewards:{},milestoneRewards:[],equipmentReward,nextStageId:null};
      this.battle.rewardReceipt=receipt;
      recordActivity(this,'wins');
      this.addLog('Special challenge: '+rewardSummary(equipmentReward));this.save();return receipt;
    }
    const { firstClear, rewards, traineeXp, lessonScrolls } = this.getStageRewardPreview(stage.id);
    let equipmentReward={items:[],materials:0};
    const milestoneRewards = [];
    this.battle.collected = true;
    this.addCurrency(CURRENCY.GOLD, rewards.gold || 0);
    this.addCurrency(CURRENCY.CRYSTALS, rewards.crystals || 0);
    this.addCurrency(CURRENCY.PREMIUM_CRYSTALS, rewards.premiumCrystals || 0);
    this.addLessonScrolls(lessonScrolls);
    for (const combatant of this.battle.player) {
      const trainee = this.getHero(combatant.id);
      if (trainee) trainee.xp += traineeXp;
    }

    let locationComplete = false;
    let revealChapterMap = false;
    let chapterComplete = false;
    let cosmeticUnlocked = null;

    if (firstClear) {
      equipmentReward=awardFirstClear(this.saveData,stage);
      this.expeditionProgress.clearedStageIds.push(stage.id);
      this.expeditionProgress.clearedStageIds = Array.from(new Set(this.expeditionProgress.clearedStageIds));
      if (stage.id === 'forest-gate-3' && !this.saveData.migrations.includes(STAGE_3_TRAINING_REWARD_ID)) {
        this.saveData.migrations.push(STAGE_3_TRAINING_REWARD_ID);
      }
      this.expeditionProgress.activeLocationId = stage.locationId;
      this.expeditionProgress.lastActiveLocationId = stage.locationId;
      for (const milestone of stage.milestoneRewards || []) {
        this.applyMilestone(milestone);
        milestoneRewards.push(milestone);
      }

      const locationProgress = this.getLocationProgress(stage.locationId);
      locationComplete = Boolean(locationProgress?.complete);
      if (stage.locationId === 'forest-gate' && locationComplete && !this.expeditionProgress.chapterMapUnlocked) {
        this.expeditionProgress.chapterMapUnlocked = true;
        this.expeditionProgress.pendingChapterMapReveal = true;
        revealChapterMap = true;
      }
      if (stage.locationId === 'heart-of-the-curse' && locationComplete) {
        this.expeditionProgress.chapterSelectUnlocked = true;
        chapterComplete = true;
      }

      const summary = this.getCampaignSummary(stage.chapterId);
      const chapter = getChapterById(stage.chapterId);
      if (summary.fullComplete && chapter?.completionCosmetic && !this.expeditionProgress.cosmetics.includes(chapter.completionCosmetic)) {
        this.expeditionProgress.cosmetics.push(chapter.completionCosmetic);
        cosmeticUnlocked = chapter.completionCosmetic;
      }
    }

    const rewardParts = [
      rewards.gold ? `+${rewards.gold} gold` : '',
      traineeXp ? `+${traineeXp} XP per deployed trainee` : '',
      lessonScrolls ? `+${lessonScrolls} Lesson Scrolls` : '',
      rewards.crystals ? `+${rewards.crystals} crystals` : '',
      rewards.premiumCrystals ? `+${rewards.premiumCrystals} Lumens` : '',
    ].filter(Boolean).join(', ');
    this.addLog(firstClear ? `Cleared ${stage.locationName} ${stage.stage}: ${rewardParts}.` : `Completed stage ${stage.locationName} ${stage.stage} cannot grant rewards again.`);
    const nextStageId = this.getLocationProgress(stage.locationId)?.currentStageId || null;
    const receipt = {
      stageId: stage.id,
      locationId: stage.locationId,
      firstClear,
      traineeXp,
      lessonScrolls,
      rewards,
      milestoneRewards,
      equipmentReward,
      nextStageId,
      locationComplete,
      revealChapterMap,
      chapterComplete,
      cosmeticUnlocked,
    };
    this.battle.rewardReceipt = receipt;
    recordActivity(this,'wins');
    this.save();
    return receipt;
  }

  getBannerConfig(bannerType) {
    return BANNER_CONFIG[bannerType] || BANNER_CONFIG.BASIC;
  }

  canUseBanner(bannerType) {
    return this.developerMode || this.isUnlocked(this.getBannerConfig(bannerType).unlockKey);
  }

  getForestGateSummonPool() {
    if (this.heroes.length >= 5 || !this.isStageCleared('forest-gate-4') || this.isStageCleared('forest-gate-5')) return [];
    const excludedRecruits = new Set(['hero_pyreth_the_branded', 'hero_tavian_emberstep', 'hero_neris_rimeweave', 'hero_archmage_eloris']);
    return HERO_DEFINITIONS.filter((definition) => !excludedRecruits.has(definition.id)
      && !this.heroes.some((hero) => hero.heroDefId === definition.id));
  }

  pickSummonRarity(bannerType) {
    const config = this.getBannerConfig(bannerType);
    const nextPity = (this.saveData.summon.pityCounters[bannerType] || 0) + 1;
    if (nextPity >= config.pityMax) return config.pityRarity;
    const weights = { ...BANNER_RATES[bannerType] };
    if (bannerType === 'BASIC' && nextPity >= 25) weights.EPIC *= 1 + (nextPity - 24) * 7;
    if (bannerType === 'ADVANCED' && nextPity >= 60) weights.LEGENDARY *= 1 + (nextPity - 59) * 5;
    return pickWeighted(weights, this.random);
  }

  pickHeroDefinitionByRarity(rarity) {
    const pool = HERO_DEFINITIONS.filter((definition) => (definition.summonTier || definition.rarity) === rarity);
    return pool[Math.floor(this.random() * pool.length)] || HERO_DEFINITIONS[0];
  }

  pull(bannerType = 'BASIC', count = 1) {
    const config = this.getBannerConfig(bannerType);
    if (!this.canUseBanner(bannerType)) return { ok: false, message: 'Recruitment is locked.', results: [] };
    const recruitPool = bannerType === 'BASIC' && count === 1 ? this.getForestGateSummonPool() : [];
    const recruit = recruitPool.length ? recruitPool[Math.floor(this.random() * recruitPool.length)] : null;
    const cost = recruit ? 0 : count === 10 ? config.cost10 : config.cost1;
    if (!this.spend(config.currency, cost)) return { ok: false, message: 'Not enough currency.', results: [] };
    const results = [];
    for (let i = 0; i < count; i += 1) {
      const rarity = (recruit?.summonTier || recruit?.rarity) || (count === 10 && i === count - 1 && bannerType === 'ADVANCED'
        ? pickWeighted({ RARE: 55, EPIC: 35, LEGENDARY: 10 }, this.random)
        : this.pickSummonRarity(bannerType));
      const definition = recruit || this.pickHeroDefinitionByRarity(rarity);
      const result = this.addHeroFromDefinition(definition, rarity);
      if (!recruit) {
        this.saveData.summon.pityCounters[bannerType] = (this.saveData.summon.pityCounters[bannerType] || 0) + 1;
        if (rarity === config.pityRarity) this.saveData.summon.pityCounters[bannerType] = 0;
      }
      results.push({ heroDefId: definition.id, name: definition.name, rarity: definition.rarity, isNew: result.isNew, shards: result.shards });
    }
    this.saveData.summon.lastResults = results;
    recordActivity(this,'recruits',results.length);
    this.addLog(`Recruited ${results.length} combatant${results.length === 1 ? '' : 's'}.`);
    this.save();
    return { ok: true, message: 'Recruitment complete.', results };
  }

  getStageList(locationId = null) {
    const stages = locationId ? getStagesForLocation(locationId) : STAGE_DEFINITIONS;
    return stages.map((stage) => {
      const progress = this.getLocationProgress(stage.locationId);
      const cleared = this.isStageCleared(stage.id);
      const current = progress?.currentStageId === stage.id;
      return {
        ...stage,
        region: getChapterById(stage.chapterId)?.chapter || 1,
        cleared,
        unlocked: Boolean(progress?.unlocked && (this.developerMode || current || cleared)),
        selectable: Boolean(progress?.unlocked && (this.developerMode || current)),
        current,
        battleable: this.canBattleStage(stage.id),
        rewardPreview: this.getStageRewardPreview(stage.id),
      };
    });
  }
}
