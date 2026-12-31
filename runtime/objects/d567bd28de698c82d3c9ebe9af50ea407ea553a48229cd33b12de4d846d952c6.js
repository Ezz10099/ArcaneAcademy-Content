const forestGateRoot = document.getElementById('game-root');
const FOREST_GATE_BACKGROUND_ASSET = 'final-assets/expedition/location-backgrounds/forest-gate-base.webp';

function mountCanvasForestBackground(screen) {
  const source = new Image();
  source.decoding = 'async';
  source.fetchPriority = 'high';

  const paintAndMount = () => {
    if (!screen.isConnected || !source.naturalWidth || screen.querySelector('.forest-map-background')) return;

    const canvas = document.createElement('canvas');
    canvas.className = 'forest-map-background';
    const width = source.naturalWidth;
    const height = source.naturalHeight;
    canvas.width = width;
    canvas.height = height;
    canvas.setAttribute('aria-hidden', 'true');
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) return;

    context.drawImage(source, 0, 0, width, height);
    screen.prepend(canvas);
    screen.classList.add('background-ready');
  };

  source.src = FOREST_GATE_BACKGROUND_ASSET;

  if (typeof source.decode === 'function') {
    source.decode().then(paintAndMount).catch(() => {
      if (source.complete && source.naturalWidth) paintAndMount();
      else source.addEventListener('load', paintAndMount, { once: true });
    });
  } else if (source.complete && source.naturalWidth) {
    paintAndMount();
  } else {
    source.addEventListener('load', paintAndMount, { once: true });
  }
}

const FOREST_GATE_STAGE_POSITIONS = Object.freeze({
  // Portal feet on the road and the Stage 10 label at the gate threshold.
  1: [21, 81.5],
  2: [38.8, 75.3],
  3: [55.5, 68.7], // Tucked partly behind the bridge lantern.
  4: [77, 61.8],
  5: [60, 56],
  6: [38, 54],
  7: [15.5, 49.8],
  8: [32.1, 44.5],
  9: [51.7, 40.4],
  10: [75.6, 30.6],
});


// Painted light sources, as [left %, top %, size %, warm].
const FOREST_GATE_GLOWS = Object.freeze([
  [61, 24.2, 13, 1], [89.4, 24.2, 13, 1], [27.6, 38.6, 12, 1],
  [75.7, 11.4, 15, 0], [44.7, 30.5, 11, 0], [81.5, 45.2, 11, 0], [88.3, 61, 12, 0],
]);

// [left %, top %, delay s, duration s, drift px]
const FOREST_GATE_LEAVES = Object.freeze([
  [8, 14, -2, 15, 90], [30, 8, -9, 19, 60], [92, 34, -5, 17, -80],
  [4, 48, -13, 21, 70], [96, 58, -16, 18, -60],
]);

// The painting is sliced into layers. Positions are percentages of the painting.
// River sheets: [left, top, width, height]
const FOREST_GATE_RIVERS = Object.freeze([[63.194, 73.307, 34.375, 19.987], [19.329, 63.086, 23.38, 7.487]]);

// Tree layers: [name, left, top, width, height, pivot x, pivot y, degrees, drift %, seconds, delay]
const FOREST_GATE_TREES = Object.freeze([
  ["canopy", 0.0, 0.0, 100.0, 18.424, 0.0, 0.0, 0.43, 0.324, 4.6, 0],
  ["oak", 0.0, 15.885, 24.19, 27.865, 0.0, 52.8, 1.19, 1.172, 4.1, -1.3],
  ["bough", 0.0, 61.589, 16.898, 11.654, 0.0, 58.1, 1.75, 1.438, 3.3, -0.6],
  ["pines-gate", 16.898, 15.234, 34.259, 16.992, 52.03, 98.08, 1.11, 0.709, 3.9, -2.1],
  ["pines-left", 0.0, 41.211, 23.032, 26.823, 30.15, 98.79, 0.9, 1.407, 3.5, -0.9],
  ["pines-right", 82.87, 33.268, 17.13, 20.833, 56.76, 98.44, 1.2, 1.892, 3.7, -2.6],
  ["pines-far", 16.667, 5.794, 83.333, 29.297, 77.22, 100.22, 0.24, 0.146, 5.2, -1.7],
  ["fern-left", 0.0, 75.846, 55.671, 24.154, 0.0, 100.0, 0.81, 0.655, 3.1, -0.4],
  ["fern-right", 69.213, 84.831, 30.787, 15.169, 100.0, 100.0, 1.39, 1.053, 3.4, -1.9]
]);

