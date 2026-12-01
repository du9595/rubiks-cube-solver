// solver.ts — Kociemba two-phase solver, min2phase-style length search.
//
// Phase 1: IDA* on (twist, flip, slice) coordinates -> reach the subgroup
//          G1 = <U, D, R2, F2, L2, B2>. Heuristic = max of two BFS pruning
//          tables (twist x slice, flip x slice).
// Phase 2: IDA* on (cornerPerm, edgePerm, slicePerm) using only G1 moves.
//          Heuristic = max of two BFS pruning tables.
//
// Length strategy (this is what separates it from a plain two-phase):
// the same cube is attacked from 6 views — direct, inverse, and the state
// conjugated by 90-degree rotations about the x and z axes (which retarget
// phase 1 at a different slice axis), each also inverted. First a quick
// two-phase solution per view, then a target-descending loop: for
// T = best-1, best-2, ... every view tries to find a phase1+phase2
// decomposition of total length <= T. All views share the same optimal
// length, so every view is a fresh chance at the same target.
//
// DETERMINISM (competition rule): the search is budgeted purely in visited
// nodes, never by the wall clock, so two runs produce identical output.

import type { CubieCube } from "./cube.ts";
import {
  MOVE_CUBES,
  N_TWIST,
  N_FLIP,
  N_SLICE,
  N_PERM8,
  N_SLICE_PERM,
  ROT_X,
  ROT_Z,
  applyMoveTo,
  axisOf,
  cloneCube,
  conjugateMoveMap,
  conjugateState,
  coordToFlip,
  coordToSliceEp,
  coordToSlicePermEp,
  coordToTwist,
  cornerPermCoord,
  cubeFromMoves,
  edgePermCoord,
  faceOf,
  flipCoord,
  formatMoves,
  fromFacelets,
  inverseCube,
  invertSequence,
  isSolved,
  parseScramble,
  rankToPerm,
  simplifyMoves,
  sliceCoord,
  slicePermCoord,
  solvedCube,
  twistCoord,
} from "./cube.ts";

// Phase-2 legal moves (indices into the 18-move table):
// U U2 U' D D2 D' R2 F2 L2 B2
const P2_MOVES = [0, 1, 2, 9, 10, 11, 4, 7, 13, 16];
const MAX_PHASE1 = 12; // any cube reaches G1 within 12 moves (HTM)

// ---- tables (built lazily by initTables) ----
let twistMove: Uint16Array;
let flipMove: Uint16Array;
let sliceMove: Uint16Array;
let cornerPermMove: Uint16Array;
let edgePermMove: Uint16Array;
let slicePermMove: Uint8Array;
let pruneTwistSlice: Int8Array;
let pruneFlipSlice: Int8Array;
let pruneCornerSlice: Int8Array;
let pruneEdgeSlice: Int8Array;
let initialized = false;
export let tableGenMs = 0;

