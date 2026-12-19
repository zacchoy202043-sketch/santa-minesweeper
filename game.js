(function () {
  'use strict';

  const Icons = window.MinesweeperIcons;

  const PRESETS = {
    beginner: { label: 'Beginner', width: 9, height: 9, mines: 10 },
    intermediate: { label: 'Intermediate', width: 16, height: 16, mines: 40 },
    expert: { label: 'Expert', width: 30, height: 16, mines: 99 },
  };

  const BEST_TIMES_KEY = 'minesweeper_best_times_v1';
  const PREFS_KEY = 'minesweeper_prefs_v1';

  const DEFAULT_BEST_TIMES = {
    beginner: { time: 999, name: 'Anonymous' },
    intermediate: { time: 999, name: 'Anonymous' },
    expert: { time: 999, name: 'Anonymous' },
  };

  const NEIGHBORS = [
    [-1, -1], [0, -1], [1, -1],
    [-1, 0],           [1, 0],
    [-1, 1],  [0, 1],  [1, 1],
  ];

  // State
  let difficulty = 'beginner';
  let width = 9;
  let height = 9;
  let totalMines = 10;
  let marksEnabled = true;
  let zoom = 150;

  let board = [];
  let cellEls = [];
  let gameState = 'ready'; // 'ready' | 'playing' | 'won' | 'lost'
  let revealedCount = 0;
  let flagCount = 0;
  let elapsedSeconds = 0;
  let timerId = null;

  let hoveredIndex = -1;
  let leftDown = false;
  let rightDown = false;
  let chordActive = false;
  let chordAnchor = -1;
  let pressedIndices = [];

  let activeMenu = null;
  let pendingRecord = null;

  // DOM References
  const containerEl = document.getElementById('game-container');
  const mineCounterEl = document.getElementById('mine-counter');
  const timerCounterEl = document.getElementById('timer-counter');
  const faceButtonEl = document.getElementById('face-button');
  const minefieldEl = document.getElementById('minefield');
  const menuItems = Array.from(document.querySelectorAll('.menu-item'));
  const snowCanvas = document.getElementById('snow-canvas');
  const snowCtx = snowCanvas ? snowCanvas.getContext('2d') : null;
  const snowSprite = Icons.createSnowSpriteCanvas();

  // Snow burst particle state
  let snowParticles = [];
  let snowRafId = null;
  let snowLastTime = 0;

  function resizeSnowCanvas() {
    if (!snowCanvas || !snowCtx) return;
    const dpr = window.devicePixelRatio || 1;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    snowCanvas.width = Math.max(1, Math.floor(vw * dpr));
    snowCanvas.height = Math.max(1, Math.floor(vh * dpr));
    snowCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    snowCtx.imageSmoothingEnabled = false;
  }

  function randomRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function getElementCenter(el) {
    if (!el) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const rect = el.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }

  function spawnSnowBurst(clientX, clientY, count) {
    if (!snowCanvas || !snowCtx) return;
    const burstCount =
      typeof count === 'number' ? count : Math.floor(randomRange(4, 8));
    const zoomFactor = 0.8 + (zoom / 150) * 0.2;

    for (let i = 0; i < burstCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = randomRange(70, 190);
      snowParticles.push({
        x: clientX + randomRange(-4, 4),
        y: clientY + randomRange(-4, 4),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - randomRange(55, 115),
        gravity: randomRange(420, 560),
        size: randomRange(8, 16) * zoomFactor,
        age: 0,
        life: randomRange(0.6, 1.1),
        swayFreq: randomRange(6, 12),
        swayPhase: Math.random() * Math.PI * 2,
        swaySpeed: randomRange(10, 28),
      });
    }

    if (snowRafId === null) {
      snowLastTime = performance.now();
      snowRafId = requestAnimationFrame(stepSnowParticles);
    }
  }

  function stepSnowParticles(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - snowLastTime) / 1000));
    snowLastTime = now;

    snowCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    snowCtx.imageSmoothingEnabled = false;

    const drag = Math.pow(0.22, dt);
    const next = [];

    for (let i = 0; i < snowParticles.length; i++) {
      const p = snowParticles[i];
      p.age += dt;
      if (p.age >= p.life) continue;

      p.vy += p.gravity * dt;
      p.vx *= drag;
      p.x += (p.vx + Math.sin(p.age * p.swayFreq + p.swayPhase) * p.swaySpeed) * dt;
      p.y += p.vy * dt;

      const t = p.age / p.life;
      let scale;
      if (t < 0.08) {
        scale = t / 0.08;
      } else if (t <= 0.35) {
        scale = 1;
      } else {
        scale = 1 - Math.pow((t - 0.35) / 0.65, 1.8);
      }

      const alpha = t > 0.8 ? (1 - t) / 0.2 : 1;
      const drawSize = p.size * scale;

      if (drawSize > 0.5 && alpha > 0.01) {
        snowCtx.globalAlpha = alpha;
        snowCtx.drawImage(
          snowSprite,
          p.x - drawSize / 2,
          p.y - drawSize / 2,
          drawSize,
          drawSize
        );
      }

      next.push(p);
    }

    snowCtx.globalAlpha = 1;
    snowParticles = next;

    if (snowParticles.length > 0) {
      snowRafId = requestAnimationFrame(stepSnowParticles);
    } else {
      snowRafId = null;
      snowCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
  }

  function makeWordTokens(text, cls) {
    return Array.from(text, (ch, idx) => ({ ch, cls, wordStart: idx === 0 }));
  }

  function festiveStepCost(idxA, idxB, sameWord) {
    const x1 = idxA % width;
    const y1 = Math.floor(idxA / width);
    const x2 = idxB % width;
    const y2 = Math.floor(idxB / width);
    const dy = y2 - y1;
    const dx = x2 - x1;

    if (dy === 0 && dx === 1) {
      return sameWord ? 0 : 0.4;
    }
    if (dy === 0 && dx === 2) {
      return sameWord ? 4 : 0.1;
    }
    if (dy === 0 && dx > 2) {
      return sameWord ? dx * 3 + 4 : dx * 0.8 + 1;
    }
    if (dy === 1) {
      return sameWord ? 6 + Math.abs(x2 - x1) * 0.5 : 1.2 + Math.abs(x2 - x1) * 0.15;
    }
    const dist = Math.abs(x2 - x1) + dy * 2.5;
    return sameWord ? dist * 3 + 10 : dist * 1.2 + 2;
  }

  function pickContiguousFestiveIndices(numberIndices, tokens) {
    const n = numberIndices.length;
    const count = tokens.length;
    if (count === n) return numberIndices.slice();

    const dp = new Array(count);
    const parent = new Array(count);
    for (let k = 0; k < count; k++) {
      dp[k] = new Float64Array(n);
      dp[k].fill(Infinity);
      parent[k] = new Int32Array(n);
      parent[k].fill(-1);
    }

    const maxEnd0 = n - count;
    for (let i = 0; i <= maxEnd0; i++) {
      dp[0][i] = Math.random() * 0.6;
    }

    for (let k = 1; k < count; k++) {
      const sameWord = !tokens[k].wordStart;
      const maxI = n - (count - k);
      for (let i = k; i <= maxI; i++) {
        const minPrev = Math.max(k - 1, i - 45);
        let best = Infinity;
        let bestPrev = -1;
        const currCell = numberIndices[i];
        for (let prev = minPrev; prev < i; prev++) {
          const prevCost = dp[k - 1][prev];
          if (prevCost === Infinity) continue;
          const cand = prevCost + festiveStepCost(numberIndices[prev], currCell, sameWord);
          if (cand < best) {
            best = cand;
            bestPrev = prev;
          }
        }
        dp[k][i] = best;
        parent[k][i] = bestPrev;
      }
    }

    const lastRow = dp[count - 1];
    let bestCost = Infinity;
    for (let i = count - 1; i < n; i++) {
      if (lastRow[i] < bestCost) {
        bestCost = lastRow[i];
      }
    }

    const candidates = [];
    for (let i = count - 1; i < n; i++) {
      if (lastRow[i] <= bestCost + 1.0) {
        candidates.push(i);
      }
    }

    let endIdx = candidates[Math.floor(Math.random() * candidates.length)];
    const picked = new Array(count);
    for (let k = count - 1; k >= 0; k--) {
      picked[k] = numberIndices[endIdx];
      endIdx = parent[k][endIdx];
    }
    return picked;
  }

  function applyFestiveLoseMessage() {
    const totalCells = width * height;
    const numberIndices = [];
    for (let i = 0; i < totalCells; i++) {
      const cell = board[i];
      if (cell.revealed && !cell.mine && !cell.wrongFlag && cell.adjacent > 0) {
        numberIndices.push(i);
      }
    }

    const n = numberIndices.length;
    if (n === 0) return;

    const merry = makeWordTokens('Merry', 'festive-xmas-red');
    const xmas = makeWordTokens('Xmas', 'festive-xmas-green');
    const happy = makeWordTokens('Happy', 'festive-ny-gold');
    const newWord = makeWordTokens('New', 'festive-ny-blue');
    const year = makeWordTokens('Year', 'festive-ny-gold');
    const yearNum = makeWordTokens('2027', 'festive-ny-red');

    let tokens;
    if (n >= 25) {
      tokens = [...merry, ...xmas, ...happy, ...newWord, ...year, ...yearNum];
    } else if (n >= 21) {
      tokens = [...merry, ...xmas, ...happy, ...newWord, ...year];
    } else if (n >= 9) {
      tokens = [...merry, ...xmas];
    } else if (n >= 5) {
      tokens = merry;
    } else {
      tokens = merry.slice(0, n);
    }

    const picked = pickContiguousFestiveIndices(numberIndices, tokens);

    // Apply all letters simultaneously
    for (let orderIdx = 0; orderIdx < picked.length; orderIdx++) {
      const cellIdx = picked[orderIdx];
      const token = tokens[orderIdx];
      const el = cellEls[cellIdx];
      if (!el) continue;
      el.className = `cell revealed festive-char ${token.cls}`;
      el.innerHTML = `<span class="festive-glyph">${token.ch}</span>`;
      el.setAttribute('aria-label', token.ch);
    }
  }

  // Modals
  const customModal = document.getElementById('custom-modal');
  const bestModal = document.getElementById('best-modal');
  const controlsModal = document.getElementById('controls-modal');
  const winModal = document.getElementById('win-modal');

  const customWidthInput = document.getElementById('custom-width');
  const customHeightInput = document.getElementById('custom-height');
  const customMinesInput = document.getElementById('custom-mines');
  const bestTableBody = document.getElementById('best-table-body');
  const winSummaryEl = document.getElementById('win-summary');
  const winRecordBlock = document.getElementById('win-record-block');
  const winNameInput = document.getElementById('win-name-input');

  // Persistence helpers
  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed.zoom === 100 || parsed.zoom === 150 || parsed.zoom === 200) {
        zoom = parsed.zoom;
      }
      if (typeof parsed.marksEnabled === 'boolean') {
        marksEnabled = parsed.marksEnabled;
      }
      if (parsed.difficulty && PRESETS[parsed.difficulty]) {
        difficulty = parsed.difficulty;
        const p = PRESETS[difficulty];
        width = p.width;
        height = p.height;
        totalMines = p.mines;
      }
    } catch (_) {
      // Ignore storage errors
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({ zoom, marksEnabled, difficulty })
      );
    } catch (_) {
      // Ignore storage errors
    }
  }

  function loadBestTimes() {
    try {
      const raw = localStorage.getItem(BEST_TIMES_KEY);
      if (!raw) {
        return JSON.parse(JSON.stringify(DEFAULT_BEST_TIMES));
      }
      const parsed = JSON.parse(raw);
      return {
        beginner: normalizeBest(parsed.beginner),
        intermediate: normalizeBest(parsed.intermediate),
        expert: normalizeBest(parsed.expert),
      };
    } catch (_) {
      return JSON.parse(JSON.stringify(DEFAULT_BEST_TIMES));
    }
  }

  function normalizeBest(entry) {
    if (
      entry &&
      typeof entry.time === 'number' &&
      Number.isFinite(entry.time) &&
      typeof entry.name === 'string'
    ) {
      return {
        time: Math.max(1, Math.min(999, Math.trunc(entry.time))),
        name: entry.name.trim() || 'Anonymous',
      };
    }
    return { time: 999, name: 'Anonymous' };
  }

  function saveBestTimes(times) {
    try {
      localStorage.setItem(BEST_TIMES_KEY, JSON.stringify(times));
    } catch (_) {
      // Ignore storage errors
    }
  }

  // Helpers
  function toIndex(x, y) {
    return y * width + x;
  }

  function toCoords(idx) {
    return [idx % width, Math.floor(idx / width)];
  }

  function getNeighbors(idx) {
    const [x, y] = toCoords(idx);
    const out = [];
    for (const [dx, dy] of NEIGHBORS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
        out.push(toIndex(nx, ny));
      }
    }
    return out;
  }

  function setFace(mode) {
    if (mode === 'lose') {
      faceButtonEl.innerHTML = Icons.santaLose;
      faceButtonEl.setAttribute('aria-label', 'You lost — click to restart');
    } else {
      faceButtonEl.innerHTML = Icons.santaNormal;
      faceButtonEl.setAttribute('aria-label', 'New game');
    }
  }

  function updateCounters() {
    const minesLeft = gameState === 'won' ? 0 : totalMines - flagCount;
    Icons.renderLedDisplay(mineCounterEl, minesLeft);
    Icons.renderLedDisplay(timerCounterEl, elapsedSeconds);
  }

  function stopTimer() {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function startTimer() {
    stopTimer();
    elapsedSeconds = 1;
    updateCounters();
    timerId = setInterval(() => {
      if (gameState !== 'playing') {
        stopTimer();
        return;
      }
      if (elapsedSeconds < 999) {
        elapsedSeconds += 1;
        updateCounters();
      } else {
        stopTimer();
      }
    }, 1000);
  }

  function applyZoom(newZoom) {
    zoom = newZoom;
    containerEl.classList.remove('zoom-100', 'zoom-150', 'zoom-200');
    containerEl.classList.add(`zoom-${zoom}`);
    updateMenuChecks();
    savePrefs();
  }

  function updateMenuChecks() {
    for (const btn of document.querySelectorAll('[data-difficulty]')) {
      const check = btn.querySelector('.check-mark');
      check.textContent = btn.dataset.difficulty === difficulty ? '✓' : '';
    }
    const marksCheck = document.getElementById('check-marks');
    marksCheck.textContent = marksEnabled ? '✓' : '';
    for (const btn of document.querySelectorAll('[data-zoom]')) {
      const check = btn.querySelector('.check-mark');
      check.textContent = Number(btn.dataset.zoom) === zoom ? '✓' : '';
    }
  }

  // Board setup
  function initGame() {
    stopTimer();
    clearPressed();
    leftDown = false;
    rightDown = false;
    chordActive = false;
    chordAnchor = -1;
    gameState = 'ready';
    revealedCount = 0;
    flagCount = 0;
    elapsedSeconds = 0;
    pendingRecord = null;

    const totalCells = width * height;
    board = new Array(totalCells);
    for (let i = 0; i < totalCells; i++) {
      board[i] = {
        mine: false,
        adjacent: 0,
        revealed: false,
        state: 'blank', // 'blank' | 'flag' | 'question'
        hit: false,
        wrongFlag: false,
      };
    }

    setFace('normal');
    updateCounters();
    renderBoardDom();
    updateMenuChecks();
  }

  function renderBoardDom() {
    minefieldEl.style.gridTemplateColumns = `repeat(${width}, var(--cell-size))`;
    minefieldEl.style.gridTemplateRows = `repeat(${height}, var(--cell-size))`;
    const frag = document.createDocumentFragment();
    const totalCells = width * height;
    cellEls = new Array(totalCells);

    for (let i = 0; i < totalCells; i++) {
      const el = document.createElement('div');
      el.className = 'cell';
      el.dataset.index = String(i);
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', 'Covered cell');
      cellEls[i] = el;
      frag.appendChild(el);
    }

    minefieldEl.innerHTML = '';
    minefieldEl.appendChild(frag);
  }

  function placeMines(safeIndex) {
    const totalCells = width * height;
    const excluded = new Set([safeIndex]);

    if (totalCells - 9 >= totalMines) {
      for (const n of getNeighbors(safeIndex)) {
        excluded.add(n);
      }
    }

    const candidates = [];
    for (let i = 0; i < totalCells; i++) {
      if (!excluded.has(i)) {
        candidates.push(i);
      }
    }

    // Fisher-Yates partial shuffle
    for (let i = 0; i < totalMines; i++) {
      const j = i + Math.floor(Math.random() * (candidates.length - i));
      const tmp = candidates[i];
      candidates[i] = candidates[j];
      candidates[j] = tmp;
      board[candidates[i]].mine = true;
    }

    for (let i = 0; i < totalCells; i++) {
      if (board[i].mine) continue;
      let count = 0;
      for (const n of getNeighbors(i)) {
        if (board[n].mine) count++;
      }
      board[i].adjacent = count;
    }
  }

  // Cell rendering
  function renderCell(idx) {
    const cell = board[idx];
    const el = cellEls[idx];
    if (!el) return;

    if (cell.revealed) {
      if (cell.mine) {
        el.className = cell.hit ? 'cell revealed mine-hit' : 'cell revealed mine-revealed';
        el.innerHTML = Icons.mineBoom;
        el.setAttribute('aria-label', cell.hit ? 'Triggered mine' : 'Mine');
      } else if (cell.wrongFlag) {
        el.className = 'cell revealed mine-revealed';
        el.innerHTML = Icons.mineBoom + Icons.wrongX;
        el.setAttribute('aria-label', 'Wrong flag');
      } else if (cell.adjacent > 0) {
        el.className = `cell revealed n${cell.adjacent}`;
        el.textContent = String(cell.adjacent);
        el.setAttribute('aria-label', `${cell.adjacent}`);
      } else {
        el.className = 'cell revealed';
        el.textContent = '';
        el.setAttribute('aria-label', 'Empty');
      }
      return;
    }

    if (cell.state === 'flag') {
      el.className = 'cell flagged';
      el.innerHTML = Icons.flag;
      el.setAttribute('aria-label', 'Flagged');
    } else if (cell.state === 'question') {
      el.className = 'cell question';
      el.textContent = '?';
      el.setAttribute('aria-label', 'Question mark');
    } else {
      el.className = 'cell';
      el.textContent = '';
      el.setAttribute('aria-label', 'Covered cell');
    }
  }

  function clearPressed() {
    for (const idx of pressedIndices) {
      const el = cellEls[idx];
      if (el) el.classList.remove('pressed');
    }
    pressedIndices = [];
  }

  function setPressed(indices) {
    clearPressed();
    for (const idx of indices) {
      const cell = board[idx];
      const el = cellEls[idx];
      if (el && cell && !cell.revealed && cell.state !== 'flag') {
        el.classList.add('pressed');
        pressedIndices.push(idx);
      }
    }
  }

  // Actions
  function revealCell(idx) {
    if (gameState === 'won' || gameState === 'lost') return;
    const cell = board[idx];
    if (!cell || cell.revealed || cell.state === 'flag') return;

    if (gameState === 'ready') {
      placeMines(idx);
      gameState = 'playing';
      startTimer();
    }

    if (cell.mine) {
      triggerLose([idx]);
      return;
    }

    // Iterative BFS flood-fill
    const queue = [idx];
    let head = 0;
    cell.revealed = true;
    cell.state = 'blank';
    revealedCount += 1;
    renderCell(idx);

    while (head < queue.length) {
      const curr = queue[head++];
      if (board[curr].adjacent !== 0) continue;
      for (const n of getNeighbors(curr)) {
        const nb = board[n];
        if (!nb.revealed && !nb.mine && nb.state !== 'flag') {
          nb.revealed = true;
          nb.state = 'blank';
          revealedCount += 1;
          renderCell(n);
          if (nb.adjacent === 0) {
            queue.push(n);
          }
        }
      }
    }

    checkWin();
  }

  function cycleFlag(idx, spaceMode) {
    if (gameState === 'won' || gameState === 'lost') return;
    const cell = board[idx];
    if (!cell || cell.revealed) return;

    if (spaceMode) {
      // Spacebar toggles flag cleanly on unrevealed cells
      if (cell.state === 'flag') {
        cell.state = 'blank';
        flagCount -= 1;
      } else {
        cell.state = 'flag';
        flagCount += 1;
      }
    } else if (cell.state === 'blank') {
      cell.state = 'flag';
      flagCount += 1;
    } else if (cell.state === 'flag') {
      flagCount -= 1;
      cell.state = marksEnabled ? 'question' : 'blank';
    } else {
      cell.state = 'blank';
    }

    renderCell(idx);
    updateCounters();
  }

  function chordCell(idx) {
    if (gameState !== 'playing') return;
    const cell = board[idx];
    if (!cell || !cell.revealed || cell.adjacent <= 0) return;

    const neighbors = getNeighbors(idx);
    let adjacentFlags = 0;
    for (const n of neighbors) {
      if (board[n].state === 'flag') adjacentFlags += 1;
    }

    if (adjacentFlags !== cell.adjacent) return;

    const hitMines = [];
    for (const n of neighbors) {
      const nb = board[n];
      if (!nb.revealed && nb.state !== 'flag') {
        if (nb.mine) {
          hitMines.push(n);
        } else {
          revealCell(n);
          if (gameState === 'won') return;
        }
      }
    }

    if (hitMines.length > 0) {
      triggerLose(hitMines);
    }
  }

  function triggerLose(hitIndices) {
    gameState = 'lost';
    stopTimer();
    clearPressed();
    setFace('lose');

    if (hitIndices.length > 0 && cellEls[hitIndices[0]]) {
      const c = getElementCenter(cellEls[hitIndices[0]]);
      spawnSnowBurst(c.x, c.y, Math.floor(randomRange(8, 12)));
    }

    const hitSet = new Set(hitIndices);
    const totalCells = width * height;

    for (let i = 0; i < totalCells; i++) {
      const cell = board[i];
      if (cell.mine) {
        if (hitSet.has(i)) {
          cell.revealed = true;
          cell.hit = true;
          renderCell(i);
        } else if (cell.state !== 'flag') {
          cell.revealed = true;
          renderCell(i);
        }
      } else if (cell.state === 'flag') {
        cell.revealed = true;
        cell.wrongFlag = true;
        renderCell(i);
      }
    }

    applyFestiveLoseMessage();
  }

  function checkWin() {
    if (gameState !== 'playing') return;
    const safeCells = width * height - totalMines;
    if (revealedCount < safeCells) return;

    gameState = 'won';
    stopTimer();
    clearPressed();

    const totalCells = width * height;
    for (let i = 0; i < totalCells; i++) {
      const cell = board[i];
      if (cell.mine && cell.state !== 'flag') {
        cell.state = 'flag';
        flagCount += 1;
        renderCell(i);
      }
    }

    setFace('normal');
    updateCounters();

    // Check Best Times for preset difficulties
    if (PRESETS[difficulty]) {
      const bestTimes = loadBestTimes();
      const prev = bestTimes[difficulty].time;
      const isRecord = elapsedSeconds < prev;
      pendingRecord = isRecord ? { diff: difficulty, time: elapsedSeconds } : null;
      openWinModal(PRESETS[difficulty].label, elapsedSeconds, isRecord);
    } else {
      pendingRecord = null;
      openWinModal('Custom', elapsedSeconds, false);
    }
  }

  // Menus & Modals
  function closeAllMenus() {
    for (const item of menuItems) {
      item.classList.remove('open');
    }
    activeMenu = null;
  }

  function anyModalOpen() {
    return (
      !customModal.hidden ||
      !bestModal.hidden ||
      !controlsModal.hidden ||
      !winModal.hidden
    );
  }

  function closeAllModals() {
    customModal.hidden = true;
    bestModal.hidden = true;
    controlsModal.hidden = true;
    winModal.hidden = true;
  }

  function openModal(modal) {
    closeAllMenus();
    closeAllModals();
    modal.hidden = false;
  }

  function openCustomModal() {
    customWidthInput.value = String(width);
    customHeightInput.value = String(height);
    customMinesInput.value = String(totalMines);
    openModal(customModal);
    customWidthInput.focus();
  }

  function openBestModal() {
    const bestTimes = loadBestTimes();
    const rows = ['beginner', 'intermediate', 'expert'].map((key) => {
      const entry = bestTimes[key];
      return `<tr><td>${PRESETS[key].label}</td><td>${entry.time} seconds</td><td>${escapeHtml(entry.name)}</td></tr>`;
    });
    bestTableBody.innerHTML = rows.join('');
    openModal(bestModal);
  }

  function openWinModal(label, time, isRecord) {
    winSummaryEl.innerHTML = `You cleared <strong>${escapeHtml(label)}</strong> in <strong>${time}</strong> second${time === 1 ? '' : 's'}!`;
    if (isRecord) {
      winRecordBlock.hidden = false;
      winNameInput.value = 'Anonymous';
    } else {
      winRecordBlock.hidden = true;
    }
    openModal(winModal);
    if (isRecord) {
      winNameInput.focus();
      winNameInput.select();
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function setDifficulty(key) {
    if (!PRESETS[key]) return;
    difficulty = key;
    const p = PRESETS[key];
    width = p.width;
    height = p.height;
    totalMines = p.mines;
    savePrefs();
    initGame();
  }

  function getCellIndexFromEvent(e) {
    const target = e.target.closest('.cell');
    if (!target || !minefieldEl.contains(target)) return -1;
    const idx = Number(target.dataset.index);
    return Number.isInteger(idx) ? idx : -1;
  }

  // Event Binding
  function bindEvents() {
    // Menu triggers
    for (const item of menuItems) {
      const trigger = item.querySelector('.menu-trigger');
      trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = item.classList.contains('open');
        closeAllMenus();
        if (!isOpen) {
          item.classList.add('open');
          activeMenu = item;
        }
      });
      trigger.addEventListener('mouseenter', () => {
        if (activeMenu && activeMenu !== item) {
          closeAllMenus();
          item.classList.add('open');
          activeMenu = item;
        }
      });
    }

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.menu-bar')) {
        closeAllMenus();
      }
    });

    // Game menu actions
    document.getElementById('action-new').addEventListener('click', () => {
      closeAllMenus();
      initGame();
    });

    for (const btn of document.querySelectorAll('[data-difficulty]')) {
      btn.addEventListener('click', () => {
        closeAllMenus();
        setDifficulty(btn.dataset.difficulty);
      });
    }

    document.getElementById('action-custom').addEventListener('click', () => {
      openCustomModal();
    });

    document.getElementById('action-marks').addEventListener('click', () => {
      marksEnabled = !marksEnabled;
      updateMenuChecks();
      savePrefs();
      closeAllMenus();
    });

    document.getElementById('action-best').addEventListener('click', () => {
      openBestModal();
    });

    // Display menu actions
    for (const btn of document.querySelectorAll('[data-zoom]')) {
      btn.addEventListener('click', () => {
        applyZoom(Number(btn.dataset.zoom));
        closeAllMenus();
      });
    }

    // Controls dialog
    document.getElementById('action-controls').addEventListener('click', () => {
      openModal(controlsModal);
    });

    // Face reset button
    faceButtonEl.addEventListener('click', (e) => {
      if (e.clientX === 0 && e.clientY === 0) {
        const c = getElementCenter(faceButtonEl);
        spawnSnowBurst(c.x, c.y);
      } else {
        spawnSnowBurst(e.clientX, e.clientY);
      }
      initGame();
    });

    // Resize listener for snow canvas
    window.addEventListener('resize', resizeSnowCanvas);

    // Prevent browser context menu on game window
    document.getElementById('game-window').addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    // Minefield mouse handling
    minefieldEl.addEventListener('mousedown', (e) => {
      if (anyModalOpen() || gameState === 'won' || gameState === 'lost') return;
      const idx = getCellIndexFromEvent(e);
      if (idx === -1) return;

      hoveredIndex = idx;
      if (e.button === 0 || e.button === 1 || e.button === 2) {
        spawnSnowBurst(e.clientX, e.clientY);
      }

      if (e.button === 1) {
        // Middle click: chord
        e.preventDefault();
        chordActive = true;
        chordAnchor = idx;
        setPressed(getNeighbors(idx));
        return;
      }

      if (e.button === 0) {
        leftDown = true;
      } else if (e.button === 2) {
        rightDown = true;
      }

      if (leftDown && rightDown) {
        chordActive = true;
        chordAnchor = idx;
        setPressed([idx, ...getNeighbors(idx)]);
        return;
      }

      if (e.button === 2 && !leftDown) {
        cycleFlag(idx, false);
        return;
      }

      if (e.button === 0) {
        const cell = board[idx];
        if (cell.revealed && cell.adjacent > 0) {
          chordAnchor = idx;
          setPressed(getNeighbors(idx));
        } else if (!cell.revealed && cell.state !== 'flag') {
          setPressed([idx]);
        }
      }
    });

    minefieldEl.addEventListener('mouseover', (e) => {
      const idx = getCellIndexFromEvent(e);
      hoveredIndex = idx;
      if (idx === -1 || anyModalOpen() || gameState === 'won' || gameState === 'lost') {
        clearPressed();
        return;
      }

      if (chordActive) {
        chordAnchor = idx;
        setPressed([idx, ...getNeighbors(idx)]);
        return;
      }

      if (leftDown && !rightDown) {
        const cell = board[idx];
        if (cell.revealed && cell.adjacent > 0) {
          chordAnchor = idx;
          setPressed(getNeighbors(idx));
        } else if (!cell.revealed && cell.state !== 'flag') {
          chordAnchor = -1;
          setPressed([idx]);
        } else {
          chordAnchor = -1;
          clearPressed();
        }
      }
    });

    minefieldEl.addEventListener('mouseleave', () => {
      hoveredIndex = -1;
      clearPressed();
    });

    document.addEventListener('mouseup', (e) => {
      if (gameState === 'won' || gameState === 'lost') {
        leftDown = false;
        rightDown = false;
        chordActive = false;
        chordAnchor = -1;
        clearPressed();
        return;
      }

      const idx = getCellIndexFromEvent(e);

      if (e.button === 1 && chordActive) {
        clearPressed();
        if (idx !== -1 && idx === chordAnchor) {
          chordCell(idx);
        }
        chordActive = false;
        chordAnchor = -1;
        return;
      }

      if (chordActive && (e.button === 0 || e.button === 2)) {
        clearPressed();
        if (idx !== -1 && idx === chordAnchor) {
          chordCell(idx);
        }
        if (e.button === 0) leftDown = false;
        if (e.button === 2) rightDown = false;
        if (!leftDown && !rightDown) {
          chordActive = false;
          chordAnchor = -1;
        }
        return;
      }

      if (e.button === 0 && leftDown) {
        leftDown = false;
        clearPressed();
        if (idx !== -1) {
          const cell = board[idx];
          if (cell.revealed && cell.adjacent > 0 && idx === chordAnchor) {
            chordCell(idx);
          } else if (!cell.revealed && cell.state !== 'flag') {
            revealCell(idx);
          }
        }
        chordAnchor = -1;
      }

      if (e.button === 2) {
        rightDown = false;
      }
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeAllMenus();
        closeAllModals();
        return;
      }

      if (e.key === 'F2') {
        e.preventDefault();
        closeAllMenus();
        closeAllModals();
        initGame();
        return;
      }

      if (e.key === ' ' && !anyModalOpen()) {
        const tag = document.activeElement ? document.activeElement.tagName : '';
        if (tag === 'INPUT' || tag === 'BUTTON') return;
        if (hoveredIndex !== -1 && (gameState === 'ready' || gameState === 'playing')) {
          e.preventDefault();
          const c = getElementCenter(cellEls[hoveredIndex]);
          spawnSnowBurst(c.x, c.y);
          const cell = board[hoveredIndex];
          if (cell.revealed) {
            chordCell(hoveredIndex);
          } else {
            cycleFlag(hoveredIndex, true);
          }
        }
      }
    });

    // Modal close buttons
    for (const btn of document.querySelectorAll('[data-close-modal]')) {
      btn.addEventListener('click', () => {
        if (pendingRecord && btn.closest('#win-modal')) {
          commitPendingRecord();
        }
        closeAllModals();
      });
    }

    for (const backdrop of document.querySelectorAll('.modal-backdrop')) {
      backdrop.addEventListener('mousedown', (e) => {
        if (e.target === backdrop) {
          closeAllModals();
        }
      });
    }

    // Custom field form
    document.getElementById('custom-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const rawW = Number(customWidthInput.value);
      const rawH = Number(customHeightInput.value);
      const rawM = Number(customMinesInput.value);

      const nextW = Math.max(9, Math.min(50, Number.isFinite(rawW) ? Math.trunc(rawW) : 9));
      const nextH = Math.max(9, Math.min(30, Number.isFinite(rawH) ? Math.trunc(rawH) : 9));
      const maxMines = nextW * nextH - 1;
      const nextM = Math.max(1, Math.min(maxMines, Number.isFinite(rawM) ? Math.trunc(rawM) : 10));

      difficulty = 'custom';
      width = nextW;
      height = nextH;
      totalMines = nextM;
      closeAllModals();
      initGame();
    });

    // Best times reset
    document.getElementById('reset-best-btn').addEventListener('click', () => {
      const fresh = JSON.parse(JSON.stringify(DEFAULT_BEST_TIMES));
      saveBestTimes(fresh);
      openBestModal();
    });

    // Win modal confirm / New Game
    document.getElementById('win-ok-btn').addEventListener('click', () => {
      commitPendingRecord();
      closeAllModals();
    });

    document.getElementById('win-new-btn').addEventListener('click', () => {
      commitPendingRecord();
      closeAllModals();
      initGame();
    });

    winNameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitPendingRecord();
        closeAllModals();
      }
    });
  }

  function commitPendingRecord() {
    if (!pendingRecord) return;
    const bestTimes = loadBestTimes();
    const cleanName = winNameInput.value.trim().slice(0, 24) || 'Anonymous';
    bestTimes[pendingRecord.diff] = {
      time: pendingRecord.time,
      name: cleanName,
    };
    saveBestTimes(bestTimes);
    pendingRecord = null;
  }

  // Boot
  resizeSnowCanvas();
  loadPrefs();
  applyZoom(zoom);
  bindEvents();
  initGame();
})();
