const forestGateRoot = document.getElementById('game-root');
const FOREST_GATE_BACKGROUND_ASSET = 'final-assets/expedition/location-backgrounds/forest-gate-route.webp';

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
    const base = context.getImageData(0, 0, width, height);
    const pixels = base.data;
    const mask = new Uint8Array(width * height);
    const yStart = Math.floor(height * 0.58);
    for (let y = yStart; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const index = (y * width + x) * 4;
        const red = pixels[index];
        const green = pixels[index + 1];
        const blue = pixels[index + 2];
        if (blue > 115 && green > 75 && red < 80 && blue > red + 60 && green > red + 40) {
          mask[y * width + x] = 1;
        }
      }
    }

    const water = [];
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    for (let y = yStart + 2; y < height - 2; y += 1) {
      for (let x = 2; x < width - 2; x += 1) {
        const at = y * width + x;
        if (!mask[at]) continue;
        let neighbors = 0;
        for (let dy = -2; dy <= 2; dy += 1) {
          const row = (y + dy) * width + x;
          neighbors += mask[row - 2] + mask[row - 1] + mask[row] + mask[row + 1] + mask[row + 2];
        }
        if (neighbors < 18) continue;
        water.push(x, y);
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }

    screen.prepend(canvas);
    screen.classList.add('background-ready');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!water.length || reduceMotion) return;

    const samples = 8;
    const lookup = new Int32Array((water.length / 2) * samples);
    for (let i = 0; i < water.length; i += 2) {
      const x = water[i];
      const y = water[i + 1];
      const across = x / width;
      const down = y / height;
      let flowX = 1.6;
      let flowY = 0.55;
      if (across < 0.5) {
        flowX = 1.1;
        flowY = 1.35;
      } else if (down < 0.8) {
        flowX = 1.5;
        flowY = 0.4;
      } else if (down < 0.845 && across > 0.72 && across < 0.93) {
        flowX = 0.2;
        flowY = 2.2;
      }
      let sampleX = x;
      let sampleY = y;
      const slot = (i / 2) * samples;
      for (let step = 0; step < samples; step += 1) {
        sampleX -= flowX;
        sampleY -= flowY;
        const ix = Math.round(sampleX);
        const iy = Math.round(sampleY);
        const inside = ix > 1 && iy > yStart && ix < width - 1 && iy < height - 1 && mask[iy * width + ix];
        lookup[slot + step] = inside ? (iy * width + ix) * 4 : (y * width + x) * 4;
      }
    }

    const boxX = minX;
    const boxY = minY;
    const boxW = maxX - minX + 1;
    const boxH = maxY - minY + 1;
    const view = context.getImageData(boxX, boxY, boxW, boxH);
    const destination = view.data;
    const still = new Uint8ClampedArray(destination);
    let frame = 0;

    const draw = (now) => {
      if (!screen.isConnected) return;
      frame = requestAnimationFrame(draw);
      if (document.hidden || screen.classList.contains('forest-map-paused')) return;
      destination.set(still);
      const travel = (now / 420) % samples;
      const first = Math.floor(travel);
      const blend = travel - first;
      const second = (first + 1) % samples;
      for (let i = 0; i < water.length; i += 2) {
        const x = water[i];
        const y = water[i + 1];
        const slot = (i / 2) * samples;
        const from = lookup[slot + first];
        const to = lookup[slot + second];
        const shimmer = 0.9 + 0.1 * Math.sin(now * 0.004 + x * 0.11 + y * 0.04);
        const local = ((y - boxY) * boxW + (x - boxX)) * 4;
        destination[local] = Math.min(255, (pixels[from] * (1 - blend) + pixels[to] * blend) * shimmer);
        destination[local + 1] = Math.min(255, (pixels[from + 1] * (1 - blend) + pixels[to + 1] * blend) * shimmer);
        destination[local + 2] = Math.min(255, (pixels[from + 2] * (1 - blend) + pixels[to + 2] * blend) * shimmer);
      }
      context.putImageData(view, boxX, boxY);
    };
    frame = requestAnimationFrame(draw);
    screen.addEventListener('forest-map-removed', () => cancelAnimationFrame(frame), { once: true });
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
  1: [24, 83.8],
  2: [39.3, 74.5],
  3: [49.5, 69.8], // Left of the bridge lantern so the lamp stays visible.
  4: [78.4, 62.4],
  5: [61.6, 57],
  6: [40, 54.7],
  7: [16.3, 51.2],
  8: [32.1, 44.5],
  9: [51.7, 40.4],
  10: [75.6, 30.6],
});


const FOREST_GATE_FIREFLIES = Object.freeze([
  [21, 28, -1.4, 7.2, 11],
  [77, 31, -4.8, 8.4, -9],
  [33, 43, -2.2, 6.8, 8],
  [69, 49, -6.1, 9.1, 13],
  [17, 61, -3.6, 7.7, -10],
  [83, 66, -0.7, 8.8, 7],
  [42, 73, -5.3, 7.1, 12],
  [62, 82, -2.9, 9.4, -8],
]);

function buildAmbientEffects() {
  const fireflies = FOREST_GATE_FIREFLIES.map(([x, y, delay, duration, driftX]) => `
    <i class="forest-map-firefly" style="--spark-x:${x}%;--spark-y:${y}%;--spark-delay:${delay}s;--spark-duration:${duration}s;--spark-drift-x:${driftX}px"></i>
  `).join('');
  return `
    <div class="forest-map-effects" aria-hidden="true">
      <i class="forest-map-mist mist-high"></i>
      <i class="forest-map-mist mist-low"></i>
      ${fireflies}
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
