(function (global) {
  'use strict';

  function floodExterior(grid) {
    const h = grid.length;
    const w = grid[0].length;
    const ext = new Set();
    const queue = [];
    const corners = [
      [0, 0],
      [w - 1, 0],
      [0, h - 1],
      [w - 1, h - 1],
    ];
    for (const [sx, sy] of corners) {
      const key = sy * w + sx;
      if (grid[sy][sx] === '.' && !ext.has(key)) {
        ext.add(key);
        queue.push([sx, sy]);
      }
    }
    let head = 0;
    const dirs = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];
    while (head < queue.length) {
      const [x, y] = queue[head++];
      for (const [dx, dy] of dirs) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
          const nkey = ny * w + nx;
          if (!ext.has(nkey) && grid[ny][nx] === '.') {
            ext.add(nkey);
            queue.push([nx, ny]);
          }
        }
      }
    }
    return ext;
  }

  function buildPixelSvg(grid, palette, className, title) {
    const h = grid.length;
    const w = grid[0].length;
    const ext = floodExterior(grid);
    const rects = [];
    for (let y = 0; y < h; y++) {
      let x = 0;
      while (x < w) {
        const ch = grid[y][x];
        const isExt = ext.has(y * w + x);
        if (isExt) {
          x++;
          continue;
        }
        let end = x + 1;
        while (end < w && grid[y][end] === ch && !ext.has(y * w + end)) {
          end++;
        }
        const color = palette[ch];
        rects.push(`<rect x="${x}" y="${y}" width="${end - x}" height="1" fill="${color}"/>`);
        x = end;
      }
    }
    const cls = className ? ` class="${className}"` : '';
    const titleEl = title ? `<title>${title}</title>` : '';
    return `<svg${cls} viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true">${titleEl}${rects.join('')}</svg>`;
  }

  const SANTA_NORMAL_PALETTE = {
    '.': '#FFFFFF',
    '#': '#000000',
    '@': '#FA0000',
    '*': '#FDDAB4',
    '+': '#CBA583',
  };

  const SANTA_NORMAL_GRID = [
    '....#########....',
    '...#@@@@@#@@@#...',
    '..#@@@@@@@#@@##..',
    '.#@@@@@@@@@##@@#.',
    '##@@@@@@@@#..#@##',
    '###########..####',
    '#**********##***#',
    '#****##***##****#',
    '#******###******#',
    '##****#+++#****##',
    '#.####.###.####.#',
    '#...............#',
    '#...............#',
    '#...............#',
    '.#.............#.',
    '..#...........#..',
    '...###########...',
  ];

  const SANTA_LOSE_PALETTE = {
    '.': '#FFFFFF',
    '#': '#000000',
    '@': '#FA0000',
    '*': '#FDD8B3',
    '+': '#CBA583',
  };

  const SANTA_LOSE_GRID = [
    '....#########....',
    '...#@@@@@#@@@#...',
    '..#@@@@@@@#@@##..',
    '.#@@@@@@@@@##@@#.',
    '##@@@@@@@@#..#@##',
    '###########..####',
    '#****#*****##***#',
    '#***#*#***#*#***#',
    '#******###******#',
    '##****#+++#****##',
    '#.####.###.####.#',
    '#...............#',
    '#...............#',
    '#...............#',
    '.#.............#.',
    '..#...........#..',
    '...###########...',
  ];

  const SNOW_PALETTE = {
    '.': '#FFFFFF',
    '#': '#000000',
  };

  const SNOW_GRID = [
    '.##.',
    '#..#',
    '#..#',
    '.##.',
  ];

  function createSnowSpriteCanvas() {
    const h = SNOW_GRID.length;
    const w = SNOW_GRID[0].length;
    const ext = floodExterior(SNOW_GRID);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (ext.has(y * w + x)) continue;
        ctx.fillStyle = SNOW_PALETTE[SNOW_GRID[y][x]];
        ctx.fillRect(x, y, 1, 1);
      }
    }
    return canvas;
  }

  const MINE_BOOM_PALETTE = {
    '.': '#FFFFFF',
    '#': '#000000',
    '@': '#FEFE58',
    '*': '#4BFE79',
  };

  const MINE_BOOM_GRID = [
    '......#####......',
    '....##@@#####....',
    '...#####*****#...',
    '..#**********##..',
    '.#*******####@@#.',
    '.#***####@@@@@@#.',
    '#####@@@@@@@@@@@#',
    '#@@@@@@@@@@@@####',
    '#@@@@@@@@####***#',
    '#@@@@####*******#',
    '#####***********#',
    '.#*************#.',
    '.#*********#####.',
    '..##***####@@@#..',
    '...####@@@@@@#...',
    '....##@@@@@##....',
    '......#####......',
  ];

  const FLAG_SVG = [
    '<svg class="cell-icon icon-flag" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">',
    '<rect x="7" y="3" width="2" height="1" fill="#FF0000"/>',
    '<rect x="5" y="4" width="4" height="1" fill="#FF0000"/>',
    '<rect x="4" y="5" width="5" height="2" fill="#FF0000"/>',
    '<rect x="6" y="7" width="3" height="1" fill="#FF0000"/>',
    '<rect x="8" y="8" width="1" height="3" fill="#000000"/>',
    '<rect x="6" y="11" width="5" height="1" fill="#000000"/>',
    '<rect x="4" y="12" width="9" height="2" fill="#000000"/>',
    '</svg>',
  ].join('');

  const WRONG_X_SVG = [
    '<svg class="cell-icon icon-wrong-x" viewBox="0 0 16 16" aria-hidden="true">',
    '<line x1="2" y1="2" x2="14" y2="14" stroke="#FF0000" stroke-width="2" stroke-linecap="square"/>',
    '<line x1="14" y1="2" x2="2" y2="14" stroke="#FF0000" stroke-width="2" stroke-linecap="square"/>',
    '</svg>',
  ].join('');

  const SANTA_NORMAL_SVG = buildPixelSvg(SANTA_NORMAL_GRID, SANTA_NORMAL_PALETTE, 'face-icon');
  const SANTA_LOSE_SVG = buildPixelSvg(SANTA_LOSE_GRID, SANTA_LOSE_PALETTE, 'face-icon');
  const MINE_BOOM_SVG = buildPixelSvg(MINE_BOOM_GRID, MINE_BOOM_PALETTE, 'cell-icon icon-mine');

  // Classic 7-segment LED definitions: a(top), b(tr), c(br), d(bot), e(bl), f(tl), g(mid)
  const SEGMENT_PATHS = {
    a: 'M2,1 L11,1 L9,3 L4,3 Z',
    b: 'M12,2 L12,10.5 L10,9 L10,3.5 Z',
    c: 'M12,12.5 L12,21 L10,19.5 L10,14 Z',
    d: 'M2,22 L11,22 L9,20 L4,20 Z',
    e: 'M1,12.5 L3,14 L3,19.5 L1,21 Z',
    f: 'M1,2 L3,3.5 L3,9 L1,10.5 Z',
    g: 'M2,11.5 L3.5,10.2 L9.5,10.2 L11,11.5 L9.5,12.8 L3.5,12.8 Z',
  };

  const DIGIT_SEGMENTS = {
    '0': ['a', 'b', 'c', 'd', 'e', 'f'],
    '1': ['b', 'c'],
    '2': ['a', 'b', 'g', 'e', 'd'],
    '3': ['a', 'b', 'g', 'c', 'd'],
    '4': ['f', 'g', 'b', 'c'],
    '5': ['a', 'f', 'g', 'c', 'd'],
    '6': ['a', 'f', 'g', 'c', 'd', 'e'],
    '7': ['a', 'b', 'c'],
    '8': ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
    '9': ['a', 'b', 'c', 'd', 'f', 'g'],
    '-': ['g'],
    ' ': [],
  };

  const SEGMENT_KEYS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

  function buildLedDigitSvg(char) {
    const active = DIGIT_SEGMENTS[char] || [];
    const paths = SEGMENT_KEYS.map((key) => {
      const lit = active.includes(key);
      return `<path d="${SEGMENT_PATHS[key]}" fill="${lit ? '#FF0000' : '#400000'}"/>`;
    }).join('');
    return `<svg class="led-digit" viewBox="0 0 13 23" shape-rendering="crispEdges" aria-hidden="true">${paths}</svg>`;
  }

  function formatLedValue(value) {
    const clamped = Math.max(-99, Math.min(999, Math.trunc(value)));
    if (clamped < 0) {
      return '-' + String(Math.abs(clamped)).padStart(2, '0');
    }
    return String(clamped).padStart(3, '0');
  }

  function renderLedDisplay(container, value) {
    const text = formatLedValue(value);
    if (container.dataset.value === text) {
      return;
    }
    container.dataset.value = text;
    container.setAttribute('aria-label', String(Math.max(-99, Math.min(999, Math.trunc(value)))));
    container.innerHTML =
      buildLedDigitSvg(text[0]) +
      buildLedDigitSvg(text[1]) +
      buildLedDigitSvg(text[2]);
  }

  global.MinesweeperIcons = {
    santaNormal: SANTA_NORMAL_SVG,
    santaLose: SANTA_LOSE_SVG,
    mineBoom: MINE_BOOM_SVG,
    snowGrid: SNOW_GRID,
    snowPalette: SNOW_PALETTE,
    createSnowSpriteCanvas,
    flag: FLAG_SVG,
    wrongX: WRONG_X_SVG,
    renderLedDisplay,
    formatLedValue,
  };
})(window);