function buildMoveTables(): void {
  const tmp = solvedCube();

  twistMove = new Uint16Array(N_TWIST * 18);
  for (let coord = 0; coord < N_TWIST; coord++) {
    const c = solvedCube();
    coordToTwist(coord, c.co);
    for (let m = 0; m < 18; m++) {
      applyMoveTo(c, MOVE_CUBES[m], tmp);
      twistMove[coord * 18 + m] = twistCoord(tmp.co);
    }
  }

  flipMove = new Uint16Array(N_FLIP * 18);
  for (let coord = 0; coord < N_FLIP; coord++) {
    const c = solvedCube();
    coordToFlip(coord, c.eo);
    for (let m = 0; m < 18; m++) {
      applyMoveTo(c, MOVE_CUBES[m], tmp);
      flipMove[coord * 18 + m] = flipCoord(tmp.eo);
    }
  }

  sliceMove = new Uint16Array(N_SLICE * 18);
  for (let coord = 0; coord < N_SLICE; coord++) {
    const c = solvedCube();
    coordToSliceEp(coord, c.ep);
    for (let m = 0; m < 18; m++) {
      applyMoveTo(c, MOVE_CUBES[m], tmp);
      sliceMove[coord * 18 + m] = sliceCoord(tmp.ep);
    }
  }

  cornerPermMove = new Uint16Array(N_PERM8 * 18);
  const perm = new Uint8Array(8);
  for (let coord = 0; coord < N_PERM8; coord++) {
    const c = solvedCube();
    rankToPerm(coord, 8, perm);
    c.cp.set(perm);
    for (let m = 0; m < 18; m++) {
      applyMoveTo(c, MOVE_CUBES[m], tmp);
      cornerPermMove[coord * 18 + m] = cornerPermCoord(tmp.cp);
    }
  }

  edgePermMove = new Uint16Array(N_PERM8 * 18);
  for (let coord = 0; coord < N_PERM8; coord++) {
    const c = solvedCube();
    rankToPerm(coord, 8, perm);
    for (let i = 0; i < 8; i++) c.ep[i] = perm[i];
    for (let m = 0; m < 18; m++) {
      applyMoveTo(c, MOVE_CUBES[m], tmp);
      edgePermMove[coord * 18 + m] = edgePermCoord(tmp.ep);
    }
  }

  slicePermMove = new Uint8Array(N_SLICE_PERM * 18);
  for (let coord = 0; coord < N_SLICE_PERM; coord++) {
    const c = solvedCube();
    coordToSlicePermEp(coord, c.ep);
    for (let m = 0; m < 18; m++) {
      applyMoveTo(c, MOVE_CUBES[m], tmp);
      let v = 0;
      let ok = true;
      for (let j = 8; j < 12; j++) if (tmp.ep[j] < 8) ok = false;
      if (ok) v = slicePermCoord(tmp.ep);
      slicePermMove[coord * 18 + m] = v;
    }
  }
}

/** BFS pruning table over (coordA x slice-like coord). */
function buildPrune(
  nA: number,
  moveA: Uint16Array,
  nS: number,
  moveS: Uint16Array | Uint8Array,
  moves: number[],
): Int8Array {
  const size = nA * nS;
  const dist = new Int8Array(size).fill(-1);
  const queue = new Int32Array(size);
  let head = 0;
  let tail = 0;
  dist[0] = 0;
  queue[tail++] = 0;
  while (head < tail) {
    const idx = queue[head++];
    const d = dist[idx] + 1;
    const a = (idx / nS) | 0;
    const s = idx - a * nS;
    const aBase = a * 18;
    const sBase = s * 18;
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      const nIdx = moveA[aBase + m] * nS + moveS[sBase + m];
      if (dist[nIdx] < 0) {
        dist[nIdx] = d;
        queue[tail++] = nIdx;
      }
    }
  }
  return dist;
}

const ALL_MOVES = Array.from({ length: 18 }, (_, i) => i);

export function initTables(): void {
  if (initialized) return;
  const t0 = performance.now();
  buildMoveTables();
  pruneTwistSlice = buildPrune(N_TWIST, twistMove, N_SLICE, sliceMove, ALL_MOVES);
  pruneFlipSlice = buildPrune(N_FLIP, flipMove, N_SLICE, sliceMove, ALL_MOVES);
  pruneCornerSlice = buildPrune(N_PERM8, cornerPermMove, N_SLICE_PERM, slicePermMove, P2_MOVES);
  pruneEdgeSlice = buildPrune(N_PERM8, edgePermMove, N_SLICE_PERM, slicePermMove, P2_MOVES);
  tableGenMs = performance.now() - t0;
  initialized = true;
}

// ---------------- search (node-budgeted, deterministic) ----------------

export interface SearchCtx {
  nodes: number;
  budget: number;
  abort: boolean;
}

export function newCtx(budget: number): SearchCtx {
  return { nodes: 0, budget, abort: false };
}

function bump(ctx: SearchCtx): boolean {
  if (++ctx.nodes > ctx.budget) ctx.abort = true;
  return ctx.abort;
}

