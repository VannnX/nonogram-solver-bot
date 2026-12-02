// Nonogram solver: exact DP line solving + propagation to a fixpoint,
// probing (try each unknown cell both ways; a value that contradicts is
// ruled out), and depth-first search branching on the first unknown cell
// of the most constrained line. Deterministic: all budgets are counts of
// line solves, never the wall clock. No clock, environment, or file reads
// beyond /input and /output (via the grader's env overrides) and /bot.
// Node built-ins only. Plain JavaScript in a .ts file (erasable syntax).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// ---------- puzzle parsing ----------
function parsePuzzle(text) {
  const lines = text.split('\n').filter((l) => l.length > 0);
  const [W, H] = lines[0].split(' ').map(Number);
  const clue = (l) => (l === '0' ? [] : l.split(' ').map(Number));
  const rows = [];
  const cols = [];
  for (let r = 0; r < H; r++) rows.push(clue(lines[1 + r]));
  for (let c = 0; c < W; c++) cols.push(clue(lines[1 + H + c]));
  return { W, H, rows, cols };
}

function cluesMatch(line, clues) {
  const runs = [];
  let cur = 0;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === 1) cur++;
    else if (cur > 0) { runs.push(cur); cur = 0; }
  }
  if (cur > 0) runs.push(cur);
  if (runs.length !== clues.length) return false;
  for (let i = 0; i < runs.length; i++) if (runs[i] !== clues[i]) return false;
  return true;
}

function verifyGrid(grid, p) {
  const line = new Int8Array(Math.max(p.W, p.H));
  for (let r = 0; r < p.H; r++) {
    for (let c = 0; c < p.W; c++) line[c] = grid[r * p.W + c];
    if (!cluesMatch(line.subarray(0, p.W), p.rows[r])) return false;
  }
  for (let c = 0; c < p.W; c++) {
    for (let r = 0; r < p.H; r++) line[r] = grid[r * p.W + c];
    if (!cluesMatch(line.subarray(0, p.H), p.cols[c])) return false;
  }
  return true;
}

// ---------- exact line solver (DP) ----------
// Cell states: -1 unknown, 0 empty, 1 filled.
// solveLine(s, n, clues): returns 1 if it set cells, 0 if no change,
// -1 if no placement fits (contradiction). Mutates s in place.
// F/G tables use fixed stride 64 (a line of at most 70 cells has at most
// 35 blocks). Buffers are reused; nothing is allocated per call except
// the small diff array, which is also reused.
const STRIDE = 64;
const MAXN = 71;
const F = new Uint8Array((MAXN + 1) * STRIDE);
const G = new Uint8Array((MAXN + 1) * STRIDE);
const badPref = new Int32Array(MAXN + 1);
const diffArr = new Int32Array(MAXN + 1);
const lineBuf = new Int8Array(MAXN);

// Work accounting: one unit per line solve, shared per puzzle.
let workUsed = 0;
let workBudget = Infinity;

function solveLine(s, n, clues) {
  const k = clues.length;
  badPref[0] = 0;
  for (let i = 0; i < n; i++) badPref[i + 1] = badPref[i] + (s[i] === 0 ? 1 : 0);
  const blockFits = (start, j) => {
    const L = clues[j];
    const end = start + L;
    if (end > n) return false;
    if (badPref[end] - badPref[start] !== 0) return false;
    if (end < n && s[end] === 1) return false; // separator after must be empty-able
    return true;
  };
  // F[pos][j]: first j blocks placeable in [0,pos), ending on a clean
  // boundary (the cell before pos is empty, or pos is 0).
  F.fill(0, 0, (n + 1) * STRIDE);
  F[0] = 1;
  for (let pos = 0; pos < n; pos++) {
    for (let j = 0; j <= k; j++) {
      if (!F[pos * STRIDE + j]) continue;
      if (s[pos] !== 1) F[(pos + 1) * STRIDE + j] = 1;
      if (j < k) {
        const L = clues[j];
        const end = pos + L;
        if (end <= n && blockFits(pos, j)) {
          const nxt = end === n ? end : end + 1;
          F[nxt * STRIDE + j + 1] = 1;
        }
      }
    }
  }
  if (!F[n * STRIDE + k]) return -1;
  // G[pos][j]: blocks j..k-1 placeable in [pos,n), clean start at pos.
  G.fill(0, 0, (n + 1) * STRIDE);
  G[n * STRIDE + k] = 1;
  for (let pos = n; pos >= 0; pos--) {
    for (let j = k; j >= 0; j--) {
      if (pos === n && j === k) continue;
      let v = 0;
      if (pos < n && s[pos] !== 1 && G[(pos + 1) * STRIDE + j]) v = 1;
      if (!v && j < k) {
        const L = clues[j];
        const end = pos + L;
        if (end <= n && blockFits(pos, j)) {
          const nxt = end === n ? end : end + 1;
          if (G[nxt * STRIDE + j + 1]) v = 1;
        }
      }
      G[pos * STRIDE + j] = v;
    }
  }
  // Cells possibly filled: mark every valid block placement's range.
  diffArr.fill(0, 0, n + 1);
  for (let j = 0; j < k; j++) {
    const L = clues[j];
    for (let start = 0; start + L <= n; start++) {
      if (!F[start * STRIDE + j]) continue;
      if (!blockFits(start, j)) continue;
      const end = start + L;
      const nxt = end === n ? end : end + 1;
      if (!G[nxt * STRIDE + j + 1]) continue;
      diffArr[start]++; diffArr[end]--;
    }
  }
  let changed = 0;
  let run = 0;
  for (let c = 0; c < n; c++) {
    run += diffArr[c];
    const fillable = run > 0;
    let emptyable = false;
    if (s[c] !== 1) {
      for (let j = 0; j <= k; j++) {
        if (F[c * STRIDE + j] && G[(c + 1) * STRIDE + j]) { emptyable = true; break; }
      }
      if (!emptyable) {
        // Cell c empty as the separator after block j-1 ending at c.
        for (let j = 1; j <= k; j++) {
          const L = clues[j - 1];
          const start = c - L;
          if (start < 0) continue;
          if (!F[start * STRIDE + j - 1]) continue;
          if (!blockFits(start, j - 1)) continue;
          if (!G[(c + 1) * STRIDE + j]) continue;
          emptyable = true; break;
        }
      }
    }
    if (s[c] === -1) {
      if (!fillable && !emptyable) return -1;
      if (fillable && !emptyable) { s[c] = 1; changed = 1; }
      else if (emptyable && !fillable) { s[c] = 0; changed = 1; }
    } else if (s[c] === 0) {
      if (!emptyable) return -1;
    } else {
      if (!fillable) return -1;
    }
  }
  return changed;
}

