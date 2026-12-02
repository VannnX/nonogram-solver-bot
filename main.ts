import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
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
const MAXN = 71;
const FWD_LO = new Int32Array(MAXN + 1);
const FWD_HI = new Int32Array(MAXN + 1);
const BWD_LO = new Int32Array(MAXN + 1);
const BWD_HI = new Int32Array(MAXN + 1);
const badPref = new Int32Array(MAXN + 1);
const runLen = new Int32Array(MAXN + 1);
const FIT_LO = new Int32Array(MAXN);
const FIT_HI = new Int32Array(MAXN);
const diffArr = new Int32Array(MAXN + 1);
const lineBuf = new Int8Array(MAXN);
let workUsed = 0;
let workBudget = Infinity;
let workLimit = Infinity;
function solveLine(s, n, clues) {
  const k = clues.length;
  if (k === 0) {
    let changed = 0;
    for (let i = 0; i < n; i++) {
      if (s[i] === 1) return -1;
      if (s[i] === -1) { s[i] = 0; changed = 1; }
    }
    return changed;
  }
  runLen[n] = 0;
  for (let i = n - 1; i >= 0; i--) runLen[i] = s[i] === 0 ? 0 : runLen[i + 1] + 1;
  FIT_LO.fill(0, 0, n);
  FIT_HI.fill(0, 0, n);
  for (let j = 0; j < k; j++) {
    const L = clues[j];
    for (let p = 0; p + L <= n; p++) {
      if (runLen[p] < L) continue;
      const e = p + L;
      if (e < n && s[e] === 1) continue;
      if (j < 32) FIT_LO[p] |= 1 << j;
      else FIT_HI[p] |= 1 << (j - 32);
    }
  }
  FWD_LO.fill(0, 0, n + 1);
  FWD_HI.fill(0, 0, n + 1);
  FWD_LO[0] = 1;
  for (let p = 0; p < n; p++) {
    const lo = FWD_LO[p];
    const hi = FWD_HI[p];
    if (!lo && !hi) continue;
    if (s[p] !== 1) { FWD_LO[p + 1] |= lo; FWD_HI[p + 1] |= hi; }
    let m = lo & FIT_LO[p];
    while (m) {
      const b = m & -m;
      const j = 31 - Math.clz32(b);
      m ^= b;
      const e = p + clues[j];
      const nx = e === n ? e : e + 1;
      if (j + 1 < 32) FWD_LO[nx] |= 1 << (j + 1);
      else FWD_HI[nx] |= 1 << (j + 1 - 32);
    }
    m = hi & FIT_HI[p];
    while (m) {
      const b = m & -m;
      const j = 31 - Math.clz32(b) + 32;
      m ^= b;
      const e = p + clues[j];
      const nx = e === n ? e : e + 1;
      if (j + 1 < 32) FWD_LO[nx] |= 1 << (j + 1);
      else FWD_HI[nx] |= 1 << (j + 1 - 32);
    }
  }
  const hasK = k < 32 ? (FWD_LO[n] >> k) & 1 : (FWD_HI[n] >> (k - 32)) & 1;
  if (!hasK) return -1;
  BWD_LO.fill(0, 0, n + 1);
  BWD_HI.fill(0, 0, n + 1);
  if (k < 32) BWD_LO[n] = 1 << k;
  else BWD_HI[n] = 1 << (k - 32);
  for (let p = n - 1; p >= 0; p--) {
    let lo = 0;
    let hi = 0;
    if (s[p] !== 1) { lo = BWD_LO[p + 1]; hi = BWD_HI[p + 1]; }
    let m = FIT_LO[p];
    while (m) {
      const b = m & -m;
      const j = 31 - Math.clz32(b);
      m ^= b;
      const e = p + clues[j];
      const nx = e === n ? e : e + 1;
      if (j + 1 < 32 ? (BWD_LO[nx] >> (j + 1)) & 1 : (BWD_HI[nx] >> (j + 1 - 32)) & 1) lo |= 1 << j;
    }
    m = FIT_HI[p];
    while (m) {
      const b = m & -m;
      const j = 31 - Math.clz32(b) + 32;
      m ^= b;
      const e = p + clues[j];
      const nx = e === n ? e : e + 1;
      if (j + 1 < 32 ? (BWD_LO[nx] >> (j + 1)) & 1 : (BWD_HI[nx] >> (j + 1 - 32)) & 1) hi |= 1 << (j - 32);
    }
    BWD_LO[p] = lo;
    BWD_HI[p] = hi;
  }
  diffArr.fill(0, 0, n + 1);
  for (let st = 0; st < n; st++) {
    let m = FWD_LO[st] & FIT_LO[st];
    while (m) {
      const b = m & -m;
      const j = 31 - Math.clz32(b);
      m ^= b;
      const e = st + clues[j];
      const nx = e === n ? e : e + 1;
      if (j + 1 < 32 ? (BWD_LO[nx] >> (j + 1)) & 1 : (BWD_HI[nx] >> (j + 1 - 32)) & 1) {
        diffArr[st]++;
        diffArr[e]--;
      }
    }
    m = FWD_HI[st] & FIT_HI[st];
    while (m) {
      const b = m & -m;
      const j = 31 - Math.clz32(b) + 32;
      m ^= b;
      const e = st + clues[j];
      const nx = e === n ? e : e + 1;
      if (j + 1 < 32 ? (BWD_LO[nx] >> (j + 1)) & 1 : (BWD_HI[nx] >> (j + 1 - 32)) & 1) {
        diffArr[st]++;
        diffArr[e]--;
      }
    }
  }
  let changed = 0;
  let run = 0;
  for (let c = 0; c < n; c++) {
    run += diffArr[c];
    const fillable = run > 0;
    let emptyable = (FWD_LO[c] & BWD_LO[c + 1]) !== 0 || (FWD_HI[c] & BWD_HI[c + 1]) !== 0;
    if (!emptyable) {
      for (let j = 1; j <= k; j++) {
        const st = c - clues[j - 1];
        if (st < 0) continue;
        const f = j - 1 < 32 ? (FWD_LO[st] >> (j - 1)) & 1 : (FWD_HI[st] >> (j - 1 - 32)) & 1;
        if (!f) continue;
        const fit = j - 1 < 32 ? (FIT_LO[st] >> (j - 1)) & 1 : (FIT_HI[st] >> (j - 1 - 32)) & 1;
        if (!fit) continue;
        const e = st + clues[j - 1];
        const nx = e === n ? e : e + 1;
        const b = j < 32 ? (BWD_LO[nx] >> j) & 1 : (BWD_HI[nx] >> (j - 32)) & 1;
        if (b) { emptyable = true; break; }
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
const MAXC = 4901;
const chg = new Int32Array(MAXC);
let chgLen = 0;
let curGrid = null;
function revert(to) {
  while (chgLen > to) { const i = chg[--chgLen]; curGrid[i] = -1; }
}
function setCell(grid, i, v) {
  grid[i] = v;
  chg[chgLen++] = i;
}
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
          if (lineBuf[c] !== grid[r * W + c]) {
            setCell(grid, r * W + c, lineBuf[c]);
            colDirty[c] = 1;
          }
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
          if (lineBuf[r] !== grid[r * W + c]) {
            setCell(grid, r * W + c, lineBuf[r]);
            rowDirty[r] = 1;
          }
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
function trial(grid, p, cell, value) {
  const { W, H } = p;
  const cp = chgLen;
  setCell(grid, cell, value);
  const seedR = new Uint8Array(H);
  const seedC = new Uint8Array(W);
  seedR[(cell / W) | 0] = 1;
  seedC[cell % W] = 1;
  const status = propagate(grid, p, seedR, seedC);
  const n = chgLen - cp;
  const changes = new Int32Array(n * 2);
  for (let i = 0; i < n; i++) {
    changes[i * 2] = chg[cp + i];
    changes[i * 2 + 1] = grid[chg[cp + i]];
  }
  revert(cp);
  return { status, changes };
}
function applyChanges(grid, changes) {
  for (let i = 0; i < changes.length; i += 2) setCell(grid, changes[i], changes[i + 1]);
}
const stamp = new Int32Array(MAXC);
const stampVal = new Int8Array(MAXC);
let stampGen = 0;
function agreement(a, b) {
  const gen = ++stampGen;
  for (let i = 0; i < a.length; i += 2) {
    stamp[a[i]] = gen;
    stampVal[a[i]] = a[i + 1];
  }
  const out = [];
  for (let i = 0; i < b.length; i += 2) {
    if (stamp[b[i]] === gen && stampVal[b[i]] === b[i + 1]) out.push(b[i], b[i + 1]);
  }
  return out;
}
let probeBestCell = -1;
let probeBestImpact = -1;
function probeCells(grid, p, cells) {
  probeBestCell = -1;
  probeBestImpact = -1;
  for (let moved = true; moved;) {
    moved = false;
    for (let ci = 0; ci < cells.length; ci++) {
      const cell = cells[ci];
      if (grid[cell] !== -1) continue;
      if (workUsed > workBudget || workUsed > workLimit) return 'stuck';
      const a = trial(grid, p, cell, 1);
      if (a.status === 'solved') { applyChanges(grid, a.changes); return 'solved'; }
      const b = trial(grid, p, cell, 0);
      {
        const imp = (a.changes.length + b.changes.length) / 2;
        if (imp > probeBestImpact) { probeBestImpact = imp; probeBestCell = cell; }
      }
      if (a.status === 'budget' || b.status === 'budget') return 'stuck';
      if (b.status === 'solved' && a.status === 'contradiction') { applyChanges(grid, b.changes); return 'solved'; }
      if (a.status === 'contradiction' && b.status === 'contradiction') return 'contradiction';
      if (a.status === 'contradiction') { applyChanges(grid, b.changes); moved = true; }
      else if (b.status === 'contradiction') { applyChanges(grid, a.changes); moved = true; }
      else {
        const forced = agreement(a.changes, b.changes);
        if (forced.length) {
          applyChanges(grid, forced);
          const s2 = propagate(grid, p);
          if (s2 !== 'stuck') return s2;
          moved = true;
        }
      }
    }
  }
  return 'stuck';
}
function unknownCells(grid) {
  const out = [];
  for (let i = 0; i < grid.length; i++) if (grid[i] === -1) out.push(i);
  return out;
}
function countPlacements(lv, clues, cap) {
  const n = lv.length, k = clues.length;
  const F = new Float64Array((n + 1) * (k + 1));
  const at = (i, j) => i * (k + 1) + j;
  F[at(0, 0)] = 1;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= k; j++) {
      const cur = F[at(i, j)];
      if (!cur) continue;
      if (lv[i] !== 1) F[at(i + 1, j)] = Math.min(cap + 1, F[at(i + 1, j)] + cur);
      if (j < k) {
        const L = clues[j];
        if (i + L <= n) {
          let ok = true;
          for (let t = i; t < i + L; t++) if (lv[t] === 0) { ok = false; break; }
          if (ok) {
            const e = i + L;
            if (e === n) F[at(e, j + 1)] = Math.min(cap + 1, F[at(e, j + 1)] + cur);
            else if (lv[e] !== 1) F[at(e + 1, j + 1)] = Math.min(cap + 1, F[at(e + 1, j + 1)] + cur);
          }
        }
      }
    }
  }
  return Math.min(cap + 1, F[at(n, k)]);
}
function enumPlacements(lv, clues, cap) {
  const n = lv.length, k = clues.length;
  const out = [];
  const cur = new Int8Array(n);
  const suf = new Int32Array(k + 1);
  for (let j = k - 1; j >= 0; j--) suf[j] = suf[j + 1] + clues[j] + 1;
  function rec(j, pos) {
    if (out.length >= cap) return;
    if (j === k) {
      for (let i = pos; i < n; i++) if (lv[i] === 1) return;
      const pl = [];
      for (let i = 0; i < n; i++) if (lv[i] === -1) pl.push([i, cur[i]]);
      out.push(pl);
      return;
    }
    const L = clues[j];
    const maxS = n - (suf[j] - 1);
    for (let s = pos; s <= maxS; s++) {
      let ok = true;
      for (let i = pos; i < s; i++) if (lv[i] === 1) { ok = false; break; }
      if (!ok) break;
      for (let i = s; i < s + L; i++) if (lv[i] === 0) { ok = false; break; }
      if (!ok) continue;
      if (s + L < n && lv[s + L] === 1) continue;
      for (let i = s; i < s + L; i++) cur[i] = 1;
      rec(j + 1, s + L + 1);
      for (let i = s; i < s + L; i++) cur[i] = 0;
      if (out.length >= cap) return;
      if (lv[s] === 1) break;
    }
  }
  rec(0, 0);
  return out;
}
let hybLineNodes = 0, hybLbpRuns = 0;
function hybridSearch(grid, p, depth) {
  const cp = chgLen;
  const st = propagate(grid, p);
  if (st === 'solved') return true;
  if (st !== 'stuck') { revert(cp); return false; }
  if (workUsed > workBudget) { revert(cp); return false; }
  const { W, H } = p;
  const lineInfo = [];
  for (let r = 0; r < H; r++) {
    let unk = 0;
    for (let c = 0; c < W; c++) if (grid[r * W + c] === -1) unk++;
    if (unk) lineInfo.push([unk, true, r]);
  }
  for (let c = 0; c < W; c++) {
    let unk = 0;
    for (let r = 0; r < H; r++) if (grid[r * W + c] === -1) unk++;
    if (unk) lineInfo.push([unk, false, c]);
  }
  lineInfo.sort((a, b) => a[0] - b[0]);
  let best = null;
  for (let li = 0; li < lineInfo.length && li < 12; li++) {
    const [, isRow, idx] = lineInfo[li];
    const n = isRow ? W : H;
    const lv = new Int8Array(n);
    if (isRow) for (let c = 0; c < W; c++) lv[c] = grid[idx * W + c];
    else for (let r = 0; r < H; r++) lv[r] = grid[r * W + idx];
    const clues = isRow ? p.rows[idx] : p.cols[idx];
    const cnt = countPlacements(lv, clues, 8);
    if (cnt === 0) { revert(cp); return false; }
    if (cnt === 1) continue;
    if (!best || cnt < best.cnt) {
      best = { isRow, idx, cnt, lv, clues };
      if (cnt <= 2) break;
    }
  }
  if (best && best.cnt <= 8 && hybLineNodes < 40) {
    hybLineNodes++;
    const pls = enumPlacements(best.lv, best.clues, 8);
    if (pls.length) {
      for (const pl of pls) {
        if (workUsed > workBudget) { revert(cp); return false; }
        const cp2 = chgLen;
        for (const [pos, val] of pl) {
          const cell = best.isRow ? best.idx * W + pos : pos * W + best.idx;
          setCell(grid, cell, val);
        }
        if (hybridSearch(grid, p, depth + 1)) return true;
        revert(cp2);
      }
      revert(cp);
      return false;
    }
  }
  if (hybLbpRuns > 100) { revert(cp); return false; }
  const iters = lbpFirst ? 25 : 6;
  lbpFirst = false;
  if (!runLBP(grid, p, iters)) { revert(cp); return false; }
  hybLbpRuns++;
  workUsed += 2000;
  const cpBulk = chgLen;
  const conf = [];
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] !== -1) continue;
    const bel = msgR[i] + msgC[i];
    if (Math.abs(bel) > 8) conf.push([Math.abs(bel), i, bel > 0 ? 1 : 0]);
  }
  conf.sort((a, b) => b[0] - a[0]);
  let bulkBad = false;
  for (let ci = 0; ci < conf.length; ci++) {
    const cell = conf[ci][1];
    const val = conf[ci][2];
    if (grid[cell] !== -1) continue;
    if (workUsed > workBudget) { revert(cp); return false; }
    const cp2 = chgLen;
    setCell(grid, cell, val);
    let s2 = propagate(grid, p);
    if (s2 === 'solved') return true;
    if (s2 === 'budget') { revert(cp); return false; }
    if (s2 === 'contradiction') {
      revert(cp2);
      setCell(grid, cell, 1 - val);
      s2 = propagate(grid, p);
      if (s2 === 'solved') return true;
      if (s2 === 'budget') { revert(cp); return false; }
      if (s2 === 'contradiction') {
        if (depth <= 2) { bulkBad = true; break; }
        revert(cp); return false;
      }
    }
  }
  let bestCell = -1, bestVal = 1;
  if (!bulkBad) {
    [bestCell, bestVal] = pickBranchCell(grid);
    if (bestCell >= 0 && tryBranchHyb(grid, p, depth, bestCell, bestVal)) return true;
  }
  revert(cpBulk);
  [bestCell, bestVal] = pickBranchCell(grid);
  if (bestCell < 0) { revert(cp); return false; }
  if (tryBranchHyb(grid, p, depth, bestCell, bestVal)) return true;
  revert(cp);
  return false;
}
function tryBranchHyb(grid, p, depth, best, bestVal) {
  for (const v of [bestVal, 1 - bestVal]) {
    if (workUsed > workBudget) return false;
    const cp2 = chgLen;
    setCell(grid, best, v);
    if (hybridSearch(grid, p, depth + 1)) return true;
    revert(cp2);
  }
  return false;
}
const msgR = new Float64Array(MAXC);
const msgC = new Float64Array(MAXC);
const LBPN = 71;
const LBPK = 36;
const LBF = new Float64Array((LBPN + 1) * (LBPK + 1));
const LBB = new Float64Array((LBPN + 1) * (LBPK + 1));
const LBW = new Float64Array(LBPN + 1); // prefix sums of incoming weights
const LBLO = new Float64Array(LBPN);
function lad(a, b) {
  if (a === -Infinity) return b;
  if (b === -Infinity) return a;
  if (a - b > 30) return a;
  if (b - a > 30) return b;
  const m = a > b ? a : b;
  return m + Math.log1p(Math.exp(-Math.abs(a - b)));
}
function lineLogOdds(s, n, clues, w, out) {
  const k = clues.length;
  if (k === 0) {
    for (let i = 0; i < n; i++) {
      if (s[i] === 1) return false;
      out[i] = -30;
    }
    return true;
  }
  LBW[0] = 0;
  for (let i = 0; i < n; i++) LBW[i + 1] = LBW[i] + w[i];
  runLen[n] = 0;
  for (let i = n - 1; i >= 0; i--) runLen[i] = s[i] === 0 ? 0 : runLen[i + 1] + 1;
  FIT_LO.fill(0, 0, n);
  FIT_HI.fill(0, 0, n);
  for (let j = 0; j < k; j++) {
    const L = clues[j];
    for (let pp = 0; pp + L <= n; pp++) {
      if (runLen[pp] < L) continue;
      const e = pp + L;
      if (e < n && s[e] === 1) continue;
      if (j < 32) FIT_LO[pp] |= 1 << j;
      else FIT_HI[pp] |= 1 << (j - 32);
    }
  }
  const W = k + 1;
  const idx = (pp, j) => pp * W + j;
  LBF.fill(-Infinity, 0, (n + 1) * W);
  LBB.fill(-Infinity, 0, (n + 1) * W);
  LBF[idx(0, 0)] = 0;
  for (let pp = 0; pp < n; pp++) {
    for (let j = 0; j <= k; j++) {
      const f = LBF[idx(pp, j)];
      if (f === -Infinity) continue;
      if (s[pp] !== 1) LBF[idx(pp + 1, j)] = lad(LBF[idx(pp + 1, j)], f);
      if (j < k) {
        const fitsJ = j < 32 ? (FIT_LO[pp] >> j) & 1 : (FIT_HI[pp] >> (j - 32)) & 1;
        if (fitsJ) {
          const e = pp + clues[j];
          const nx = e === n ? e : e + 1;
          LBF[idx(nx, j + 1)] = lad(LBF[idx(nx, j + 1)], f + (LBW[e] - LBW[pp]));
        }
      }
    }
  }
  if (LBF[idx(n, k)] === -Infinity) return false;
  LBB[idx(n, k)] = 0;
  for (let pp = n - 1; pp >= 0; pp--) {
    for (let j = k; j >= 0; j--) {
      let v = -Infinity;
      if (s[pp] !== 1) v = lad(v, LBB[idx(pp + 1, j)]);
      if (j < k) {
        const fitsJ = j < 32 ? (FIT_LO[pp] >> j) & 1 : (FIT_HI[pp] >> (j - 32)) & 1;
        if (fitsJ) {
          const e = pp + clues[j];
          const nx = e === n ? e : e + 1;
          v = lad(v, LBB[idx(nx, j + 1)] + (LBW[e] - LBW[pp]));
        }
      }
      LBB[idx(pp, j)] = v;
    }
  }
  const logFill = new Float64Array(n).fill(-Infinity);
  const logEmpty = new Float64Array(n).fill(-Infinity);
  for (let st = 0; st < n; st++) {
    for (let j = 0; j < k; j++) {
      const fj = j < 32 ? (FIT_LO[st] >> j) & 1 : (FIT_HI[st] >> (j - 32)) & 1;
      if (!fj) continue;
      const a = LBF[idx(st, j)];
      if (a === -Infinity) continue;
      const e = st + clues[j];
      const nx = e === n ? e : e + 1;
      const b = LBB[idx(nx, j + 1)];
      if (b === -Infinity) continue;
      const wt = a + (LBW[e] - LBW[st]) + b;
      for (let c = st; c < e; c++) logFill[c] = lad(logFill[c], wt);
    }
  }
  for (let c = 0; c < n; c++) {
    let le = -Infinity;
    for (let j = 0; j <= k; j++) {
      const a = LBF[idx(c, j)];
      if (a === -Infinity) continue;
      const b = LBB[idx(c + 1, j)];
      if (b === -Infinity) continue;
      le = lad(le, a + b);
    }
    for (let j = 1; j <= k; j++) {
      const L = clues[j - 1];
      const st = c - L;
      if (st < 0) continue;
      const a = LBF[idx(st, j - 1)];
      if (a === -Infinity) continue;
      const fj = j - 1 < 32 ? (FIT_LO[st] >> (j - 1)) & 1 : (FIT_HI[st] >> (j - 1 - 32)) & 1;
      if (!fj) continue;
      const b = LBB[idx(c + 1, j)];
      if (b === -Infinity) continue;
      le = lad(le, a + (LBW[c] - LBW[st]) + b);
    }
    logEmpty[c] = le;
  }
  for (let c = 0; c < n; c++) {
    const lf = logFill[c];
    const le = logEmpty[c];
    let lo;
    if (lf === -Infinity && le === -Infinity) lo = 0;
    else if (lf === -Infinity) lo = -30;
    else if (le === -Infinity) lo = 30;
    else lo = lf - le;
    if (lo > 30) lo = 30;
    if (lo < -30) lo = -30;
    out[c] = lo;
  }
  return true;
}
function lbpSweep(grid, p, damp) {
  const { W, H } = p;
  const w = new Float64Array(Math.max(W, H));
  const out = new Float64Array(Math.max(W, H));
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) { lineBuf[c] = grid[r * W + c]; w[c] = msgC[r * W + c]; }
    if (!lineLogOdds(lineBuf, W, p.rows[r], w, out)) return -1;
    for (let c = 0; c < W; c++) {
      const nm = out[c] - w[c];
      msgR[r * W + c] = damp * msgR[r * W + c] + (1 - damp) * nm;
    }
  }
  for (let c = 0; c < W; c++) {
    for (let r = 0; r < H; r++) { lineBuf[r] = grid[r * W + c]; w[r] = msgR[r * W + c]; }
    if (!lineLogOdds(lineBuf, H, p.cols[c], w, out)) return -1;
    for (let r = 0; r < H; r++) {
      const nm = out[r] - w[r];
      msgC[r * W + c] = damp * msgC[r * W + c] + (1 - damp) * nm;
    }
  }
  return 0;
}
function runLBP(grid, p, iters) {
  for (let it = 0; it < iters; it++) {
    if (lbpSweep(grid, p, 0.5) < 0) return false;
  }
  return true;
}
let lbpFirst = true;
function pickBranchCell(grid) {
  let best = -1;
  let bestAbs = -1;
  let bestVal = 1;
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] !== -1) continue;
    const bel = msgR[i] + msgC[i];
    const a = Math.abs(bel);
    if (a > bestAbs) { bestAbs = a; best = i; bestVal = bel > 0 ? 1 : 0; }
  }
  return [best, bestVal];
}
function workBudgetFor(p) {
  const area = p.W * p.H;
  if (area <= 600) return 30000;
  if (area <= 1200) return 100000;
  if (area <= 2500) return 500000;
  return 500000;
}
function solvePuzzle(p) {
  curGrid = new Int8Array(p.W * p.H).fill(-1);
  chgLen = 0;
  workUsed = 0;
  workBudget = workBudgetFor(p);
  const grid = curGrid;
  const st0 = propagate(grid, p);
  let solved = false;
  if (st0 === 'solved') solved = true;
  else if (st0 === 'stuck') {
    workLimit = (workBudget * 1) / 4;
    const ps = probeCells(grid, p, unknownCells(grid));
    workLimit = Infinity;
    if (ps === 'solved') solved = true;
    else if (ps === 'stuck') {
      hybLineNodes = 0;
      hybLbpRuns = 0;
      lbpFirst = true;
      msgR.fill(0);
      msgC.fill(0);
      solved = hybridSearch(grid, p, 0);
    }
  }
  if (solved && verifyGrid(grid, p)) {
    return { grid, solved: true, work: workUsed, budget: workBudget };
  }
  curGrid = new Int8Array(p.W * p.H).fill(-1);
  chgLen = 0;
  workUsed = 0;
  workBudget = Infinity;
  const partial = curGrid;
  propagate(partial, p);
  const out = new Int8Array(p.W * p.H);
  for (let i = 0; i < out.length; i++) out[i] = partial[i] === 1 ? 1 : 0;
  if (verifyGrid(out, p)) return { grid: out, solved: true, work: workUsed, budget: workBudgetFor(p) };
  return { grid: out, solved: false, work: workUsed, budget: workBudgetFor(p) };
}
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
const jobs = ids.map((id) => {
  const p = parsePuzzle(readFileSync(join(I, id, 'puzzle.txt'), 'utf8'));
  return { id, p };
});
jobs.sort((a, b) => (a.p.W * a.p.H - b.p.W * b.p.H) || (a.id < b.id ? -1 : 1));
for (const { id, p } of jobs) {
  const { grid, solved, work } = solvePuzzle(p);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), gridText(grid, p));
}