function phase1Heuristic(twist: number, flip: number, slice: number): number {
  const a = pruneTwistSlice[twist * N_SLICE + slice];
  const b = pruneFlipSlice[flip * N_SLICE + slice];
  return a > b ? a : b;
}

interface EnumEnv {
  delivered: number;
  solCap: number;
  cb: (seq: number[]) => boolean;
  stop: boolean;
}

function enumPhase1Rec(
  twist: number,
  flip: number,
  slice: number,
  depth: number,
  prevFace: number,
  seq: number[],
  ctx: SearchCtx,
  env: EnumEnv,
): void {
  if (ctx.abort || env.stop) return;
  if (phase1Heuristic(twist, flip, slice) > depth) return;
  if (depth === 0) {
    env.delivered++;
    if (env.cb(seq) || env.delivered >= env.solCap) env.stop = true;
    return;
  }
  if (bump(ctx)) return;
  const prevAxis = prevFace < 0 ? -1 : axisOf(prevFace);
  for (let m = 0; m < 18; m++) {
    const f = faceOf(m);
    if (prevFace >= 0 && axisOf(f) === prevAxis && f <= prevFace) continue;
    seq.push(m);
    enumPhase1Rec(
      twistMove[twist * 18 + m],
      flipMove[flip * 18 + m],
      sliceMove[slice * 18 + m],
      depth - 1,
      f,
      seq,
      ctx,
      env,
    );
    seq.pop();
    if (ctx.abort || env.stop) return;
  }
}

/**
 * Enumerate phase-1 solutions of exactly `depth` moves for the given
 * coordinates. cb(seq) returns true to stop early. At most solCap solutions
 * are delivered. Ends on completion or when the node budget aborts.
 */
function enumPhase1(
  twist: number,
  flip: number,
  slice: number,
  depth: number,
  seq: number[],
  ctx: SearchCtx,
  solCap: number,
  cb: (seq: number[]) => boolean,
): void {
  const env: EnumEnv = { delivered: 0, solCap, cb, stop: false };
  enumPhase1Rec(twist, flip, slice, depth, -1, seq, ctx, env);
}

const seq2: number[] = [];

/** IDA* phase 2 at exactly `depth` moves; on success seq2 holds the moves. */
function dfsPhase2(
  cp: number,
  ep: number,
  sp: number,
  depth: number,
  prevFace: number,
  ctx: SearchCtx,
): boolean {
  const a = pruneCornerSlice[cp * N_SLICE_PERM + sp];
  const b = pruneEdgeSlice[ep * N_SLICE_PERM + sp];
  if ((a > b ? a : b) > depth) return false;
  if (depth === 0) return true;
  if (bump(ctx)) return false;
  const prevAxis = prevFace < 0 ? -1 : axisOf(prevFace);
  for (const m of P2_MOVES) {
    const f = faceOf(m);
    if (prevFace >= 0 && axisOf(f) === prevAxis && f <= prevFace) continue;
    seq2.push(m);
    if (
      dfsPhase2(
        cornerPermMove[cp * 18 + m],
        edgePermMove[ep * 18 + m],
        slicePermMove[sp * 18 + m],
        depth - 1,
        f,
        ctx,
      )
    )
      return true;
    seq2.pop();
    if (ctx.abort) return false;
  }
  return false;
}

/** Shortest phase-2 completion of a G1 state, up to maxDepth moves. */
function solvePhase2Capped(state: CubieCube, maxDepth: number, ctx: SearchCtx): number[] | null {
  const cp = cornerPermCoord(state.cp);
  const ep = edgePermCoord(state.ep);
  const sp = slicePermCoord(state.ep);
  const a = pruneCornerSlice[cp * N_SLICE_PERM + sp];
  const b = pruneEdgeSlice[ep * N_SLICE_PERM + sp];
  const h = a > b ? a : b;
  for (let d = h; d <= maxDepth; d++) {
    seq2.length = 0;
    if (dfsPhase2(cp, ep, sp, d, -1, ctx)) return seq2.slice();
    if (ctx.abort) return null;
  }
  return null;
}

