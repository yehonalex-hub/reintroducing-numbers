import { CATEGORIES, getCategoriesForNumber, getFactorizationString } from './numbers-data.js';
import { soundEngine } from './audio.js';

// ── Translations ────────────────────────────────────────────────────────
const I18N = {
  en: {
    brand: 'REINTRODUCING NUMBERS',
    scrollHint: 'Scroll or press ← →',
    indexBtn: 'Index',
    drawerTitle: `Index — ${CATEGORIES.length} Families`,
    factorization: 'Prime factors',
    binary: 'Binary',
    belongsTo: 'Member of these families',
    backToFamily: 'Return to family',
    clickHint: 'Click any integer to inspect its mathematical DNA',
    exitZen: 'Exit Cinema (Z)',
  },
  he: {
    brand: 'מציגים מחדש את המספרים',
    scrollHint: 'גלול או לחץ ← →',
    indexBtn: 'אינדקס',
    drawerTitle: `אינדקס — ${CATEGORIES.length} משפחות`,
    factorization: 'פירוק לגורמים',
    binary: 'ייצוג בינארי',
    belongsTo: 'שייך למשפחות הבאות',
    backToFamily: 'חזרה למשפחה',
    clickHint: 'לחץ על כל מספר בגריד כדי לחקור את התכונות שלו',
    exitZen: 'יציאה מקולנוע (Z)',
  },
};

// ── Color Utilities ─────────────────────────────────────────────────────
function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

// ── App State ───────────────────────────────────────────────────────────
const GRID_SIZES = [10, 15, 20];
const SPEEDS = [1, 1.5, 2, 0.5];

const state = {
  lang: 'en',
  gridCols: 10,
  maxN: 100,
  categoryIndex: 0,
  playing: true,
  speedIdx: 0,
  zen: false,
  inspectedNum: null,
  holdDurationMs: 2800,
  elapsedInHold: 0,
  inResetBeat: false,
  resetBeatElapsed: 0,
  lastFrameTs: 0,
  activeSet: new Set(),
  currentColorRgb: hexToRgb(CATEGORIES[0].color),
  // Persistent interruptible spring-physics tiles
  tiles: [],
};

// ── DOM References ──────────────────────────────────────────────────────
const parallaxBg = document.getElementById('parallax-bg');
const parallaxGlyph = document.getElementById('parallax-glyph');

const gridFrame = document.getElementById('grid-frame');
const numberGrid = document.getElementById('number-grid');
const canvas = document.getElementById('tile-canvas');
const ctx = canvas.getContext('2d');

const familyPanel = document.getElementById('family-panel');
const inspectorPanel = document.getElementById('inspector-panel');
const btnInspectorBack = document.getElementById('btn-inspector-back');
const inspectorBackLabel = document.getElementById('inspector-back-label');
const inspectorNum = document.getElementById('inspector-num');
const inspectorFactors = document.getElementById('inspector-factors');
const inspectorBinary = document.getElementById('inspector-binary');
const inspectorChips = document.getElementById('inspector-chips');

const chapterNum = document.getElementById('chapter-num');
const chapterTotal = document.getElementById('chapter-total');
const titleActive = document.getElementById('title-active');
const titleGhost = document.getElementById('title-ghost');
const zenTitle = document.getElementById('zen-title');
const metaFormula = document.getElementById('meta-formula');
const metaDesc = document.getElementById('meta-desc');
const matchCount = document.getElementById('match-count');
const matchTotal = document.getElementById('match-total');
const progressFill = document.getElementById('progress-fill');

const btnPrev = document.getElementById('btn-prev');
const btnPlay = document.getElementById('btn-play');
const btnNext = document.getElementById('btn-next');
const btnSpeed = document.getElementById('btn-speed');
const btnDrawer = document.getElementById('btn-drawer');
const btnDrawerClose = document.getElementById('btn-drawer-close');
const drawer = document.getElementById('categories-drawer');
const drawerList = document.getElementById('drawer-list');
const scrollRail = document.getElementById('scroll-rail');

