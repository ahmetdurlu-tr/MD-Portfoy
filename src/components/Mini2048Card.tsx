import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, Trophy, Undo2 } from 'lucide-react';

type Direction = 'up' | 'down' | 'left' | 'right';
type Grid = number[][];

interface Persisted2048State {
  grid: Grid;
  score: number;
  won: boolean;
  keepPlaying: boolean;
}

const STORAGE_STATE_KEY = 'md_portfoy_2048_state_v1';
const STORAGE_BEST_KEY = 'md_portfoy_2048_best_v1';

function createEmptyGrid(): Grid {
  return [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ];
}

function cloneGrid(grid: Grid): Grid {
  return grid.map((row) => [...row]);
}

function addRandomTile(grid: Grid): { grid: Grid; spawnedKey: string | null } {
  const empty: Array<[number, number]> = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return { grid, spawnedKey: null };
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  const next = cloneGrid(grid);
  next[r][c] = Math.random() < 0.9 ? 2 : 4;
  return { grid: next, spawnedKey: `${r}-${c}` };
}

function createInitialGrid(): Grid {
  const first = addRandomTile(createEmptyGrid()).grid;
  return addRandomTile(first).grid;
}

function slideLineLeft(line: number[]): {
  result: number[];
  gained: number;
  mergedIndices: number[];
} {
  const nonZero = line.filter((v) => v !== 0);
  const result: number[] = [];
  const mergedIndices: number[] = [];
  let gained = 0;

  let i = 0;
  while (i < nonZero.length) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const merged = nonZero[i] * 2;
      mergedIndices.push(result.length);
      result.push(merged);
      gained += merged;
      i += 2;
    } else {
      result.push(nonZero[i]);
      i += 1;
    }
  }

  while (result.length < 4) result.push(0);
  return { result, gained, mergedIndices };
}

function applyMove(
  grid: Grid,
  dir: Direction
): {
  nextGrid: Grid;
  moved: boolean;
  gained: number;
  mergedKeys: string[];
} {
  const nextGrid = createEmptyGrid();
  let moved = false;
  let gained = 0;
  const mergedKeys: string[] = [];

  if (dir === 'left' || dir === 'right') {
    for (let r = 0; r < 4; r++) {
      const row = dir === 'left' ? [...grid[r]] : [...grid[r]].reverse();
      const { result, gained: rowGain, mergedIndices } = slideLineLeft(row);
      const finalRow = dir === 'left' ? result : [...result].reverse();
      gained += rowGain;
      for (const idx of mergedIndices) {
        const col = dir === 'left' ? idx : 3 - idx;
        mergedKeys.push(`${r}-${col}`);
      }
      for (let c = 0; c < 4; c++) {
        nextGrid[r][c] = finalRow[c];
        if (nextGrid[r][c] !== grid[r][c]) moved = true;
      }
    }
  } else {
    for (let c = 0; c < 4; c++) {
      const col = [grid[0][c], grid[1][c], grid[2][c], grid[3][c]];
      const oriented = dir === 'up' ? col : [...col].reverse();
      const { result, gained: colGain, mergedIndices } = slideLineLeft(oriented);
      const finalCol = dir === 'up' ? result : [...result].reverse();
      gained += colGain;
      for (const idx of mergedIndices) {
        const row = dir === 'up' ? idx : 3 - idx;
        mergedKeys.push(`${row}-${c}`);
      }
      for (let r = 0; r < 4; r++) {
        nextGrid[r][c] = finalCol[r];
        if (nextGrid[r][c] !== grid[r][c]) moved = true;
      }
    }
  }

  return { nextGrid, moved, gained, mergedKeys };
}

function hasAnyMoves(grid: Grid): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const val = grid[r][c];
      if (val === 0) return true;
      if (c < 3 && grid[r][c + 1] === val) return true;
      if (r < 3 && grid[r + 1][c] === val) return true;
    }
  }
  return false;
}

function hasReached2048(grid: Grid): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] >= 2048) return true;
    }
  }
  return false;
}

function isValidGrid(raw: unknown): raw is Grid {
  if (!Array.isArray(raw) || raw.length !== 4) return false;
  return raw.every(
    (row) =>
      Array.isArray(row) &&
      row.length === 4 &&
      row.every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0)
  );
}