// ---------- propagation ----------
// Returns 'solved' | 'stuck' | 'contradiction' | 'budget'.
// seedR/seedC (optional Uint8Arrays) start only those lines dirty; without
// them every line starts dirty. A line is solved again only when a
// perpendicular line changed one of its cells.
function propagate(grid, p, seedR, seedC) {
  const { W, H } = p;
  const rowDirty = seedR ? Uint8Array.from(seedR) : new Uint8Array(H).fill(1);
  const colDirty = seedC ? Uint8Array.from(seedC) : new Uint8Array(W).fill(1);
  for (;;) {
    for (let r = 0; r < H; r++) {
      if (!rowDirty[r]) continue;
      rowDirty[r] = 0;
      for (let c = 0; c < W; c++) lineBuf[c] = grid[r * W + c];
      if (++workUsed > workBudget) return 'budget';
      const res = solveLine(lineBuf, W, p.rows[r]);
      if (res === -1) return 'contradiction';
      if (res === 1) {
        for (let c = 0; c < W; c++) {
          if (lineBuf[c] !== grid[r * W + c]) { grid[r * W + c] = lineBuf[c]; colDirty[c] = 1; }
        }
      }
    }
    for (let c = 0; c < W; c++) {
      if (!colDirty[c]) continue;
      colDirty[c] = 0;
      for (let r = 0; r < H; r++) lineBuf[r] = grid[r * W + c];
      if (++workUsed > workBudget) return 'budget';
      const res = solveLine(lineBuf, H, p.cols[c]);
      if (res === -1) return 'contradiction';
      if (res === 1) {
        for (let r = 0; r < H; r++) {
          if (lineBuf[r] !== grid[r * W + c]) { grid[r * W + c] = lineBuf[r]; rowDirty[r] = 1; }
        }
      }
    }
    let still = false;
    for (let r = 0; r < H; r++) if (rowDirty[r]) { still = true; break; }
    if (!still) for (let c = 0; c < W; c++) if (colDirty[c]) { still = true; break; }
    if (!still) break;
  }
  for (let i = 0; i < grid.length; i++) if (grid[i] === -1) return 'stuck';
  return 'solved';
}

// ---------- probing ----------
// One trial: set cell to value on a copy, propagate from that cell's
// row and column only.
function trial(grid, p, cell, value) {
  const { W, H } = p;
  const g = Int8Array.from(grid);
  g[cell] = value;
  const seedR = new Uint8Array(H);
  const seedC = new Uint8Array(W);
  seedR[(cell / W) | 0] = 1;
  seedC[cell % W] = 1;
  const status = propagate(g, p, seedR, seedC);
  return { grid: g, status };
}

