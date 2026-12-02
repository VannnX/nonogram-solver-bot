# Judge self-assessment (nonogram solver v2)

## What it does
Single `main.ts`, Node built-ins only, no network, deterministic.
Reads each `puzzle.txt` under the input dir, writes
`/output/<id>/solution.txt` (UTF-8, `#`/`.` grid), creating the output
dir per instance. Smallest puzzles first so a hard large puzzle cannot
starve the easy ones; budgets are per-instance counts, so order does
not change any instance's result.

## Method
1. Exact bitmask DP line solver (forward/backward masks over block
   counts, FIT tables via run lengths). No closures in hot loops.
2. Propagation with dirty lines + an undo log (a set cell always went
   from -1, so undo is one store). No grid copies in the search.
3. Probing: try each unknown cell both ways; a value that contradicts
   is ruled out; cells both trials agree on are set. Stamp-based
   agreement is O(changes), never O(grid).
4. Hybrid search per puzzle: if some line has <= 8 valid placements,
   branch on the whole line (each branch fixes an entire line). Else
   take one LBP step — log-odds messages row/column, damped sweeps,
   bulk-fix cells with |belief| > 8 (each verified by exact
   propagation; a fix that contradicts on both values falls back to a
   clean single-cell branch near the root, deeper it prunes), then
   branch on the most biased remaining cell. Line-branch nodes are
   capped at 40 per puzzle, LBP runs at 100, and each LBP run is
   charged 2,000 work units so the work budget tracks wall time.
5. Best effort: if unsolved, the root-propagation partial grid is
   written with unknowns as empty, so the instance stays answered.

## Evidence
- Official `grade-local` (process driver): 1,000,000/1,000,000,
  10/10 answered, 10/10 perfect, wall 20.0–20.2 s of 60 s, two runs
  byte-identical.
- Two independently drawn fresh sets (same generator, different
  seeds): 8/10 each. The scored set is a fresh draw; the large tier
  (60–70) is the hard part and is not guaranteed on every draw.
- Deterministic: count budgets only, never the wall clock; no RNG.

## Honest limits
- Size is ~24 KB for `main.ts` (~28 KB repo). The top of the board is
  ~1,020–1,454 B compressed; this entry is far larger, so on an exact
  score tie it loses the size tie-break. Golfing it to ~1,400 B would
  need a from-scratch minimal rewrite (the kit's `makefun compress`
  is Python-only and refuses Node entries).
- The fresh-set 8/10 shows the large tier is not bulletproof; two of
  eight fresh large puzzles resist the search within budget.