function loadInitialState(): Persisted2048State {
  try {
    const raw = window.localStorage.getItem(STORAGE_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Persisted2048State>;
      if (isValidGrid(parsed.grid)) {
        const hasTile = parsed.grid.some((row) => row.some((v) => v > 0));
        if (hasTile) {
          return {
            grid: parsed.grid,
            score: typeof parsed.score === 'number' && parsed.score >= 0 ? parsed.score : 0,
            won: Boolean(parsed.won),
            keepPlaying: Boolean(parsed.keepPlaying),
          };
        }
      }
    }
  } catch {
    // ignore storage read issues
  }
  return {
    grid: createInitialGrid(),
    score: 0,
    won: false,
    keepPlaying: false,
  };
}

export function load2048BestScore(): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_BEST_KEY);
    const num = raw ? Number(raw) : 0;
    return Number.isFinite(num) && num > 0 ? num : 0;
  } catch {
    return 0;
  }
}

function getTileClasses(value: number): string {
  switch (value) {
    case 0:
      return 'bg-slate-200/70 dark:bg-[#192234] text-transparent';
    case 2:
      return 'bg-white dark:bg-[#222D44] text-slate-800 dark:text-[#E2E8F0] border border-slate-200/90 dark:border-[#2E3C59] shadow-xs';
    case 4:
      return 'bg-[#F5EFE2] dark:bg-[#2A3347] text-slate-900 dark:text-[#F8FAFC] border border-[#E5D7B8] dark:border-[#39455F] shadow-xs';
    case 8:
      return 'bg-[#EAD3A3] dark:bg-[#5E4920] text-[#5C3D00] dark:text-[#FDE68A] border border-[#DFC080] dark:border-[#7B602B]';
    case 16:
      return 'bg-[#DFB96E] dark:bg-[#7A5B1F] text-[#4A2F00] dark:text-[#FEF3C7] border border-[#CFA24E] dark:border-[#9A7428]';
    case 32:
      return 'bg-[#D39B43] dark:bg-[#996B1E] text-white border border-[#BE8630] dark:border-[#B88428]';
    case 64:
      return 'bg-[#C47B2B] dark:bg-[#B25E1F] text-white border border-[#AE6A20] dark:border-[#CC7129]';
    case 128:
      return 'bg-[#B88926] dark:bg-[#C69632] text-white dark:text-[#0B0F17] border border-[#A07419] dark:border-[#DEB04B] shadow-sm';
    case 256:
      return 'bg-[#A67818] dark:bg-[#D4A853] text-white dark:text-[#0B0F17] border border-[#8E6410] dark:border-[#E7BE6B] shadow-sm';
    case 512:
      return 'bg-[#8F6510] dark:bg-[#E2B954] text-white dark:text-[#0B0F17] border border-[#79540B] dark:border-[#F0CD72] shadow-sm';
    case 1024:
      return 'bg-[#7A5308] dark:bg-[#ECC451] text-[#FEF3C7] dark:text-[#0B0F17] border border-[#654305] dark:border-[#F7D778] shadow-md';
    default:
      return 'bg-gradient-to-br from-[#D4A853] to-[#9E741D] dark:from-[#F5C542] dark:to-[#C69223] text-white dark:text-[#0B0F17] border border-[#E6BF67] dark:border-[#FDE08A] shadow-md';
  }
}

function getTileFontSize(value: number): string {
  if (value >= 1024) return 'text-base sm:text-lg';
  if (value >= 128) return 'text-lg sm:text-xl';
  return 'text-xl sm:text-2xl';
}

interface Mini2048CardProps {
  onBestScoreChange?: (score: number) => void;
}

