import { GameSession } from '../game/game.js';
import { getHeroDefinition } from '../game/data.js';

function createDuel() {
  const session = new GameSession({ storage: { getItem: () => null } });
  session.saveData.heroes = [];
  session.saveData.activeSquad = [];
  session.addHeroFromDefinition(getHeroDefinition('hero_cinder_vale'));
  session.beginBattle('forest-gate-1');
  return session;
}

export function canOpenForestGateBattleLab({ developerMode, view, locationId }) {
  return developerMode === true && view === 'CAMPAIGN' && locationId === 'forest-gate';
}

export function openForestGateBattleLab(context, trigger, { applyPresentationConfig, renderBattleHeroCard, updateBattleHeroDeck }) {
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
  layout.append(frame, deck);
  function positionTools() {
    const inset = layout.getBoundingClientRect().bottom - deck.getBoundingClientRect().top;
    frame.contentWindow?.postMessage({ lab: 'deckInset', inset }, '*');
  }
  const observer = new ResizeObserver(positionTools);
  observer.observe(deck);
  frame.addEventListener('load', positionTools);
  let session;
  function restart() {
    session = createDuel();
    const battle = session.battle;
    deck.innerHTML = renderBattleHeroCard(battle.player[0], battle);
    // Reserve the other four flex slots so the sole ally occupies slot one.
    for (let slot = 1; slot < 5; slot++) {
      const space = document.createElement('span');
      space.className = 'lab-empty-slot';
      space.setAttribute('aria-hidden', 'true');
      deck.append(space);
    }
  }
  function present(sequence) {
    const battle = session.battle;
    updateBattleHeroDeck(battle.player, deck, battle);
    const actors = [battle.player[0], battle.enemies[0]];
    const actions = [];
    for (const event of battle.events) {
      if (event.eventId <= sequence || !['damage', 'ultimate', 'skill'].includes(event.type)) continue;
      const actor = actors.findIndex(unit => unit.id === event.actorId);
      const kind = event.actionKind === 'basic' ? 'attack' : event.actionKind;
      if (actor >= 0 && ['attack', 'ultimate', 'skill'].includes(kind) &&
          !actions.some(item => item.actor === actor && item.kind === kind)) actions.push({ actor, kind });
    }
    frame.contentWindow?.postMessage({ lab: 'state', actions, result: battle.result,
      hp: actors.map(unit => 100 * unit.hp / unit.maxHp),
      delay: session.getNextBattleActionAt() - battle.actionTime }, '*');
  }
  function receive(event) {
    if (event.source !== frame.contentWindow) return;
    const battle = session.battle;
    const sequence = battle.eventSequence;
    switch (event.data?.lab) {
      case 'restart': restart(); present(0); break;
      case 'manual': battle.paused = true; updateBattleHeroDeck(battle.player, deck, battle); break;
      case 'step':
        if (!battle.paused && !battle.result) { session.stepBattle(); present(sequence); }
        break;
    }
  }
  deck.addEventListener('click', event => {
    const button = event.target.closest('[data-ult]');
    const battle = session.battle;
    const sequence = battle.eventSequence;
    if (button && !battle.paused && session.useUltimate(button.dataset.ult)) present(sequence);
  });
  restart();
  window.addEventListener('message', receive);
  const back = document.createElement('button');
  back.type = 'button';
  back.textContent = '‹ Forest Gate';
  back.setAttribute('aria-label', 'Exit Battle Lab and return to Forest Gate');
  Object.assign(back.style, {
    position: 'absolute', left: 'max(10px, env(safe-area-inset-left))', top: 'max(8px, env(safe-area-inset-top))',
    zIndex: '1', border: '1px solid #9a845c', borderRadius: '8px', color: '#ffedcd', background: '#17211bf2',
    minHeight: '44px', padding: '0 12px', font: '600 13px system-ui',
  });
  back.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    observer.disconnect();
    window.removeEventListener('message', receive);
    dialog.remove();
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
  }, { once: true });

  dialog.append(layout, back);
  document.body.append(dialog);
  try {
    dialog.showModal();
    back.focus({ preventScroll: true });
  } catch (error) {
    observer.disconnect();
    window.removeEventListener('message', receive);
    dialog.remove();
    throw error;
  }
  return true;
}