/** Apply a move sequence to a state, returning a fresh cube.
 *  Ping-pongs between two buffers so each call allocates only 2 cubes
 *  regardless of sequence length (this runs once per phase-1 leaf). */
function applySeq(state: CubieCube, seq: number[]): CubieCube {
  let cur = cloneCube(state);
  let nxt = solvedCube();
  for (const m of seq) {
    applyMoveTo(cur, MOVE_CUBES[m], nxt);
    const t = cur;
    cur = nxt;
    nxt = t;
  }
  return cur;
}

interface Coords {
  twist: number;
  flip: number;
  slice: number;
  h1: number;
}

function coordsOf(state: CubieCube): Coords {
  const twist = twistCoord(state.co);
  const flip = flipCoord(state.eo);
  const slice = sliceCoord(state.ep);
  return { twist, flip, slice, h1: phase1Heuristic(twist, flip, slice) };
}

/** First two-phase solution found for a state (phase-1 depth ascending,
 *  optimal phase 2 for the first phase-1 hit). */
function quickSolve(state: CubieCube, co: Coords, ctx: SearchCtx): number[] | null {
  const seq: number[] = [];
  for (let d1 = co.h1; d1 <= MAX_PHASE1; d1++) {
    let found: number[] | null = null;
    enumPhase1(co.twist, co.flip, co.slice, d1, seq, ctx, 1, (sol1) => {
      const g1 = applySeq(state, sol1);
      const sol2 = solvePhase2Capped(g1, 18, ctx);
      if (sol2 !== null) {
        found = simplifyMoves(sol1.concat(sol2));
        return true;
      }
      return false;
    });
    if (found !== null) return found;
    if (ctx.abort) return null;
  }
  return null;
}

/** Find any two-phase decomposition of total length <= target, or null. */
function searchTarget(state: CubieCube, co: Coords, target: number, ctx: SearchCtx): number[] | null {
  const seq: number[] = [];
  const maxD1 = Math.min(MAX_PHASE1, target);
  for (let d1 = co.h1; d1 <= maxD1; d1++) {
    let found: number[] | null = null;
    enumPhase1(co.twist, co.flip, co.slice, d1, seq, ctx, 500, (sol1) => {
      const g1 = applySeq(state, sol1);
      const sol2 = solvePhase2Capped(g1, target - d1, ctx);
      if (sol2 !== null) {
        // Boundary moves between the phases can merge or cancel, so the
        // simplified length is what counts against the target.
        const total = simplifyMoves(sol1.concat(sol2));
        if (total.length <= target) {
          found = total;
          return true;
        }
      }
      return false;
    });
    if (found !== null) return found;
    if (ctx.abort) return null;
  }
  return null;
}

// ---------------- views ----------------

interface View {
  state: CubieCube;
  co: Coords;
  back: (moves: number[]) => number[];
}

let conjMapX: number[] | null = null;
let conjMapZ: number[] | null = null;

function buildViews(state: CubieCube): View[] {
  if (conjMapX === null) conjMapX = conjugateMoveMap(ROT_X);
  if (conjMapZ === null) conjMapZ = conjugateMoveMap(ROT_Z);
  const mapX = conjMapX;
  const mapZ = conjMapZ;
  const inv = inverseCube(state);
  const rotX = conjugateState(ROT_X, state);
  const rotXInv = inverseCube(rotX);
  const rotZ = conjugateState(ROT_Z, state);
  const rotZInv = inverseCube(rotZ);
  const id = (ms: number[]) => ms;
  const invBack = (ms: number[]) => invertSequence(ms);
  const views: View[] = [
    { state, co: coordsOf(state), back: id },
    { state: inv, co: coordsOf(inv), back: invBack },
    { state: rotX, co: coordsOf(rotX), back: (ms) => ms.map((m) => mapX[m]) },
    { state: rotXInv, co: coordsOf(rotXInv), back: (ms) => invertSequence(ms).map((m) => mapX[m]) },
    { state: rotZ, co: coordsOf(rotZ), back: (ms) => ms.map((m) => mapZ[m]) },
    { state: rotZInv, co: coordsOf(rotZInv), back: (ms) => invertSequence(ms).map((m) => mapZ[m]) },
  ];
  return views;
}

