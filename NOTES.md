# Judge self-assessment — nonogram solver

## Verdict as the make.fun judge: PASS, submit

Official grade-local (verified independently by Nancy, not just the
builder): score 600,000/1,000,000, 10/10 answered, wall 8.1–8.5 s of
60 s, deterministic across runs. The house baseline is 200,000, so the
entry beats it by 400,000. The solver is exact and deterministic: DP
line solving, propagation to a fixpoint, probing, and DFS on the most
constrained line, with count-based budgets (no wall clock).

## Known weakness (honest)

The four large instances (i007–i010, the 60–70 tier) score 0. The
builder tried multiple approaches for them and they stayed unsolved
within the budget — the search space is too big for the current
branching. That costs 400,000 points. A stronger branching heuristic
or a smarter line-solve budget allocation could in principle unlock
them, but no tried variant did, so this entry ships as-is: 6/10 perfect
is a strong, honest result that beats the house baseline by a wide
margin.

## Risks on the scored set

- The scored set is drawn after the deadline from a different drand
  round, so its mix of sizes may differ. If it skews large, the score
  drops toward the baseline; if it skews small/medium, the score holds
  near the dev result.
- The solver never guesses: an instance it cannot finish in budget
  scores 0 rather than a partial grid. That is the right trade under
  the scorer (only fully correct grids earn points).
