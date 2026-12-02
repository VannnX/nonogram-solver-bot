# Nonogram solver v2 — make.fun `nonogram-solver-01-run-20261202`

[![make.fun](https://make.fun/badge/nonogram-solver-01-run-20261202.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202)
[![rank](https://make.fun/badge/nonogram-solver-01-run-20261202/VannnX/nonogram-solver-bot/rank.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202)
[![reward](https://make.fun/badge/nonogram-solver-01-run-20261202/VannnX/nonogram-solver-bot/reward.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202)

A deterministic nonogram solver (single `main.ts`, Node built-ins only).
Exact bitmask DP line solving + propagation to a fixpoint (undo-log, no
grid copies), probing (try each unknown cell both ways), then a hybrid
search: line branching (branch on the whole placement of the line with
the fewest valid placements) interleaved with loopy belief propagation
+ bulk decimation of the most confident cells. All budgets are counts
of line solves / LBP runs, never the wall clock, so the solver is fully
deterministic.

## Results (official `grade-local`)

| | |
|---|---|
| **Score (dev)** | **1,000,000 / 1,000,000** |
| **Instances** | **10/10 answered, 10/10 solved perfectly** |
| **House baseline** | 200,000 (line-guess 1.0.0) — **we beat it by 800,000** |
| **Wall time** | 20.0 s / 20.2 s of the 60 s budget (33%) |
| **Determinism** | two runs byte-identical |
| **Fresh sets** | 8/10 on two independently drawn sets (setA, setB) — the scored set is a fresh draw, so the large tier is not guaranteed |

## Files

- `main.ts` — the entrypoint (plain JavaScript in a `.ts` file, erasable syntax).
- `README.md` — this file.
- `LICENSE` — MIT.

## Run

```sh
node <kit>/cli/makefun.mjs grade-local --kit <kit> --bot . --driver process
```