/** Optional dev instrumentation (no-op unless a tool sets it). */
export const debug: { onEvent?: (e: string) => void } = {};
function dbg(e: string): void {
  if (debug.onEvent) debug.onEvent(e);
}

/**
 * Solve a cubie state with a deterministic node budget shared across all
 * views. Always returns a valid solution for a valid cube (the quick phase
 * runs first and is cheap); extra budget only shortens it.
 */
export function solveState(state: CubieCube, nodeBudget: number): number[] {
  initTables();
  if (isSolved(state)) return [];
  const views = buildViews(state);
  let lowerBound = 0;
  for (const v of views) lowerBound = Math.max(lowerBound, v.co.h1);

  const ctx = newCtx(nodeBudget);
  let best: number[] | null = null;

  // Quick pass: one two-phase solution per view, keep the shortest.
  for (let vi = 0; vi < views.length; vi++) {
    const v = views[vi];
    const sol = quickSolve(v.state, v.co, ctx);
    dbg(`quick view${vi} h1=${v.co.h1} -> ${sol === null ? "null" : sol.length} (nodes ${ctx.nodes})`);
    if (sol !== null) {
      const cand = v.back(sol);
      if (best === null || cand.length < best.length) best = cand.slice();
      if (best.length <= lowerBound) return best;
    }
    if (ctx.abort) break;
  }
  if (best === null) {
    // Budget died during the quick pass (should not happen with sane
    // budgets): retry the direct view with a fresh, larger allowance.
    const ctx2 = newCtx(Math.max(nodeBudget, 50_000_000));
    const sol = quickSolve(views[0].state, views[0].co, ctx2);
    if (sol === null) throw new Error("solver failed to find any solution");
    return sol;
  }

  // Target-descending improvement across all views. The final target that
  // no view can reach would otherwise burn the whole budget "proving"
  // itself impossible, which scores nothing — so stop after a fixed
  // node allowance without improvement.
  const NO_IMPROVE_NODE_LIMIT = 1_500_000;
  let nodesAtBest = ctx.nodes;
  while (!ctx.abort && best.length > lowerBound) {
    if (ctx.nodes - nodesAtBest > NO_IMPROVE_NODE_LIMIT) break;
    const target = best.length - 1;
    let improved = false;
    for (let vi = 0; vi < views.length; vi++) {
      const v = views[vi];
      if (v.co.h1 > target) continue;
      const sol = searchTarget(v.state, v.co, target, ctx);
      dbg(`target ${target} view${vi} -> ${sol === null ? "null" : sol.length} (nodes ${ctx.nodes}, abort=${ctx.abort})`);
      if (sol !== null) {
        best = v.back(sol).slice();
        improved = true;
        nodesAtBest = ctx.nodes;
        break;
      }
      if (ctx.abort) break;
      if (ctx.nodes - nodesAtBest > NO_IMPROVE_NODE_LIMIT) break;
    }
    if (!improved && !ctx.abort) {
      // No view found a decomposition at this target; for this
      // decomposition family lower targets are strictly harder, so stop.
      break;
    }
  }
  return best;
}

/** Solve a 54-letter facelet string. Returns the solution move string. */
export function solveFacelets(facelets: string, nodeBudget: number): string {
  const state = fromFacelets(facelets.trim());
  if (state === null) throw new Error("invalid facelet string");
  return formatMoves(solveState(state, nodeBudget));
}

/** Solve a scramble string like "R U R' U'" (kept for tests/tools). */
export function solve(scramble: string, nodeBudget = 20_000_000): string {
  const state = cubeFromMoves(parseScramble(scramble));
  return formatMoves(solveState(state, nodeBudget));
}
