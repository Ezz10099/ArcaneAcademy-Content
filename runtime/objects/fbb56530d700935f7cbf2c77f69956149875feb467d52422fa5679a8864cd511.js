import { GameSession } from '../game/game.js';
import { getHeroDefinition, getRegionPresentation, PRESENTATION_CONFIG, TRAINEE_SKILL_UNLOCK_LEVEL } from '../game/data.js';
import { getBattlefieldArt } from './location-battle-art.js';
import { createPhaserBattleRenderer } from './phaser-battle-renderer.js';
import { createGameAudio } from '../platform/game-audio.js';

function createDuel(renderer) {
  const session = new GameSession({ storage: { getItem: () => null }, getBattlePosition: renderer.getUnitPosition });
  session.saveData.heroes = [];
  session.saveData.activeSquad = [];
  session.addHeroFromDefinition(getHeroDefinition('hero_cinder_vale'));
  session.beginBattle('forest-gate-1');
  return session;
}

export function canOpenForestGateBattleLab({ developerMode, view, locationId }) {
  return developerMode === true && view === 'CAMPAIGN' && locationId === 'forest-gate';
}

export function openForestGateBattleLab(context, trigger, { applyPresentationConfig, renderBattleHeroCard, updateBattleHeroDeck, renderBattleAtmosphere, gameAudio, battleFrameRate }) {
  if (!canOpenForestGateBattleLab(context) || document.querySelector('dialog[data-forest-gate-battle-lab]')) return false;
  const dialog = document.createElement('dialog');
  dialog.dataset.forestGateBattleLab = '';
  dialog.setAttribute('aria-label', 'Forest Gate Battle Lab');
  Object.assign(dialog.style, {
    inset: '0', margin: '0', padding: '0', border: '0', width: '100vw', height: '100%',
    maxWidth: 'none', maxHeight: 'none', background: '#111913', overflow: 'hidden',
  });

  const frame = document.createElement('iframe');
  frame.title = 'Cinder Vale versus Forest Scout animation sandbox';
  // No same-origin access, top navigation, downloads, forms, or access to the campaign save.
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.setAttribute('allow', 'autoplay');
  frame.src = new URL('./lab/forest-gate.html', import.meta.url).href;
  Object.assign(frame.style, { display: 'block', width: '100%', height: '100%', border: '0' });

  // Keep the opaque animation frame separate from both storage and the deck.
  const layout = document.createElement('div');
  layout.className = 'game-root battle-view lab-layout';
  applyPresentationConfig(layout);
  const deck = document.createElement('nav');
  deck.className = 'hero-deck';
  deck.setAttribute('aria-label', 'Combatant ultimate controls');
  const fieldClass = 'battle-backdrop region-' + getRegionPresentation(1).className + ' ' + getBattlefieldArt('forest-gate-1').className;
  layout.insertAdjacentHTML('beforeend', `<div class="battle-screen-art ${fieldClass}" aria-hidden="true"></div>
    <main class="battle-panel phaser-battle-panel ${fieldClass}">${renderBattleAtmosphere()}
      <div id="lab-phaser-battle-host" class="phaser-battle-host" aria-label="Forest Gate duel"></div>
    </main>`);
  const host = layout.querySelector('.phaser-battle-host');
  layout.append(frame, deck);
  function positionTools() {
    const inset = layout.getBoundingClientRect().bottom - deck.getBoundingClientRect().top;
    frame.contentWindow?.postMessage({ lab: 'deckInset', inset }, '*');
  }
  const observer = new ResizeObserver(positionTools);
  observer.observe(deck);
  frame.addEventListener('load', positionTools);
  const audio = createGameAudio();
  const originalAudio = gameAudio.settings;
  audio.configure(originalAudio);
  gameAudio.setHidden(true);
  const renderer = createPhaserBattleRenderer({ onRigSound: audio.play });
  renderer.setFrameRateLimit(battleFrameRate);
  const holds = new Set();
  let session, timer, lastClip, ready = false, live = false, effects = true, speed = 1;
  let generation = 0, startDuel = false;
  function present() {
    const battle = session.battle;
    renderer.sync(battle, {
      speed, started: live, chargeHolds: holds,
      onResultPresented: present,
      onUltimatePresented: id => { if (holds.delete(id)) updateBattleHeroDeck(battle.player, deck, battle); },
    });
    audio.sync(battle, {
      view: 'BATTLE', started: true, speed, locationId: 'forest-gate',
      resultPending: renderer.isResultPresentationPending(), rigSoundFor: renderer.hasRigSound,
    });
    updateBattleHeroDeck(battle.player, deck, battle);
  }
  async function restart(entrance = true) {
    const token = ++generation;
    clearInterval(timer);
    ready = live = false;
    startDuel = entrance;
    holds.clear();
    session = createDuel(renderer);
    const battle = session.battle;
    battle.paused = true;
    battle.chargeHolds = holds;
    deck.innerHTML = renderBattleHeroCard(battle.player[0], battle) +
      '<span class="lab-empty-slot" aria-hidden="true"></span>'.repeat(4);
    const { state } = await renderer.mount(host, battle, getRegionPresentation(1));
    if (token !== generation) return;
    if (state !== 'ready') {
      host.textContent = 'Battle renderer unavailable.';
      return;
    }
    ready = true;
    renderer.setLabEffects(effects);
    if (!entrance) { present(); return true; }
    const start = () => {
      if (token !== generation || !startDuel) return;
      battle.paused = false;
      live = true;
      present();
      let actionClock = 0, lastUpdate = performance.now();
      timer = setInterval(() => {
        const now = performance.now();
        const elapsed = now - lastUpdate;
        lastUpdate = now;
        if (!live || battle.result || document.hidden) return;
        const nextActionAt = session.getNextBattleActionAt();
        actionClock = Math.min(nextActionAt + 1000, Math.max(actionClock, battle.actionTime)
          + elapsed * speed * 1000 / PRESENTATION_CONFIG.combat.tick1Ms);
        if (actionClock >= nextActionAt) { session.stepBattle(); present(); }
      }, 40);
    };
    session.lockBattleOpeningTargets();
    if (!renderer.playEntrance(speed, start)) start();
  }
  async function testClip(request) {
    if (!ready || !request) return;
    if (session.battle.result || [...session.battle.player, ...session.battle.enemies].some(unit => unit.hp <= 0)) {
      if (!await restart(false)) return;
    }
    startDuel = live = false;
    clearInterval(timer);
    session.battle.paused = true;
    lastClip = request;
    const units = [...session.battle.player, ...session.battle.enemies];
    const unit = units[request.fighter];
    if (!unit) return;
    if (['attack', 'skill', 'ultimate'].includes(request.key) && unit.hp > 0 && !session.battle.result) {
      if (request.key === 'ultimate') { unit.ultimateCharge = 100; session.useUltimate(unit.id); }
      else if (request.key === 'attack') session.executeAbility(unit, unit.basicAbility);
      else if (unit.skillAbility?.kind === 'PASSIVE') {
        const level = unit.level;
        unit.level = Math.max(level, TRAINEE_SKILL_UNLOCK_LEVEL);
        unit.secondaryReadyAt = 0;
        try { session.triggerPassive(unit); }
        finally { unit.level = level; }
      }
      else {
        unit.secondaryReadyAt = 0;
        session.useSkill(unit);
      }
      session.checkBattleEnd();
    } else if (request.key === 'stun') {
      session.recordBattleEvent({ type: 'status', targetId: unit.id, abilityName: 'Stun' });
    } else if (request.key === 'defeat') {
      unit.hp = 0;
    } else {
      renderer.testLabClip(unit.id, request.key);
    }
    present();
  }
  function receive(event) {
    if (event.source !== frame.contentWindow) return;
    void audio.unlock();
    const { lab, value } = event.data || {};
    switch (lab) {
      case 'restart': case 'entry': void restart(); break;
      case 'reset': void restart(false); break;
      case 'clip': testClip(value); break;
      case 'replay': testClip(lastClip); break;
      case 'walk': case 'run':
        testClip({ fighter: 0, key: lab === 'run' ? 'move' : 'walk' });
        testClip({ fighter: 1, key: lab === 'run' ? 'move' : 'walk' });
        break;
      case 'speed': speed = value === .5 ? .5 : 1; if (ready) present(); break;
      case 'effects': effects = value === true; renderer.setLabEffects(effects); break;
      case 'sound': audio.configure({ ...originalAudio, effects: value ? originalAudio.effects : 0 }); break;
    }
  }
  function visibility() { audio.setHidden(document.hidden); }
  function cleanUp() {
    generation++;
    clearInterval(timer);
    renderer.destroy();
    audio.dispose();
    gameAudio.setHidden(document.hidden);
    observer.disconnect();
    document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('message', receive);
  }
  deck.addEventListener('click', event => {
    const button = event.target.closest('[data-ult]');
    if (!button || !live) return;
    void audio.unlock();
    const id = button.dataset.ult;
    if (session.useUltimate(id)) {
      holds.add(id);
      const token = generation;
      setTimeout(() => {
        if (token === generation && holds.delete(id)) updateBattleHeroDeck(session.battle.player, deck, session.battle);
      }, 2200 / speed);
      session.checkBattleEnd();
      present();
    }
  });
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('message', receive);
  dialog.addEventListener('pointerdown', () => void audio.unlock());
  const back = document.createElement('button');
  back.type = 'button';
  back.textContent = '‹ Forest Gate';
  back.setAttribute('aria-label', 'Exit Battle Lab and return to Forest Gate');
  Object.assign(back.style, {
    position: 'absolute', left: 'max(10px, env(safe-area-inset-left))', top: 'max(8px, env(safe-area-inset-top))',
    zIndex: '6', border: '1px solid #9a845c', borderRadius: '8px', color: '#ffedcd', background: '#17211bf2',
    minHeight: '44px', padding: '0 12px', font: '600 13px system-ui',
  });
  back.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    cleanUp();
    dialog.remove();
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
  }, { once: true });

  dialog.append(layout, back);
  document.body.append(dialog);
  try {
    dialog.showModal();
    back.focus({ preventScroll: true });
    void audio.unlock();
    void restart();
  } catch (error) {
    cleanUp();
    dialog.remove();
    throw error;
  }
  return true;
}