function buildAmbientEffects() {
  const glows = FOREST_GATE_GLOWS.map(([x, y, size, warm], index) => `
    <i class="forest-map-glow${warm ? ' warm' : ''}" style="left:${x}%;top:${y}%;width:${size}%;animation-delay:${-index * 0.7}s"></i>
  `).join('');
  const leaves = FOREST_GATE_LEAVES.map(([x, y, delay, duration, drift]) => `
    <i class="forest-map-leaf" style="left:${x}%;top:${y}%;--leaf-drift:${drift}px;animation-delay:${delay}s;animation-duration:${duration}s"></i>
  `).join('');
  const art = 'final-assets/expedition/location-backgrounds/forest-gate';
  const rivers = FOREST_GATE_RIVERS.map(([x, y, w, h], index) => `
    <div class="forest-map-river" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%"><div><img src="${art}-river-${index + 1}.webp" alt=""></div></div>
  `).join('');
  const trees = FOREST_GATE_TREES.map(([name, x, y, w, h, px, py, turn, drift, seconds, delay]) => `
    <img class="forest-map-tree" src="${art}-tree-${name}.webp" alt="" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%;transform-origin:${px}% ${py}%;--turn:${turn}deg;--drift:${drift}%;animation-duration:${seconds}s;animation-delay:${delay}s">
  `).join('');
  return `
    <div class="forest-map-effects" aria-hidden="true">
      ${rivers}
      ${trees}
      <i class="forest-map-mist mist-high"></i>
      <i class="forest-map-mist mist-low"></i>
      ${glows}
      ${leaves}
    </div>
  `;
}

function stageNumberFromElement(element) {
  const match = element?.dataset.stage?.match(/forest-gate-(\d+)$/);
  return match ? Number(match[1]) : null;
}

function buildStageNode(stageNumber, currentStage, clearedStages, developerMode) {
  const state = clearedStages.has(stageNumber)
    ? 'cleared'
    : stageNumber === currentStage
      ? 'current'
      : developerMode ? 'available' : 'locked';
  const [x, y] = FOREST_GATE_STAGE_POSITIONS[stageNumber];
  const playable = state === 'current' || developerMode;
  const stateText = state === 'current' ? 'Current stage' : state === 'cleared' ? (developerMode ? 'Cleared stage. Replay available' : 'Cleared stage. Replay unavailable') : developerMode ? 'Available stage' : 'Locked stage';

  const assetState = state === 'locked' ? 'locked' : 'available';
  const gate = stageNumber === 10;
  const clearedMark = state === 'cleared'
    ? '<img class="forest-map-cleared-mark" src="final-assets/expedition/stage-nodes/stage-node-cleared-mark.png" alt="">'
    : '';

  return `
    <button class="forest-map-stage ${state} ${playable ? 'playable' : ''}${gate ? ' gate-landmark' : ''}"
      type="button"
      ${playable ? `data-map-stage="forest-gate-${stageNumber}"` : state === 'locked' ? `data-map-locked="${stageNumber}"` : 'disabled'}
      style="--stage-x:${x}%;--stage-y:${y}%;"
      aria-label="Stage 1-${stageNumber}.${gate ? ' Forest Gate boss.' : ''} ${stateText}."${state === 'current' ? ' aria-current="step"' : ''}>
      ${gate ? clearedMark : `<span class="forest-map-node-art">
        <img class="forest-map-node-image" src="final-assets/expedition/stage-nodes/stage-node-normal-${assetState}.png" alt="">
        ${clearedMark}
      </span>`}
      <span class="forest-map-stage-number">1-${stageNumber}</span>
    </button>
  `;
}

// Light each portal throws on the road, drawn beneath all of the nodes.
function buildStageSpill(stageNumber, currentStage, clearedStages, developerMode) {
  const [x, y] = FOREST_GATE_STAGE_POSITIONS[stageNumber];
  const state = stageNumber === currentStage
    ? 'current'
    : clearedStages.has(stageNumber) || developerMode ? '' : 'locked';
  const warm = stageNumber === 8 ? ' warm' : '';
  return `<i class="forest-map-spill ${state}${warm}" style="--stage-x:${x}%;--stage-y:${y}%" aria-hidden="true"></i>`;
}

