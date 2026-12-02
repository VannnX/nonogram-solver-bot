# Nonogram solver — make.fun `nonogram-solver-01-run-20261202`

[![make.fun](https://make.fun/badge/nonogram-solver-01-run-20261202.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202)
[![rank](https://make.fun/badge/nonogram-solver-01-run-20261202/VannnX/nonogram-solver-bot/rank.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202)
[![reward](https://make.fun/badge/nonogram-solver-01-run-20261202/VannnX/nonogram-solver-bot/reward.svg)](https://make.fun/bounty/nonogram-solver-01-run-20261202)

A deterministic nonogram solver (single `main.ts`, Node built-ins only).
Exact DP line solving + propagation to a fixpoint, probing (try each
unknown cell both ways; a value that contradicts is ruled out), and
depth-first search branching on the first unknown cell of the most
constrained line. All budgets are counts of line solves, never the wall
clock, so the solver is fully deterministic.

## Results (official `grade-local`)

| | |
|---|---|
| **Score (dev)** | **600,000 / 1,000,000** |
| **Instances** | **10/10 answered** — i001–i006 solved perfectly (1,000,000 each), i007–i010 unsolved (0) |
| **House baseline** | 200,000 (line-guess 1.0.0) — **we beat it by 400,000** |
| **Wall time** | 8.1 s / 8.5 s of the 60 s budget (14%) |
| **Determinism** | two runs byte-identical |

## Files

- `main.ts` — the entrypoint (plain JavaScript in a `.ts` file, erasable syntax).
- `README.md` — this file.
- `LICENSE` — MIT.

## Run

```sh
node <kit>/cli/makefun.mjs grade-local --kit <kit> --bot . --driver process
```
