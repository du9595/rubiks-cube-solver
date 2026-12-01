# Rubik's Cube Solver — make.fun rubiks-cube-solver-01

A Kociemba two-phase solver in pure TypeScript (Node 22, no dependencies),
tuned for this competition's shallow scrambles (16-18 moves, par 14-16).

## How it runs

`node main.ts` reads every instance under `$MAKEFUN_INPUT_DIR` (default
`/input`): `<id>/cube.txt` is a 54-letter facelet string (Kociemba order).
It writes `$MAKEFUN_OUTPUT_DIR` (default `/output`)/`<id>/solution.txt`
with a space-separated move string in the half-turn metric, creating the
directories. All tables are generated in memory at startup (~1 s); no
data files, no network, nothing read outside the input directory.

## Algorithm

- **Cubie model + coordinates** (`cube.ts`): corner/edge permutation and
  orientation, twist/flip/slice coordinates, facelet-string parsing,
  whole-cube rotations, move-sequence simplification (merging same-face
  moves across commuting opposite faces).
- **Two-phase search** (`solver.ts`): phase 1 IDA* on (twist, flip,
  slice) into the subgroup G1 = <U, D, R2, F2, L2, B2>; phase 2 IDA* on
  (cornerPerm, edgePerm, slicePerm) inside G1. Move tables and BFS
  pruning tables are built at runtime.
- **Length search (min2phase-style)**: the cube is attacked from 6 views —
  direct, inverse, and the state conjugated by 90° rotations about the x
  and z axes (retargeting phase 1 at a different slice axis), each also
  inverted. After a quick solution per view, a target-descending loop
  (T = best-1, best-2, ...) asks every view for a phase1+phase2
  decomposition of total length <= T, with boundary moves between the
  phases merged before counting.

## Determinism

The grader runs the entry twice and requires byte-identical output, so
the search is budgeted purely in **visited nodes** (4,000,000 per
instance, plus a no-improvement allowance) — never by the wall clock.
No randomness, no clock reads, no environment-dependent behaviour in the
search. On the practice set one full run takes ~12 s locally (limit:
60 s), with all solutions at 16-20 moves.

## Local grading (practice set)

```
MAKEFUN_INPUT_DIR=<kit>/practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
MAKEFUN_OUTPUT_DIR=out MAKEFUN_REFERENCE_DIR=<kit>/practice/reference \
  MAKEFUN_SCORES_DIR=scores node <kit>/program/scorer/score.ts
```

Practice-set result with the official scorer: **703,035** (passed 1,
10/10 answered), against the house two-phase 1.0.0 baseline's 564,967
on the same set.