// Probing on grid (changed in place): line solving, then each unknown cell
// tried filled and empty; a value that contradicts is ruled out, and the
// cells both trials agree on are set. Repeats until a full pass moves
// nothing. Returns 'solved' | 'stuck' | 'contradiction' | 'budget'.
function probe(grid, p) {
  let st = propagate(grid, p);
  if (st !== 'stuck') return st;
  const { W, H } = p;
  for (let moved = true; moved;) {
    moved = false;
    for (let cell = 0; cell < grid.length; cell++) {
      if (grid[cell] !== -1) continue;
      if (workUsed > workBudget) return 'stuck';
      const a = trial(grid, p, cell, 1);
      if (a.status === 'solved') { grid.set(a.grid); return 'solved'; }
      const b = trial(grid, p, cell, 0);
      if (a.status === 'budget' || b.status === 'budget') return 'stuck';
      if (b.status === 'solved' && a.status === 'contradiction') { grid.set(b.grid); return 'solved'; }
      if (a.status === 'contradiction' && b.status === 'contradiction') return 'contradiction';
      if (a.status === 'contradiction') { grid.set(b.grid); moved = true; }
      else if (b.status === 'contradiction') { grid.set(a.grid); moved = true; }
      else {
        let changed = false;
        for (let i = 0; i < grid.length; i++) {
          if (grid[i] === -1 && a.grid[i] !== -1 && a.grid[i] === b.grid[i]) {
            grid[i] = a.grid[i];
            changed = true;
          }
        }
        if (changed) {
          const s2 = propagate(grid, p);
          if (s2 !== 'stuck') return s2;
          moved = true;
        }
      }
    }
  }
  return 'stuck';
}

// ---------- search ----------
// The unknown cell to branch on: the first unknown cell of the line with
// the fewest unknown cells.
function branchCell(grid, p) {
  const { W, H } = p;
  let best = -1;
  let bestCount = Infinity;
  for (let r = 0; r < H; r++) {
    let n = 0;
    let first = -1;
    for (let c = 0; c < W; c++) {
      if (grid[r * W + c] === -1) { n++; if (first < 0) first = r * W + c; }
    }
    if (n > 0 && n < bestCount) { bestCount = n; best = first; }
  }
  for (let c = 0; c < W; c++) {
    let n = 0;
    let first = -1;
    for (let r = 0; r < H; r++) {
      if (grid[r * W + c] === -1) { n++; if (first < 0) first = r * W + c; }
    }
    if (n > 0 && n < bestCount) { bestCount = n; best = first; }
  }
  return best;
}

function search(grid, p) {
  const st = probe(grid, p);
  if (st === 'solved') return grid;
  if (st !== 'stuck') return null;
  const cell = branchCell(grid, p);
  if (cell < 0) return null;
  for (const v of [1, 0]) {
    if (workUsed > workBudget) return null;
    const child = Int8Array.from(grid);
    child[cell] = v;
    const res = search(child, p);
    if (res) return res;
  }
  return null;
}

// Work budgets (line solves) per puzzle, by area. The mid tier is where
// probing cracks the puzzle, so it gets a generous budget; the large tier
// is probe-resistant, so it gets one root probe plus a few branches and
// then falls back instead of burning the whole wall.
function workBudgetFor(p) {
  const area = p.W * p.H;
  if (area <= 600) return 30000;
  if (area <= 1200) return 60000;
  if (area <= 2500) return 300000;
  return 60000;
}

function solvePuzzle(p) {
  workUsed = 0;
  workBudget = workBudgetFor(p);
  const grid = new Int8Array(p.W * p.H).fill(-1);
  const solved = search(grid, p);
  if (solved && verifyGrid(solved, p)) {
    return { grid: solved, solved: true, work: workUsed, budget: workBudget };
  }
  // Best effort: root propagation partial grid, unknowns as empty. Always
  // well-formed, so the instance stays answered even when unsolved.
  workUsed = 0;
  workBudget = Infinity;
  const partial = new Int8Array(p.W * p.H).fill(-1);
  propagate(partial, p);
  const out = new Int8Array(p.W * p.H);
  for (let i = 0; i < out.length; i++) out[i] = partial[i] === 1 ? 1 : 0;
  if (verifyGrid(out, p)) return { grid: out, solved: true, work: workUsed, budget: workBudgetFor(p) };
  return { grid: out, solved: false, work: workUsed, budget: workBudgetFor(p) };
}

// ---------- main ----------
function gridText(grid, p) {
  const lines = [];
  for (let r = 0; r < p.H; r++) {
    let s = '';
    for (let c = 0; c < p.W; c++) s += grid[r * p.W + c] === 1 ? '#' : '.';
    lines.push(s);
  }
  return lines.join('\n') + '\n';
}

const ids = readdirSync(I).sort();
// Smallest first so a hard large puzzle cannot starve the easy ones.
// Budgets are per-instance work budgets (deterministic), so order does not
// change any instance's result.
const jobs = ids.map((id) => {
  const p = parsePuzzle(readFileSync(join(I, id, 'puzzle.txt'), 'utf8'));
  return { id, p };
});
jobs.sort((a, b) => (a.p.W * a.p.H - b.p.W * b.p.H) || (a.id < b.id ? -1 : 1));

for (const { id, p } of jobs) {
  const { grid } = solvePuzzle(p);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), gridText(grid, p));
}