export const Mini2048Card: React.FC<Mini2048CardProps> = ({ onBestScoreChange }) => {
  const [gameState, setGameState] = useState<Persisted2048State>(() => loadInitialState());
  const [bestScore, setBestScore] = useState<number>(() => load2048BestScore());
  const [prevSnapshot, setPrevSnapshot] = useState<{ grid: Grid; score: number } | null>(null);
  const [highlightKeys, setHighlightKeys] = useState<Set<string>>(new Set());

  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);

  const isGameOver = !hasAnyMoves(gameState.grid);
  const showWinOverlay = gameState.won && !gameState.keepPlaying;

  // Persist game state & best score locally
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(gameState));
    } catch {
      // ignore
    }
  }, [gameState]);

  useEffect(() => {
    if (gameState.score > bestScore) {
      setBestScore(gameState.score);
      onBestScoreChange?.(gameState.score);
      try {
        window.localStorage.setItem(STORAGE_BEST_KEY, String(gameState.score));
      } catch {
        // ignore
      }
    }
  }, [gameState.score, bestScore, onBestScoreChange]);

  const handleMove = useCallback(
    (dir: Direction) => {
      setGameState((prev) => {
        if (prev.won && !prev.keepPlaying) return prev;
        if (!hasAnyMoves(prev.grid)) return prev;

        const { nextGrid, moved, gained, mergedKeys } = applyMove(prev.grid, dir);
        if (!moved) return prev;

        setPrevSnapshot({ grid: cloneGrid(prev.grid), score: prev.score });

        const { grid: withNewTile, spawnedKey } = addRandomTile(nextGrid);
        const nextHighlights = new Set<string>(mergedKeys);
        if (spawnedKey) nextHighlights.add(spawnedKey);
        setHighlightKeys(nextHighlights);

        const nextScore = prev.score + gained;
        const nextWon = prev.won || hasReached2048(withNewTile);

        return {
          grid: withNewTile,
          score: nextScore,
          won: nextWon,
          keepPlaying: prev.keepPlaying,
        };
      });
    },
    []
  );

  // Clear subtle pop highlight after animation tick
  useEffect(() => {
    if (highlightKeys.size === 0) return;
    const t = window.setTimeout(() => setHighlightKeys(new Set()), 170);
    return () => window.clearTimeout(t);
  }, [highlightKeys]);

  // Keyboard support (strictly skipped while typing in any input/PIN field)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        handleMove('up');
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        handleMove('down');
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        handleMove('left');
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        handleMove('right');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleMove]);

  const handleRestart = () => {
    setPrevSnapshot(null);
    setHighlightKeys(new Set());
    setGameState({
      grid: createInitialGrid(),
      score: 0,
      won: false,
      keepPlaying: false,
    });
  };

  const handleUndo = () => {
    if (!prevSnapshot) return;
    setGameState((prev) => ({
      ...prev,
      grid: prevSnapshot.grid,
      score: prevSnapshot.score,
    }));
    setPrevSnapshot(null);
    setHighlightKeys(new Set());
  };

  const handlePointerStart = (x: number, y: number) => {
    pointerStartRef.current = { x, y };
  };

  const handlePointerEnd = (x: number, y: number) => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start) return;

    const dx = x - start.x;
    const dy = y - start.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (Math.max(absX, absY) < 22) return;

    if (absX > absY) {
      handleMove(dx > 0 ? 'right' : 'left');
    } else {
      handleMove(dy > 0 ? 'down' : 'up');
    }
  };

  return (
    <section
      id="mini-2048-card"
      aria-label="2048 Mini Oyunu"
      className="rounded-2xl bg-white dark:bg-[#121824] border border-slate-200/80 dark:border-[#1F293B] p-4 sm:p-5"
    >
      <div className="max-w-[348px] mx-auto space-y-3.5">
        {/* Compact Header: Title + Score / Best + Undo / Reset */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="font-num text-xl font-bold tracking-tight text-[#9E741D] dark:text-[#D4A853]">
              2048
            </span>
            <span className="text-[11px] font-medium text-slate-400 dark:text-[#64748B]">
              Mini
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-[#192132] border border-slate-200/80 dark:border-[#243046] text-center min-w-[58px]">
              <div className="text-[9px] uppercase tracking-wider font-semibold text-slate-400 dark:text-[#64748B] leading-none">
                Skor
              </div>
              <div className="mt-0.5 font-num text-xs font-bold text-slate-800 dark:text-[#F1F5F9] leading-none">
                {gameState.score}
              </div>
            </div>

            <div className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-[#192132] border border-slate-200/80 dark:border-[#243046] text-center min-w-[58px]">
              <div className="flex items-center justify-center gap-0.5 text-[9px] uppercase tracking-wider font-semibold text-[#9E741D] dark:text-[#D4A853] leading-none">
                <Trophy className="w-2.5 h-2.5" />
                <span>En İyi</span>
              </div>
              <div className="mt-0.5 font-num text-xs font-bold text-slate-800 dark:text-[#F1F5F9] leading-none">
                {bestScore}
              </div>
            </div>

            <button
              id="btn-2048-undo"
              type="button"
              onClick={handleUndo}
              disabled={!prevSnapshot}
              aria-label="Son hamleyi geri al"
              title="Geri al"
              className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-[#192132] dark:hover:bg-[#222D42] border border-slate-200/80 dark:border-[#243046] text-slate-600 dark:text-[#CBD5E1] disabled:opacity-35 inline-flex items-center justify-center transition-colors cursor-pointer disabled:cursor-default"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>

            <button
              id="btn-2048-restart"
              type="button"
              onClick={handleRestart}
              aria-label="Yeni oyun başlat"
              title="Yeni oyun"
              className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-[#192132] dark:hover:bg-[#222D42] border border-slate-200/80 dark:border-[#243046] text-slate-600 dark:text-[#CBD5E1] inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 4x4 Interactive Swipe & Pointer Board */}
        <div
          id="mini-2048-board"
          onTouchStart={(e) => {
            if (e.touches.length === 1) {
              handlePointerStart(e.touches[0].clientX, e.touches[0].clientY);
            }
          }}
          onTouchEnd={(e) => {
            if (e.changedTouches.length >= 1) {
              handlePointerEnd(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
            }
          }}
          onMouseDown={(e) => handlePointerStart(e.clientX, e.clientY)}
          onMouseUp={(e) => handlePointerEnd(e.clientX, e.clientY)}
          className="relative aspect-square w-full rounded-2xl bg-slate-100 dark:bg-[#0D131F] border border-slate-200/90 dark:border-[#1E293D] p-2.5 grid grid-cols-4 grid-rows-4 gap-2 touch-none select-none"
        >
          {gameState.grid.map((row, rIdx) =>
            row.map((val, cIdx) => {
              const cellKey = `${rIdx}-${cIdx}`;
              const isHighlighted = highlightKeys.has(cellKey);
              return (
                <div
                  key={cellKey}
                  className={`rounded-xl flex items-center justify-center font-num font-bold transition-transform duration-150 ${getTileClasses(
                    val
                  )} ${getTileFontSize(val)} ${isHighlighted ? 'scale-[1.06]' : 'scale-100'}`}
                >
                  {val > 0 ? val : ''}
                </div>
              );
            })
          )}

          {/* 2048 Victory Overlay */}
          {showWinOverlay && (
            <div className="absolute inset-0 rounded-2xl bg-white/85 dark:bg-[#0B0F17]/85 backdrop-blur-xs flex flex-col items-center justify-center gap-3 p-4 text-center">
              <div className="font-num text-2xl font-bold text-[#9E741D] dark:text-[#F5C542]">
                2048!
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setGameState((prev) => ({ ...prev, keepPlaying: true }))
                  }
                  className="px-3.5 py-2 rounded-xl bg-[#B88926] dark:bg-[#D4A853] text-white dark:text-[#0B0F17] text-xs font-semibold cursor-pointer"
                >
                  Devam Et
                </button>
                <button
                  type="button"
                  onClick={handleRestart}
                  className="px-3.5 py-2 rounded-xl bg-slate-200 dark:bg-[#1E293D] text-slate-800 dark:text-[#E2E8F0] text-xs font-semibold cursor-pointer"
                >
                  Yeni Oyun
                </button>
              </div>
            </div>
          )}

          {/* Game Over Overlay */}
          {isGameOver && !showWinOverlay && (
            <div className="absolute inset-0 rounded-2xl bg-white/85 dark:bg-[#0B0F17]/85 backdrop-blur-xs flex flex-col items-center justify-center gap-3 p-4 text-center">
              <div className="space-y-0.5">
                <div className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  Oyun Bitti
                </div>
                <div className="text-xs font-num text-slate-500 dark:text-[#8494AB]">
                  Skor: {gameState.score}
                </div>
              </div>
              <button
                type="button"
                onClick={handleRestart}
                className="px-4 py-2 rounded-xl bg-[#B88926] dark:bg-[#D4A853] text-white dark:text-[#0B0F17] text-xs font-semibold cursor-pointer"
              >
                Tekrar Oyna
              </button>
            </div>
          )}
        </div>

        {/* Minimal Hint Footer */}
        <p className="text-center text-[11px] text-slate-400 dark:text-[#64748B]">
          Aynı sayıları birleştirmek için kaydırın
        </p>
      </div>
    </section>
  );
};
