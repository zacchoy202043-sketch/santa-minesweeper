# Santa Minesweeper

Classic Windows-style Minesweeper (`minesweeperonline.com` layout) customized with pixel-art Santa icons, green-yellow boom mines, and a pixel snow-burst click effect.

## Play Online

https://zacchoy202043-sketch.github.io/santa-minesweeper/

## Features

- Classic Windows 95/98 3D beveled frame, 7-segment red LED counters, and classic number colors
- Custom 17×17 pixel-art icons:
  - Normal Santa icon (`- -` eyes) while ready, playing, and winning
  - Lose Santa icon (`^ ^` eyes) when stepping on a mine
  - Green-yellow striped boom mine icon
- Pixel-art snow-burst particle effect on clicks (4–7 snowballs per click, 8–11 on mine hit)
- Beginner (`9×9, 10`), Intermediate (`16×16, 40`), Expert (`30×16, 99`), and Custom (`9–50 × 9–30`) difficulties
- First-click safety, BFS flood-fill, right-click flags & `?` marks, chording, zoom (`100%` / `150%` / `200%`), and `localStorage` best times

## Controls

- **Left-click**: Reveal cell
- **Right-click**: Cycle Blank → Flag → `?`
- **Left + Right / Middle-click** (or Left-click on revealed number): Chord
- **Space**: Flag/unflag hovered cell, or chord hovered revealed number
- **F2** (or Santa button): New game
