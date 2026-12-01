// main.ts — Entry point for the make.fun "rubiks-cube-solver-01" bounty.
//
// Contract (from the kit's RULES.txt / starter):
//   * Read every instance under $MAKEFUN_INPUT_DIR (default /input):
//     <id>/cube.txt holds a 54-letter facelet string (Kociemba order).
//   * Write $MAKEFUN_OUTPUT_DIR (default /output)/<id>/solution.txt with a
//     space-separated move string (half-turn metric), creating directories.
//   * One run handles the whole set of 10 instances within a single 60 s
//     wall budget (1 CPU, 512 MB).
//   * DETERMINISM: the entry is executed twice and the outputs must match
//     byte for byte, so the search below is budgeted in visited nodes —
//     never by the wall clock — and reads no clock, no environment and no
//     file outside /input as a source of variation.
//
// Solver: Kociemba two-phase with min2phase-style length search over 6
// views of the cube (direct / inverse / two axis rotations, each also
// inverted). See solver.ts for details.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { initTables, solveFacelets } from "./solver.ts";

// Fixed per-instance node budget. Sized from local measurements so the
// whole set (10 instances) finishes in roughly 10-15 s on one core
// including table generation (~1 s), leaving a wide margin under the
// 60 s wall even on a slower sandbox CPU. Because the budget is in
// nodes, the output is identical on any machine.
const NODE_BUDGET_PER_INSTANCE = 4_000_000;

const I = process.env.MAKEFUN_INPUT_DIR ?? "/input";
const O = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

initTables();
for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, "cube.txt"), "utf8").trim();
  const solution = solveFacelets(facelets, NODE_BUDGET_PER_INSTANCE);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, "solution.txt"), solution + "\n");
}