const btnGridSize = document.getElementById('btn-grid-size');
const btnLang = document.getElementById('btn-lang');
const btnSound = document.getElementById('btn-sound');
const btnZen = document.getElementById('btn-zen');
const btnZenExit = document.getElementById('btn-zen-exit');

let cellElements = [];
let railTicks = [];

// ── Grid & Canvas Setup ─────────────────────────────────────────────────
function buildGrid() {
  state.maxN = state.gridCols * state.gridCols;
  document.documentElement.style.setProperty('--grid-cols', String(state.gridCols));
  matchTotal.textContent = `/ ${state.maxN}`;
  numberGrid.innerHTML = '';
  cellElements = [];

  const frag = document.createDocumentFragment();
  for (let n = 1; n <= state.maxN; n++) {
    const cell = document.createElement('div');
    cell.className = 'cell';
    cell.textContent = String(n);
    cell.dataset.num = String(n);
    cell.setAttribute('role', 'gridcell');
    cell.addEventListener('click', () => openInspector(n));
    frag.appendChild(cell);
    cellElements.push(cell);
  }
  numberGrid.appendChild(frag);
  resizeCanvas();
  renderDrawer();
}

function buildScrollRail() {
  scrollRail.innerHTML = '';
  railTicks = [];
  CATEGORIES.forEach((cat, idx) => {
    const tick = document.createElement('button');
    tick.className = 'rail-tick';
    tick.title = state.lang === 'he' ? cat.nameHe : cat.nameEn;
    tick.setAttribute('aria-label', tick.title);
    tick.addEventListener('click', () => {
      const dir = idx >= state.categoryIndex ? 1 : -1;
      applyCategory(idx, { dir, animate: true, playSound: true });
    });
    scrollRail.appendChild(tick);
    railTicks.push(tick);
  });
}

