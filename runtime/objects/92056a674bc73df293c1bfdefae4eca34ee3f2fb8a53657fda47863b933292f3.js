import { GameSession } from '../game/game.js';
import { getHeroDefinition, getRegionPresentation, PRESENTATION_CONFIG, TRAINEE_SKILL_UNLOCK_LEVEL } from '../game/data.js';
import { getBattlefieldArt } from './location-battle-art.js';
import { createPhaserBattleRenderer } from './phaser-battle-renderer.js';
import { createGameAudio } from '../platform/game-audio.js';

function mountTools(layer, deck, send) {
  const root = layer.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
:host{color-scheme:only light;--ink:#ecedda;--gold:#edc37e;font:15px system-ui,sans-serif;color:var(--ink);background:transparent}
*{box-sizing:border-box}
button,select{pointer-events:auto}

button{background:#232c24;border:1px solid #424a3b;color:var(--ink);border-radius:9px;touch-action:manipulation;cursor:pointer}
button:focus-visible{outline:2px solid var(--gold);outline-offset:-2px}
button:active{transform:translateY(1px)}
#lab-toggle{position:absolute;right:max(10px, env(safe-area-inset-right));top:max(8px, env(safe-area-inset-top));z-index:2;min-width:75px;min-height:44px;color:#ffe1aa;background:#27251ae8;border-color:#a98755}
#lab-panel{pointer-events:auto;position:absolute;z-index:3;right:10px;top:112px;width:min(350px, calc(100% - 20px));background:#17211bef;border:1px solid #a98755;border-radius:11px;box-shadow:0 7px 25px #0008;padding:7px;max-height:min(48vh,360px);max-height:min(48dvh,360px);display:flex;flex-direction:column;gap:4px}
#lab-panel[hidden]{display:none}#lab-drag{touch-action:none;cursor:grab;user-select:none;min-height:36px;flex:none;display:flex;align-items:center;justify-content:space-between;gap:4px;letter-spacing:.11em;color:#edc37e;font-weight:700;font-size:.67rem;padding:0 4px}
#lab-drag .drag-symbol{font-size:1rem}#lab-fold{min-height:35px;min-width:42px;cursor:pointer;letter-spacing:0}
#lab-scroll{overflow:auto;overscroll-behavior:contain;}
#lab-panel .controls,#lab-panel .scene,#lab-panel .tabs{margin:4px 0}#lab-panel .sheet{padding:5px}
#lab-panel button{min-height:40px}#lab-panel .ability button{min-height:48px}#lab-panel .groupname{margin:6px 0 4px}

#lab-panel{width:min(540px,calc(100% - 12px));right:6px;padding:2px 5px;gap:0}
#lab-drag{min-height:44px;gap:6px;letter-spacing:0}
#lab-drag>span{flex:1;align-self:stretch;display:flex;align-items:center;gap:4px}
#lab-drag select,#lab-panel button{min-height:44px;min-width:44px;font:600 12px system-ui;padding:0 6px}
#lab-drag select{background:#232c24;color:var(--ink);border:1px solid #424a3b;border-radius:6px}
#lab-scroll{display:flex;align-items:center;overflow-x:auto;padding-bottom:2px}
#lab-scroll .controls,#lab-scroll .scene,#lab-scroll .grid,#lab-scroll .tabs{display:flex;gap:3px;margin:0}
#lab-scroll .status-tools{display:flex;gap:4px;align-items:center}
#status-effect{pointer-events:auto;color:var(--ink);background:#232c24;border:1px solid #59604b;border-radius:6px;min-height:44px;max-width:180px;font:600 12px system-ui;padding:0 7px}
#lab-panel:not([data-group=status]) .status-tools{display:none}
#lab-panel[data-group=status] :is(.controls,.scene,.sheet,.tabs){display:none}
#lab-scroll button{white-space:nowrap;background:linear-gradient(transparent 4px,#283327 4px,#283327 calc(100% - 4px),transparent calc(100% - 4px));border:0}
#lab-scroll button[aria-pressed=true]{color:#ffe1aa;text-decoration:underline}
#lab-scroll small,#lab-scroll .fine,#lab-scroll .groupname{display:none}
#lab-scroll .sheet{border:0;padding:0}
#lab-panel[data-group=settings] :is(.tabs,.sheet,.scene),
#lab-panel[data-group=scenes] :is(.tabs,.sheet,.controls),
#lab-panel:is([data-group=abilities],[data-group=clips]) :is(.controls,.scene),
#lab-panel[data-group=abilities] .grid:not(.ability),
#lab-panel[data-group=clips] .ability{display:none}
</style>
<button id="lab-toggle" type="button" aria-expanded="false" aria-controls="lab-panel">Lab tools</button>
<section id="lab-panel" aria-label="Battle Lab controls" data-group="settings" hidden>
<div id="lab-drag" title="Drag to move" aria-label="Drag to move the lab toolbar"><span><span class="drag-symbol" aria-hidden="true">⠿</span> Lab</span><button id="duel" type="button">Restart duel</button><select id="group" aria-label="Tool group"><option value="settings">Settings</option><option value="scenes">Scenes</option><option value="abilities">Abilities</option><option value="clips">Clips</option><option value="status">Status effects</option></select><button id="lab-fold" type="button" aria-label="Hide lab toolbar">Hide</button></div>
<div id="lab-scroll">
<div class="controls"><button id="speed" type="button">Speed · 1×</button><button id="effects" aria-pressed="true" type="button">VFX · On</button><button id="sound" aria-pressed="true" type="button">SFX · On</button><button id="reset" type="button">Reset</button></div>
<div class="status-tools">
<select id="status-effect" aria-label="Preview effect">
<option value="freeze">Freeze</option><option value="paralysis">Paralysis</option>
<option value="attack">Attack Up</option><option value="haste">Attack Speed Up</option>
<option value="healing">Healing</option><option value="shield">Shield</option>
<option value="burn">Burn</option><option value="poison">Poison</option>
</select>
<button id="status-cinder" type="button">Cinder</button><button id="status-scout" type="button">Scout</button>
</div>
<div class="scene"><button id="eira-entry" type="button"><b>Eira entrance</b><small>Run → Rime Cut</small></button><button id="entry" type="button"><b>Entrance</b><small>Run → strike</small></button><button id="replay" type="button"><b>Replay</b></button><button id="walk" type="button"><b>Walk loop</b><small>Both fighters</small></button><button id="run" type="button"><b>Run loop</b><small>Both fighters</small></button></div>
<div class="tabs"><button id="cinder" aria-pressed="true" type="button">Cinder Vale</button><button id="forestScout" aria-pressed="false" type="button">Forest Scout</button><button id="eira" aria-pressed="false" type="button">Eira</button></div>
<section id="sheet" class="sheet" aria-label="Fighter animation controls"></section>

</div></section>
`;
  const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
  const $=id=>root.getElementById(id);
  let fighter=0;
  const clips={idle:'Idle',walk:'Walk',move:'Run',hit:'Hit reaction',stun:'Stunned',knockdown:'Knockdown',getup:'Recovery',defeat:'Defeated'};
  function sheet(){
    $('cinder').setAttribute('aria-pressed',String(fighter===0));
    $('forestScout').setAttribute('aria-pressed',String(fighter===1));
    $('eira').setAttribute('aria-pressed',String(fighter===2));
    const abilities=fighter===2?['Rime Cut','Cold Step','Whiteout']:fighter?['Scout Strike','Scout Assault','Scout Surge']:['Ember Punch','Heated Guard','Blazing Charge'];
    const buttons=(entries)=>entries.map(([key,label])=>'<button type="button" data-clip="'+key+'">'+label+'</button>').join('');
    $('sheet').innerHTML='<div class="grid ability">'+buttons(['attack','skill','ultimate'].map((key,i)=>[key,abilities[i]]))+'</div><div class="grid">'+buttons(Object.entries(clips))+'</div>';
  }
  $('cinder').onclick=()=>{fighter=0;sheet();};
  $('forestScout').onclick=()=>{fighter=1;sheet();};
  $('eira').onclick=()=>{fighter=2;sheet();};
  $('status-cinder').onclick=()=>send('status',{fighter:0,key:$('status-effect').value});
  $('status-scout').onclick=()=>send('status',{fighter:1,key:$('status-effect').value});
  $('sheet').onclick=e=>{const key=e.target.closest('[data-clip]')?.dataset.clip;if(key)send('clip',{fighter,key});};
  $('eira-entry').onclick=()=>send('clip',{fighter:2,key:'entry'});
  for(const key of ['entry','reset','walk','run','replay'])$(key).onclick=()=>send(key);
  let speed=1;
  $('speed').onclick=()=>{speed=speed===1?.5:1;$('speed').textContent='Speed · '+(speed===1?'1×':'½×');send('speed',speed);};
  for(const [key,label] of [['effects','VFX'],['sound','SFX']]){
    $(key).onclick=()=>{const enabled=$(key).getAttribute('aria-pressed')!=='true';$(key).setAttribute('aria-pressed',String(enabled));$(key).textContent=label+' · '+(enabled?'On':'Off');send(key,enabled);};
  }
  const labPanel=$('lab-panel'),handle=$('lab-drag'),toggle=$('lab-toggle');let drag=null;
  function showLab(open){labPanel.hidden=!open;toggle.setAttribute('aria-expanded',String(open));if(open)keepPanelInView();}
  function keepPanelInView(x,y){
   if(labPanel.hidden)return;
   const box=labPanel.getBoundingClientRect();
   const bounds=layer.getBoundingClientRect();
   const left=clamp((x??box.left)-bounds.left,4,Math.max(4,bounds.width-box.width-4));
   const top=clamp((y??box.top)-bounds.top,4,Math.max(4,deck.getBoundingClientRect().top-bounds.top-box.height-4));
   labPanel.style.left=left+'px';labPanel.style.top=top+'px';labPanel.style.right='auto';
  }
  $('group').onchange=e=>{labPanel.dataset.group=e.target.value;$('lab-scroll').scrollLeft=0;keepPanelInView();};
  $('duel').onclick=()=>send('restart');
  toggle.onclick=()=>showLab(labPanel.hidden);
  $('lab-fold').onclick=()=>{showLab(false);toggle.focus({preventScroll:true});};
  handle.addEventListener('pointerdown',e=>{
   if(e.target.closest('button,select')||!e.isPrimary||e.button!==0)return;
   const box=labPanel.getBoundingClientRect();
   drag={id:e.pointerId,dx:e.clientX-box.left,dy:e.clientY-box.top};handle.setPointerCapture?.(e.pointerId);
  });
  handle.addEventListener('pointermove',e=>{if(drag?.id===e.pointerId)keepPanelInView(e.clientX-drag.dx,e.clientY-drag.dy);});
  for(const name of ['pointerup','pointercancel','lostpointercapture']){
   handle.addEventListener(name,e=>{if(drag?.id===e.pointerId)drag=null;});
  }

  sheet();
  return () => keepPanelInView();
}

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
  const tools = document.createElement('div');
  tools.className = 'lab-tools-layer';
  const status = document.createElement('div');
  status.className = 'lab-startup';
  status.innerHTML = '<p role="status">Preparing battlefield…</p><button type="button" hidden>Retry</button>';
  const message = status.querySelector('p');
  const retry = status.querySelector('button');
  layout.append(deck, tools, status);
  let audio, renderer, positionTools, observer, startupTimer;
  const originalAudio = gameAudio.settings;
  const holds = new Set();
  let session, timer, lastClip, ready = false, live = false, effects = true, speed = 1;
  let generation = 0, startDuel = false, stunPreviewReady = false;
  let eiraMode = false;
  function resetEiraMode() {
    eiraMode = false;
    renderer?.clearLabEiraTrial();
    deck.style.visibility = '';
  }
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
  async function restart(entrance = true, stunPreview = false) {
    resetEiraMode();
    stunPreviewReady = false;
    const token = ++generation;
    clearInterval(timer);
    clearTimeout(startupTimer);
    ready = live = false;
    status.hidden = false;
    retry.hidden = true;
    message.textContent = 'Preparing battlefield…';
    startupTimer = setTimeout(() => showFailure(token), 15000);
    try {
      if (!renderer) {
        audio = createGameAudio();
        audio.configure(originalAudio);
        gameAudio.setHidden(true);
        renderer = createPhaserBattleRenderer({ onRigSound: audio.play, labStun: true });
        renderer.setFrameRateLimit(battleFrameRate);
        void audio.unlock();
      }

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
      if (state !== 'ready' || !host.querySelector('canvas')) { showFailure(token); return; }
      clearTimeout(startupTimer);
      status.hidden = true;
      ready = true;
      renderer.setLabEffects(effects);
      if (!entrance) {
        if (stunPreview) stunPreviewReady = renderer.prepareLabStunComparison();
        present();
        return !stunPreview || stunPreviewReady;
      }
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
    } catch (error) {
      showFailure(token, error);
    }
  }
  function showFailure(token, error) {
    if (token !== generation) return;
    generation++;
    ready = live = false;
    clearInterval(timer);
    clearTimeout(startupTimer);
    message.textContent = 'Could not start the battlefield.';
    retry.hidden = false;
    status.hidden = false;
    if (session?.battle) session.battle.paused = true;
    deck.textContent = '';
    renderer?.destroy();
    if (error) console.warn('Forest Gate Battle Lab:', error);
  }
  retry.onclick = () => void restart();
  host.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    showFailure(generation);
  }, true);
  async function testClip(request) {
    if (!ready || !request) return;
    if (request.fighter === 2) {
      if (!eiraMode && !await restart(false, true)) return;
      const token = generation;
      const loadToken = lastClip = request;
      try {
        if (!await renderer.playLabEiraTrial(request.key, speed, () => token === generation && lastClip === loadToken)) {
          if (token === generation && lastClip === loadToken) {
            message.textContent = 'Eira trial could not start.';
            retry.hidden = false;
            status.hidden = false;
          }
          return;
        }
        if (token !== generation || lastClip !== loadToken) return;
        eiraMode = true;
        status.hidden = true;
        deck.style.visibility = 'hidden';
      } catch (error) {
        if (token === generation && lastClip === loadToken) showFailure(token, error);
      }
      return;
    }
    if (eiraMode && !await restart(false)) return;
    const isStunClip = request.key === "stun";
    if ((isStunClip && !stunPreviewReady) || session.battle.result || [...session.battle.player, ...session.battle.enemies].some(unit => unit.hp <= 0)) {
      if (!await restart(false, isStunClip)) return;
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
      session.recordBattleEvent({ type: 'status', targetId: unit.id, abilityName: 'Stun', labStunCue: 'icon' });
    } else if (request.key === 'defeat') {
      unit.hp = 0;
    } else {
      renderer.testLabClip(unit.id, request.key);
    }
    present();
  }
  async function previewStatus(request) {
    if (!ready || !request) return;
    if (!stunPreviewReady || session.battle.result || [...session.battle.player, ...session.battle.enemies].some(unit => unit.hp <= 0)) {
      if (!await restart(false, true)) return;
    }
    if (eiraMode && !await restart(false, true)) return;
    const unit = [...session.battle.player, ...session.battle.enemies][request.fighter];
    if (unit) renderer.playLabStatusPreview(unit.id, request.key);
  }
  function receive(lab, value) {
    void audio?.unlock();
    switch (lab) {
      case 'restart': case 'entry': void restart(); break;
      case 'reset': void restart(false); break;
      case 'clip': renderer?.clearLabStatusPreview(); void testClip(value); break;
      case 'status': void previewStatus(value); break;
      case 'replay': testClip(lastClip); break;
      case 'walk': case 'run':
        testClip({ fighter: 0, key: lab === 'run' ? 'move' : 'walk' });
        testClip({ fighter: 1, key: lab === 'run' ? 'move' : 'walk' });
        break;
      case 'speed': speed = value === .5 ? .5 : 1; if (eiraMode) renderer.setLabEiraSpeed(speed); else if (ready) present(); break;
      case 'effects': effects = value === true; renderer?.setLabEffects(effects); break;
      case 'sound': audio?.configure({ ...originalAudio, effects: value ? originalAudio.effects : 0 }); break;
    }
  }
  function visibility() { audio?.setHidden(document.hidden); }
  function cleanUp() {
    generation++;
    clearInterval(timer);
    clearTimeout(startupTimer);
    renderer?.destroy();
    audio?.dispose();
    gameAudio.setHidden(document.hidden);
    observer?.disconnect();
    window.removeEventListener('resize', positionTools);
    document.removeEventListener('visibilitychange', visibility);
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
  dialog.addEventListener('pointerdown', () => void audio?.unlock());
  const back = document.createElement('button');
  back.type = 'button';
  back.textContent = '‹ Forest Gate';
  back.setAttribute('aria-label', 'Exit Battle Lab and return to Forest Gate');
  Object.assign(back.style, {
    position: 'absolute', left: 'max(10px, env(safe-area-inset-left))', top: 'max(8px, env(safe-area-inset-top))',
    zIndex: '6', border: '1px solid #9a845c', borderRadius: '8px', color: '#ffedcd', background: '#17211bf2',
    minHeight: '44px', padding: '0 12px', font: '600 13px system-ui',
  });
  function exit() {
    cleanUp();
    dialog.remove();
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
  }
  back.addEventListener('click', exit);
  dialog.addEventListener('cancel', event => { event.preventDefault(); exit(); });

  dialog.append(layout, back);
  document.body.append(dialog);
  try { dialog.showModal(); }
  catch { dialog.setAttribute('open', ''); }
  back.focus({ preventScroll: true });
  try {
    positionTools = mountTools(tools, deck, receive);
    window.addEventListener('resize', positionTools);
    if (typeof ResizeObserver === 'function') {
      observer = new ResizeObserver(positionTools);
      observer.observe(layout);
    }
  } catch (error) {
    showFailure(generation, error);
  }
  void restart();
  return true;
}