function enhanceForestGate() {
  const screen = forestGateRoot?.querySelector('.expedition-location-screen:not([data-forest-map-enhanced])');
  if (!screen) return;

  const locationTitle = screen.querySelector('.location-header h1')?.textContent?.trim();
  if (locationTitle !== 'Forest Gate') return;

  const currentElement = screen.querySelector('.location-stage-node.current');
  const currentStage = stageNumberFromElement(currentElement);
  const completedLocation = screen.querySelector('.location-completion')?.textContent.trim() === '100%';
  const developerMode = screen.dataset.developerMode === 'true';
  const clearedStages = new Set((screen.dataset.clearedStages || '').split(',').filter(Boolean).map(Number));
  const visibleStages = Array.from({ length: 10 }, (_, index) => index + 1);

  screen.dataset.forestMapEnhanced = 'true';
  screen.classList.add('forest-gate-map-screen');
  screen.style.setProperty('--forest-map-art', `url("${FOREST_GATE_BACKGROUND_ASSET}")`);
  const mapButton = screen.querySelector('[data-action="open-chapter-map"]');
  if (mapButton) {
    mapButton.textContent = 'Map';
    mapButton.setAttribute('aria-label', 'Region Map');
  }

  const stagePanel = screen.querySelector('.location-stage-panel');
  if (completedLocation && !developerMode) stagePanel?.remove();
  else if (stagePanel?.querySelector('[data-view="HEROES"]')) stagePanel.querySelector('.challenge-button')?.remove();

  arrangeForestGateControls(screen, clearedStages);

  screen.querySelector('.location-route-area').outerHTML = `
    ${buildAmbientEffects()}
    <div class="forest-map-vignette" aria-hidden="true"></div>
    <section class="forest-map-route" aria-label="Forest Gate stage route">
      ${visibleStages.slice(0, 9).map((stageNumber) => buildStageSpill(stageNumber, currentStage, clearedStages, developerMode)).join('')}
      ${visibleStages.map((stageNumber) => buildStageNode(stageNumber, currentStage, clearedStages, developerMode)).join('')}
      <img class="forest-map-lamp" src="final-assets/expedition/location-backgrounds/forest-gate-bridge-lamp.webp" alt="" aria-hidden="true">
      <i class="forest-map-glow lamp-glow" aria-hidden="true"></i>
    </section>
    <div class="forest-map-toast" role="status" aria-live="polite"></div>
  `;

  mountCanvasForestBackground(screen);

  forestGateRoot.querySelector('.activity-log')?.remove();
}

// Stack the side buttons in one narrow column and show the cleared count.
function arrangeForestGateControls(screen, clearedStages) {
  const count = screen.querySelector('.location-completion');
  if (count) {
    count.textContent = `${clearedStages.size}/10`;
    count.setAttribute('aria-label', `${clearedStages.size} of 10 stages cleared`);
  }

  const side = document.createElement('div');
  side.className = 'forest-side';
  const add = (selector) => {
    const control = screen.querySelector(selector);
    if (control) side.append(control);
    return control;
  };
  add('.acquisition-launch');
  add('.quest-map-shortcut');
  add('[data-action="open-chapter-map"]');
  const lab = add('[data-action="open-forest-gate-battle-lab"]');
  if (lab) lab.insertAdjacentHTML('beforebegin', '<span class="forest-side-dev" aria-hidden="true">DEV</span>');
  screen.append(side);
}

function selectStageAndOpenBattle(stageId) {
  const selectBridge = document.createElement('button');
  selectBridge.type = 'button';
  selectBridge.hidden = true;
  selectBridge.dataset.stage = stageId;
  forestGateRoot.appendChild(selectBridge);
  selectBridge.click();
}

function showLockedMessage(stageNumber) {
  const toast = forestGateRoot.querySelector('.forest-map-toast');
  if (!toast) return;
  toast.textContent = `Clear Stage 1-${stageNumber - 1} to unlock this stage.`;
  toast.classList.add('visible');
  window.clearTimeout(showLockedMessage.timeoutId);
  showLockedMessage.timeoutId = window.setTimeout(() => toast.classList.remove('visible'), 2200);
}

if (forestGateRoot) {
  forestGateRoot.addEventListener('click', (event) => {
    const playableStage = event.target.closest('.forest-map-stage.playable');
    if (playableStage) {
      event.preventDefault();
      event.stopImmediatePropagation();
      selectStageAndOpenBattle(playableStage.dataset.mapStage);
      return;
    }

    const lockedStage = event.target.closest('.forest-map-stage.locked');
    if (lockedStage) {
      event.preventDefault();
      event.stopImmediatePropagation();
      showLockedMessage(Number(lockedStage.dataset.mapLocked));
    }
  }, true);

  new MutationObserver(enhanceForestGate).observe(forestGateRoot, { childList: true, subtree: true });
  enhanceForestGate();
}