function resizeCanvas() {
  const rect = gridFrame.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function numToGridPos(n) {
  const idx = n - 1;
  return {
    col: idx % state.gridCols,
    row: Math.floor(idx / state.gridCols),
  };
}

// ── Interruptible Spring-Physics Tile Retargeting ───────────────────────
// Reassigns live tiles in-place from their exact current (x, y, rgb) so
// rapid scrubbing/clicking mid-flight never snaps or freezes.
function retargetTiles(nextSet, nextColor, instant = false) {
  const targets = Array.from(nextSet).map((n) => ({ n, ...numToGridPos(n) }));

  if (instant) {
    state.tiles = targets.map((t) => ({
      x: t.col,
      y: t.row,
      vx: 0,
      vy: 0,
      targetCol: t.col,
      targetRow: t.row,
      r: nextColor.r,
      g: nextColor.g,
      b: nextColor.b,
      targetR: nextColor.r,
      targetG: nextColor.g,
      targetB: nextColor.b,
      alpha: 0.92,
      targetAlpha: 0.92,
      trail: [],
      dying: false,
    }));
    return;
  }

  // Gather currently living tiles
  const living = state.tiles.filter((t) => !t.dying && t.alpha > 0.05);

  if (targets.length === 0) {
    // Reset beat: fade all living tiles gently in place
    for (const tile of living) {
      tile.dying = true;
      tile.targetAlpha = 0;
    }
    return;
  }

  if (living.length === 0) {
    // Spawning from blank grid
    state.tiles = targets.map((t) => ({
      x: t.col,
      y: t.row,
      vx: 0,
      vy: 0,
      targetCol: t.col,
      targetRow: t.row,
      r: nextColor.r,
      g: nextColor.g,
      b: nextColor.b,
      targetR: nextColor.r,
      targetG: nextColor.g,
      targetB: nextColor.b,
      alpha: 0.01,
      targetAlpha: 0.92,
      trail: [],
      dying: false,
    }));
    return;
  }

  const usedLiving = new Set();
  const nextTiles = [];

  // 1. First claim living tiles already very close to a target (minimal travel)
  const unmatchedTargets = [];
  for (const target of targets) {
    let exactMatch = null;
    for (let i = 0; i < living.length; i++) {
      if (usedLiving.has(i)) continue;
      const tile = living[i];
      if (Math.hypot(tile.x - target.col, tile.y - target.row) < 0.35) {
        exactMatch = i;
        break;
      }
    }
    if (exactMatch !== null) {
      usedLiving.add(exactMatch);
      const tile = living[exactMatch];
      tile.targetCol = target.col;
      tile.targetRow = target.row;
      tile.targetR = nextColor.r;
      tile.targetG = nextColor.g;
      tile.targetB = nextColor.b;
      tile.targetAlpha = 0.92;
      tile.dying = false;
      nextTiles.push(tile);
    } else {
      unmatchedTargets.push(target);
    }
  }

  // 2. Match remaining targets to nearest unused living tile; split if we need more tiles
  for (const target of unmatchedTargets) {
    let bestIdx = -1;
    let bestDist = Infinity;

    for (let i = 0; i < living.length; i++) {
      if (usedLiving.has(i)) continue;
      const d = Math.hypot(living[i].x - target.col, living[i].y - target.row);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }

    if (bestIdx !== -1) {
      usedLiving.add(bestIdx);
      const tile = living[bestIdx];
      tile.targetCol = target.col;
      tile.targetRow = target.row;
      tile.targetR = nextColor.r;
      tile.targetG = nextColor.g;
      tile.targetB = nextColor.b;
      tile.targetAlpha = 0.92;
      tile.dying = false;
      nextTiles.push(tile);
    } else {
      // Split from nearest living tile's live position
      let donor = living[0];
      let donorDist = Infinity;
      for (const tile of living) {
        const d = Math.hypot(tile.x - target.col, tile.y - target.row);
        if (d < donorDist) {
          donorDist = d;
          donor = tile;
        }
      }
      nextTiles.push({
        x: donor.x,
        y: donor.y,
        vx: donor.vx * 0.5,
        vy: donor.vy * 0.5,
        targetCol: target.col,
        targetRow: target.row,
        r: donor.r,
        g: donor.g,
        b: donor.b,
        targetR: nextColor.r,
        targetG: nextColor.g,
        targetB: nextColor.b,
        alpha: Math.max(0.25, donor.alpha * 0.7),
        targetAlpha: 0.92,
        trail: [],
        dying: false,
      });
    }
  }

  // 3. Excess living tiles smoothly glide into the nearest target and dissolve
  for (let i = 0; i < living.length; i++) {
    if (usedLiving.has(i)) continue;
    const tile = living[i];
    let bestTarget = targets[0];
    let bestDist = Infinity;
    for (const t of targets) {
      const d = Math.hypot(tile.x - t.col, tile.y - t.row);
      if (d < bestDist) {
        bestDist = d;
        bestTarget = t;
      }
    }
    tile.targetCol = bestTarget.col;
    tile.targetRow = bestTarget.row;
    tile.targetR = nextColor.r;
    tile.targetG = nextColor.g;
    tile.targetB = nextColor.b;
    tile.targetAlpha = 0;
    tile.dying = true;
    nextTiles.push(tile);
  }

  state.tiles = nextTiles;
}

// ── Odometer Number Counter Helper ──────────────────────────────────────
function animateOdometer(el, newValue, dir = 1) {
  if (el.textContent === newValue) return;
  el.textContent = newValue;
  el.classList.remove('tick-up', 'tick-down');
  void el.offsetWidth;
  el.classList.add(dir >= 0 ? 'tick-up' : 'tick-down');
}

// ── Category Switching with Directional Slide ───────────────────────────
function applyCategory(index, { dir = 1, animate = true, playSound = true } = {}) {
  const safeIdx = ((index % CATEGORIES.length) + CATEGORIES.length) % CATEGORIES.length;
  const cat = CATEGORIES[safeIdx];
  const nextSet = cat.compute(state.maxN);
  const nextColor = hexToRgb(cat.color);

  state.categoryIndex = safeIdx;
  state.activeSet = nextSet;
  state.currentColorRgb = nextColor;
  state.elapsedInHold = 0;
  state.inResetBeat = false;

  // Single dynamic accent variable
  document.documentElement.style.setProperty('--accent', cat.color);

  // Directional Title Transition
  const nextTitle = state.lang === 'he' ? cat.nameHe : cat.nameEn;
  zenTitle.textContent = nextTitle;

  if (animate && titleActive.textContent !== nextTitle) {
    titleGhost.textContent = titleActive.textContent;
    titleGhost.className = 'display-title title-ghost leaving-start';

    titleActive.className = `display-title title-active ${dir >= 0 ? 'enter-forward' : 'enter-backward'}`;
    titleActive.textContent = nextTitle;

    void titleActive.offsetWidth;
    titleGhost.className = `display-title title-ghost ${dir >= 0 ? 'leave-forward' : 'leave-backward'}`;
    titleActive.className = 'display-title title-active';
  } else {
    titleActive.textContent = nextTitle;
  }

  // Rolling Number Counters + Copy
  animateOdometer(chapterNum, pad2(safeIdx + 1), dir);
  animateOdometer(matchCount, String(nextSet.size), dir);
  metaFormula.textContent = cat.formula;
  metaDesc.textContent = state.lang === 'he' ? cat.descHe : cat.descEn;

  if (state.inspectedNum === null) {
    parallaxGlyph.textContent = pad2(safeIdx + 1);
  }

  // Active cell numeral contrast
  for (let i = 0; i < cellElements.length; i++) {
    cellElements[i].classList.toggle('is-active', nextSet.has(i + 1));
  }

  // Sync Drawer & Scroll Rail
  document.querySelectorAll('.drawer-item').forEach((el, idx) => {
    el.classList.toggle('active', idx === safeIdx);
  });
  railTicks.forEach((tick, idx) => {
    tick.classList.toggle('active', idx === safeIdx);
  });

  // Interruptible physics retarget
  retargetTiles(nextSet, nextColor, !animate);

  if (playSound) {
    soundEngine.playTransition(safeIdx, nextSet.size);
  }
}

function triggerResetBeat() {
  state.inResetBeat = true;
  state.resetBeatElapsed = 0;
  state.activeSet = new Set();

  for (let i = 0; i < cellElements.length; i++) {
    cellElements[i].classList.remove('is-active');
  }

  retargetTiles(new Set(), state.currentColorRgb, false);
}

// ── Physics & Render Loop (60-120fps Interruptible) ─────────────────────
function stepAndRender(now) {
  if (!state.lastFrameTs) state.lastFrameTs = now;
  const rawDt = (now - state.lastFrameTs) / 1000;
  const dt = Math.min(rawDt, 0.032); // Clamp for rock-solid spring stability
  state.lastFrameTs = now;

  const speed = SPEEDS[state.speedIdx];

  // Advance auto-play clock (pauses cleanly while inspecting a number)
  if (state.playing && state.inspectedNum === null) {
    if (state.inResetBeat) {
      state.resetBeatElapsed += rawDt * 1000 * speed;
      progressFill.style.width = '0%';
      if (state.resetBeatElapsed >= 850) {
        applyCategory(0, { dir: 1, animate: true, playSound: true });
      }
    } else {
      state.elapsedInHold += rawDt * 1000 * speed;
      const pct = Math.min(100, (state.elapsedInHold / state.holdDurationMs) * 100);
      progressFill.style.width = `${pct}%`;

      if (state.elapsedInHold >= state.holdDurationMs) {
        if (state.categoryIndex === CATEGORIES.length - 1) {
          triggerResetBeat();
        } else {
          applyCategory(state.categoryIndex + 1, { dir: 1, animate: true, playSound: true });
        }
      }
    }
  }

  // Update spring physics & draw Canvas
  const width = gridFrame.clientWidth;
  const height = gridFrame.clientHeight;
  if (width > 0 && height > 0) {
    const cellW = width / state.gridCols;
    const cellH = height / state.gridCols;
    const stiffness = 155;
    const damping = 21.5;
    const colorRate = 1 - Math.exp(-9.5 * dt);
    const alphaRate = 1 - Math.exp(-8.5 * dt);

    ctx.clearRect(0, 0, width, height);

    const aliveTiles = [];

    for (const tile of state.tiles) {
      // Critically-damped spring acceleration
      const ax = (tile.targetCol - tile.x) * stiffness - tile.vx * damping;
      const ay = (tile.targetRow - tile.y) * stiffness - tile.vy * damping;
      tile.vx += ax * dt;
      tile.vy += ay * dt;
      tile.x += tile.vx * dt;
      tile.y += tile.vy * dt;

      // Smooth color & opacity damping
      tile.r += (tile.targetR - tile.r) * colorRate;
      tile.g += (tile.targetG - tile.g) * colorRate;
      tile.b += (tile.targetB - tile.b) * colorRate;
      tile.alpha += (tile.targetAlpha - tile.alpha) * alphaRate;

      // Prune fully dissolved tiles
      if (tile.dying && tile.alpha < 0.015) continue;
      aliveTiles.push(tile);

      const px = tile.x * cellW;
      const py = tile.y * cellH;
      const velocity = Math.hypot(tile.vx, tile.vy);

      // Luminous motion-blur trail while gliding
      if (velocity > 0.25 && tile.alpha > 0.08) {
        tile.trail.push({ x: px, y: py, r: tile.r, g: tile.g, b: tile.b, alpha: tile.alpha });
        if (tile.trail.length > 7) tile.trail.shift();
      } else if (tile.trail.length > 0) {
        tile.trail.shift();
      }

      for (let i = 0; i < tile.trail.length; i++) {
        const pt = tile.trail[i];
        const ratio = (i + 1) / (tile.trail.length + 1);
        const ta = pt.alpha * ratio * 0.22;
        ctx.fillStyle = `rgba(${Math.round(pt.r)}, ${Math.round(pt.g)}, ${Math.round(pt.b)}, ${ta})`;
        ctx.fillRect(pt.x - 0.5, pt.y - 0.5, cellW + 1, cellH + 1);
      }

      // Render glowing tile
      const cr = Math.round(tile.r);
      const cg = Math.round(tile.g);
      const cb = Math.round(tile.b);

      ctx.save();
      ctx.shadowColor = `rgba(${cr}, ${cg}, ${cb}, ${tile.alpha * 0.45})`;
      ctx.shadowBlur = velocity > 0.4 ? 18 : 11;
      ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${tile.alpha})`;
      ctx.fillRect(px + 0.5, py + 0.5, cellW - 1, cellH - 1);
      ctx.restore();
    }

    state.tiles = aliveTiles;
  }

  requestAnimationFrame(stepAndRender);
}

// ── Inline Expanding Number Inspector (with Animated Undo) ──────────────
function openInspector(n) {
  soundEngine.playCellClick(n);

  // Clear previous inspected outline
  if (state.inspectedNum !== null && cellElements[state.inspectedNum - 1]) {
    cellElements[state.inspectedNum - 1].classList.remove('is-inspected');
  }
  state.inspectedNum = n;
  if (cellElements[n - 1]) cellElements[n - 1].classList.add('is-inspected');

  // If in Zen mode, exit cleanly so user sees the editorial inspector
  if (state.zen) setZenMode(false);

  const activeCat = CATEGORIES[state.categoryIndex];
  inspectorBackLabel.textContent = state.lang === 'he'
    ? `חזרה אל ${activeCat.nameHe}`
    : `Back to ${activeCat.nameEn}`;

  inspectorNum.textContent = String(n);
  parallaxGlyph.textContent = String(n);
  inspectorFactors.textContent = getFactorizationString(n);
  inspectorBinary.textContent = `${n.toString(2)}₂`;

  const matches = getCategoriesForNumber(n, state.maxN);
  inspectorChips.innerHTML = '';
  for (const cat of matches) {
    const idx = CATEGORIES.indexOf(cat);
    const chip = document.createElement('button');
    chip.className = 'prop-chip';
    chip.innerHTML = `
      <span class="chip-dot" style="background:${cat.color}; box-shadow:0 0 8px ${cat.color};"></span>
      <span>${state.lang === 'he' ? cat.nameHe : cat.nameEn}</span>
    `;
    chip.addEventListener('click', () => {
      const dir = idx >= state.categoryIndex ? 1 : -1;
      closeInspector();
      applyCategory(idx, { dir, animate: true, playSound: true });
    });
    inspectorChips.appendChild(chip);
  }

  familyPanel.classList.add('hidden');
  inspectorPanel.classList.remove('hidden');
}

function closeInspector() {
  if (state.inspectedNum !== null && cellElements[state.inspectedNum - 1]) {
    cellElements[state.inspectedNum - 1].classList.remove('is-inspected');
  }
  state.inspectedNum = null;
  parallaxGlyph.textContent = pad2(state.categoryIndex + 1);
  inspectorPanel.classList.add('hidden');
  familyPanel.classList.remove('hidden');
}

// ── Drawer, Language & Mode Helpers ─────────────────────────────────────
function renderDrawer() {
  drawerList.innerHTML = '';
  CATEGORIES.forEach((cat, idx) => {
    const count = cat.compute(state.maxN).size;
    const item = document.createElement('button');
    item.className = 'drawer-item' + (idx === state.categoryIndex ? ' active' : '');
    item.innerHTML = `
      <span class="drawer-item-left">
        <span class="drawer-num">${pad2(idx + 1)}</span>
        <span class="drawer-swatch" style="background:${cat.color}; box-shadow:0 0 8px ${cat.color}88;"></span>
        <span class="drawer-name">${state.lang === 'he' ? cat.nameHe : cat.nameEn}</span>
      </span>
      <span class="drawer-count">${count}</span>
    `;
    item.addEventListener('click', () => {
      const dir = idx >= state.categoryIndex ? 1 : -1;
      if (state.inspectedNum !== null) closeInspector();
      applyCategory(idx, { dir, animate: true, playSound: true });
      if (window.innerWidth < 960) drawer.classList.add('hidden');
    });
    drawerList.appendChild(item);
  });
}

function applyLanguage(lang) {
  state.lang = lang;
  const isHe = lang === 'he';
  document.documentElement.lang = isHe ? 'he' : 'en';
  document.documentElement.dir = isHe ? 'rtl' : 'ltr';
  document.body.classList.toggle('lang-he', isHe);
  btnLang.textContent = isHe ? 'EN' : 'עב';

  const dict = I18N[lang];
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (dict[key]) el.textContent = dict[key];
  });

  const cat = CATEGORIES[state.categoryIndex];
  const titleText = isHe ? cat.nameHe : cat.nameEn;
  titleActive.textContent = titleText;
  zenTitle.textContent = titleText;
  metaDesc.textContent = isHe ? cat.descHe : cat.descEn;

  if (state.inspectedNum !== null) {
    openInspector(state.inspectedNum);
  }
  renderDrawer();
  railTicks.forEach((tick, idx) => {
    const label = isHe ? CATEGORIES[idx].nameHe : CATEGORIES[idx].nameEn;
    tick.title = label;
    tick.setAttribute('aria-label', label);
  });
}

function setPlaying(playing) {
  state.playing = playing;
  btnPlay.dataset.playing = String(playing);
}

function setZenMode(enabled) {
  state.zen = enabled;
  document.body.classList.toggle('zen-mode', enabled);
  btnZenExit.classList.toggle('hidden', !enabled);
  if (enabled) drawer.classList.add('hidden');
  setTimeout(resizeCanvas, 460);
}

// ── Magnetic Buttons Setup ──────────────────────────────────────────────
function initMagneticButtons() {
  document.querySelectorAll('.magnetic').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const rect = el.getBoundingClientRect();
      const dx = ((e.clientX - rect.left) / rect.width - 0.5) * 8;
      const dy = ((e.clientY - rect.top) / rect.height - 0.5) * 8;
      el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    });
    el.addEventListener('pointerleave', () => {
      el.style.transform = '';
    });
  });
}

// ── Mouse Spotlight & Parallax Depth ────────────────────────────────────
gridFrame.addEventListener('pointermove', (e) => {
  const rect = gridFrame.getBoundingClientRect();
  gridFrame.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
  gridFrame.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
  gridFrame.style.setProperty('--spot-opacity', '1');
});

gridFrame.addEventListener('pointerleave', () => {
  gridFrame.style.setProperty('--spot-opacity', '0');
});

window.addEventListener('pointermove', (e) => {
  const nx = (e.clientX / window.innerWidth) - 0.5;
  const ny = (e.clientY / window.innerHeight) - 0.5;
  parallaxBg.style.transform = `translate3d(${(-nx * 26).toFixed(1)}px, ${(-ny * 18).toFixed(1)}px, 0)`;
});

// ── Scroll-Driven Chapter Scrubbing ─────────────────────────────────────
let wheelAccum = 0;
let lastWheelStepTs = 0;

window.addEventListener(
  'wheel',
  (e) => {
    if (!drawer.classList.contains('hidden') && drawer.contains(e.target)) return;
    if (Math.abs(e.deltaY) < 4) return;

    const now = performance.now();
    if (now - lastWheelStepTs < 190) return;

    wheelAccum += e.deltaY;
    if (Math.abs(wheelAccum) >= 55) {
      const dir = wheelAccum > 0 ? 1 : -1;
      wheelAccum = 0;
      lastWheelStepTs = now;
      if (state.inspectedNum !== null) closeInspector();
      applyCategory(state.categoryIndex + dir, { dir, animate: true, playSound: true });
    }
  },
  { passive: true }
);

// ── Event Listeners ─────────────────────────────────────────────────────
btnPlay.addEventListener('click', () => setPlaying(!state.playing));
btnPrev.addEventListener('click', () => applyCategory(state.categoryIndex - 1, { dir: -1, animate: true, playSound: true }));
btnNext.addEventListener('click', () => applyCategory(state.categoryIndex + 1, { dir: 1, animate: true, playSound: true }));
btnInspectorBack.addEventListener('click', closeInspector);

btnSpeed.addEventListener('click', () => {
  state.speedIdx = (state.speedIdx + 1) % SPEEDS.length;
  btnSpeed.textContent = `${SPEEDS[state.speedIdx]}×`;
});

btnDrawer.addEventListener('click', () => drawer.classList.toggle('hidden'));
btnDrawerClose.addEventListener('click', () => drawer.classList.add('hidden'));

btnGridSize.addEventListener('click', () => {
  const nextIdx = (GRID_SIZES.indexOf(state.gridCols) + 1) % GRID_SIZES.length;
  state.gridCols = GRID_SIZES[nextIdx];
  btnGridSize.textContent = `${state.gridCols}×${state.gridCols}`;
  buildGrid();
  applyCategory(state.categoryIndex, { dir: 1, animate: false, playSound: false });
});

btnLang.addEventListener('click', () => {
  applyLanguage(state.lang === 'en' ? 'he' : 'en');
});

btnSound.addEventListener('click', () => {
  const enabled = soundEngine.toggle();
  btnSound.setAttribute('aria-pressed', String(enabled));
});

btnZen.addEventListener('click', () => setZenMode(!state.zen));
btnZenExit.addEventListener('click', () => setZenMode(false));

window.addEventListener('resize', resizeCanvas);

window.addEventListener('keydown', (e) => {
  if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;

  if (e.key === 'Escape') {
    if (state.inspectedNum !== null) closeInspector();
    else if (!drawer.classList.contains('hidden')) drawer.classList.add('hidden');
    else if (state.zen) setZenMode(false);
    return;
  }

  if (e.code === 'Space') {
    e.preventDefault();
    setPlaying(!state.playing);
  } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
    if (state.inspectedNum !== null) closeInspector();
    applyCategory(state.categoryIndex + 1, { dir: 1, animate: true, playSound: true });
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
    if (state.inspectedNum !== null) closeInspector();
    applyCategory(state.categoryIndex - 1, { dir: -1, animate: true, playSound: true });
  } else if (e.key.toLowerCase() === 'z') {
    setZenMode(!state.zen);
  }
});

// ── Boot ────────────────────────────────────────────────────────────────
if (chapterTotal) chapterTotal.textContent = `/ ${CATEGORIES.length}`;
buildGrid();
buildScrollRail();
initMagneticButtons();
applyCategory(0, { dir: 1, animate: false, playSound: false });
state.elapsedInHold = state.holdDurationMs * 0.45;
requestAnimationFrame(stepAndRender);
