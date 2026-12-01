// cube.ts — Cubie-level cube representation + coordinates for Kociemba two-phase.
//
// Representation convention (same as Kociemba's classic CubieCube):
//   cp[i] = corner cubie occupying corner position i
//   co[i] = orientation of that cubie (0..2)
//   ep[i] = edge cubie occupying edge position i
//   eo[i] = orientation of that cubie (0..1)
// Applying move M to state S:  new.cp[i] = S.cp[M.cp[i]],
//   new.co[i] = (S.co[M.cp[i]] + M.co[i]) % 3   (edges analogous mod 2).
//
// Corner order: URF UFL ULB UBR DFR DLF DBL DRB  (0..7)
// Edge order:   UR UF UL UB DR DF DL DB FR FL BL BR (0..11)
// Slice edges (the UD-slice / middle-layer edges) are FR FL BL BR = cubies 8..11.

export const FACES = ["U", "R", "F", "D", "L", "B"] as const;
// move index m = face * 3 + power, power: 0 = clockwise, 1 = half turn, 2 = counter-clockwise
export const MOVE_SUFFIX = ["", "2", "'"] as const;
export const N_MOVES = 18;

export function moveName(m: number): string {
  return FACES[(m / 3) | 0] + MOVE_SUFFIX[m % 3];
}
export function faceOf(m: number): number {
  return (m / 3) | 0;
}
/** Axis of a face: U/D=0, R/L=1, F/B=2 (opposite faces share an axis). */
export function axisOf(face: number): number {
  return face % 3;
}

// ---- basic clockwise quarter-turn move cubes (Kociemba's moveCube tables) ----
const CP_U = [3, 0, 1, 2, 4, 5, 6, 7];
const CP_R = [4, 1, 2, 0, 7, 5, 6, 3];
const CP_F = [1, 5, 2, 3, 0, 4, 6, 7];
const CP_D = [0, 1, 2, 3, 5, 6, 7, 4];
const CP_L = [0, 2, 6, 3, 4, 1, 5, 7];
const CP_B = [0, 1, 3, 7, 4, 5, 2, 6];

const CO_U = [0, 0, 0, 0, 0, 0, 0, 0];
const CO_R = [2, 0, 0, 1, 1, 0, 0, 2];
const CO_F = [1, 2, 0, 0, 2, 1, 0, 0];
const CO_D = [0, 0, 0, 0, 0, 0, 0, 0];
const CO_L = [0, 1, 2, 0, 0, 2, 1, 0];
const CO_B = [0, 0, 1, 2, 0, 0, 2, 1];

const EP_U = [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11];
const EP_R = [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0];
const EP_F = [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11];
const EP_D = [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11];
const EP_L = [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11];
const EP_B = [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7];

const EO_U = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const EO_R = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const EO_F = [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0];
const EO_D = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const EO_L = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const EO_B = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1];

export interface CubieCube {
  cp: Uint8Array; // 8
  co: Uint8Array; // 8
  ep: Uint8Array; // 12
  eo: Uint8Array; // 12
}

export function solvedCube(): CubieCube {
  const c: CubieCube = {
    cp: new Uint8Array(8),
    co: new Uint8Array(8),
    ep: new Uint8Array(12),
    eo: new Uint8Array(12),
  };
  for (let i = 0; i < 8; i++) c.cp[i] = i;
  for (let i = 0; i < 12; i++) c.ep[i] = i;
  return c;
}

export function cloneCube(c: CubieCube): CubieCube {
  return {
    cp: new Uint8Array(c.cp),
    co: new Uint8Array(c.co),
    ep: new Uint8Array(c.ep),
    eo: new Uint8Array(c.eo),
  };
}

const BASIC_CP = [CP_U, CP_R, CP_F, CP_D, CP_L, CP_B];
const BASIC_CO = [CO_U, CO_R, CO_F, CO_D, CO_L, CO_B];
const BASIC_EP = [EP_U, EP_R, EP_F, EP_D, EP_L, EP_B];
const BASIC_EO = [EO_U, EO_R, EO_F, EO_D, EO_L, EO_B];

function basicMoveCube(face: number): CubieCube {
  const c = solvedCube();
  c.cp.set(BASIC_CP[face]);
  c.co.set(BASIC_CO[face]);
  c.ep.set(BASIC_EP[face]);
  c.eo.set(BASIC_EO[face]);
  return c;
}

/** out = s ∘ m  (apply m to state s). out must not alias s. */
export function applyMoveTo(s: CubieCube, m: CubieCube, out: CubieCube): void {
  for (let i = 0; i < 8; i++) {
    const j = m.cp[i];
    out.cp[i] = s.cp[j];
    out.co[i] = (s.co[j] + m.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    const j = m.ep[i];
    out.ep[i] = s.ep[j];
    out.eo[i] = (s.eo[j] + m.eo[i]) & 1;
  }
}

/** All 18 move cubes, index = face*3 + power (0 cw, 1 half, 2 ccw). */
export const MOVE_CUBES: CubieCube[] = (() => {
  const moves: CubieCube[] = [];
  const tmp = solvedCube();
  for (let f = 0; f < 6; f++) {
    const cw = basicMoveCube(f);
    const half = solvedCube();
    applyMoveTo(cw, cw, half);
    const ccw = solvedCube();
    applyMoveTo(half, cw, ccw);
    moves.push(cw, half, ccw);
    void tmp;
  }
  return moves;
})();

export function applyMoveIndex(s: CubieCube, moveIdx: number, out: CubieCube): void {
  applyMoveTo(s, MOVE_CUBES[moveIdx], out);
}

// ---------------- coordinates ----------------

export const N_TWIST = 2187; // 3^7
export const N_FLIP = 2048; // 2^11
export const N_SLICE = 495; // C(12,4)
export const N_PERM8 = 40320; // 8!
export const N_SLICE_PERM = 24; // 4!

const BINOM: number[][] = (() => {
  const t: number[][] = [];
  for (let n = 0; n <= 12; n++) {
    t.push(new Array(13).fill(0));
    for (let k = 0; k <= n; k++) {
      t[n][k] = k === 0 || k === n ? 1 : t[n - 1][k - 1] + t[n - 1][k];
    }
  }
  return t;
})();
export function binom(n: number, k: number): number {
  if (k < 0 || k > n || n < 0) return 0;
  return BINOM[n][k];
}

/** Twist coordinate 0..2186 from corner orientations. */
export function twistCoord(co: Uint8Array): number {
  let a = 0;
  for (let i = 0; i < 7; i++) a = a * 3 + co[i];
  return a;
}
export function coordToTwist(coord: number, co: Uint8Array): void {
  let sum = 0;
  for (let i = 6; i >= 0; i--) {
    co[i] = coord % 3;
    sum += co[i];
    coord = (coord / 3) | 0;
  }
  co[7] = (3 - (sum % 3)) % 3;
}

/** Flip coordinate 0..2047 from edge orientations. */
export function flipCoord(eo: Uint8Array): number {
  let a = 0;
  for (let i = 0; i < 11; i++) a = a * 2 + eo[i];
  return a;
}
export function coordToFlip(coord: number, eo: Uint8Array): void {
  let sum = 0;
  for (let i = 10; i >= 0; i--) {
    eo[i] = coord & 1;
    sum += eo[i];
    coord >>= 1;
  }
  eo[11] = (2 - (sum & 1)) & 1;
}

function isSliceCubie(e: number): boolean {
  return e >= 8; // FR FL BL BR
}

/**
 * Slice coordinate 0..494: combinatorial rank of the set of positions that
 * hold slice edges. Solved cube -> 0. Depends only on WHICH positions hold
 * slice cubies, not their order.
 */
export function sliceCoord(ep: Uint8Array): number {
  // occupied positions p (ascending); map to t = 11 - p (descending p -> ascending t)
  const t: number[] = [];
  for (let p = 11; p >= 0; p--) {
    if (isSliceCubie(ep[p])) t.push(11 - p);
  }
  // t is ascending, t[0]<t[1]<t[2]<t[3]
  return binom(t[0], 1) + binom(t[1], 2) + binom(t[2], 3) + binom(t[3], 4);
}

/** Write a representative ep array for a slice coordinate (slice cubies in
 *  order 8,9,10,11 at the occupied positions, others filled in order). */
export function coordToSliceEp(coord: number, ep: Uint8Array): void {
  // decode combinadic: find t3>t2>t1>t0 ascending with coord = sum C(t_i, i+1)
  const t = [0, 0, 0, 0];
  let rem = coord;
  for (let i = 3; i >= 0; i--) {
    let v = i;
    while (binom(v + 1, i + 1) <= rem) v++;
    t[i] = v;
    rem -= binom(v, i + 1);
  }
  const occupied = new Set(t.map((x) => 11 - x));
  let sliceCubie = 8;
  let otherCubie = 0;
  for (let p = 0; p < 12; p++) {
    if (occupied.has(p)) ep[p] = sliceCubie++;
    else ep[p] = otherCubie++;
  }
}

/** Permutation rank (Lehmer code) of perm[0..n-1], a permutation of 0..n-1. */
export function permRank(perm: ArrayLike<number>, n: number): number {
  let rank = 0;
  for (let i = 0; i < n; i++) {
    let smaller = 0;
    for (let j = i + 1; j < n; j++) if (perm[j] < perm[i]) smaller++;
    rank = rank * (n - i) + smaller;
  }
  return rank;
}

/** Inverse of permRank: write permutation of 0..n-1 with given rank. */
export function rankToPerm(rank: number, n: number, out: Uint8Array): void {
  const lehmer = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    lehmer[i] = rank % (n - i);
    rank = ((rank / (n - i)) | 0);
  }
  const avail = Array.from({ length: n }, (_, i) => i);
  for (let i = 0; i < n; i++) {
    out[i] = avail.splice(lehmer[i], 1)[0];
  }
}

/** Corner permutation coordinate 0..40319. */
export function cornerPermCoord(cp: Uint8Array): number {
  return permRank(cp, 8);
}

/** UD-edge permutation coordinate (phase 2): rank of ep[0..7] (cubies 0..7). */
export function edgePermCoord(ep: Uint8Array): number {
  return permRank(ep.subarray(0, 8), 8);
}

/** Slice permutation coordinate (phase 2): rank of slice cubies in positions
 *  8..11, normalized by -8. Only meaningful when all slice cubies are in the
 *  slice (i.e. after phase 1). */
export function slicePermCoord(ep: Uint8Array): number {
  const p = [ep[8] - 8, ep[9] - 8, ep[10] - 8, ep[11] - 8];
  return permRank(p, 4);
}
export function coordToSlicePermEp(coord: number, ep: Uint8Array): void {
  const p = new Uint8Array(4);
  rankToPerm(coord, 4, p);
  for (let i = 0; i < 12; i++) ep[i] = i;
  for (let j = 0; j < 4; j++) ep[8 + j] = p[j] + 8;
}

// ---------------- scramble parsing / formatting ----------------

const FACE_INDEX: Record<string, number> = { U: 0, R: 1, F: 2, D: 3, L: 4, B: 5 };

/** Parse a scramble string like "R U R' U'" or "R2 U' F" into move indices. */
export function parseScramble(s: string): number[] {
  const tokens = s.trim().split(/\s+/).filter(Boolean);
  const moves: number[] = [];
  for (const tok of tokens) {
    const m = /^([URFDLBurfdlb])(2'?|'|2)?$/.exec(tok);
    if (!m) throw new Error(`Invalid move token: ${tok}`);
    const face = FACE_INDEX[m[1].toUpperCase()];
    const suf = m[2] ?? "";
    const power = suf === "" ? 0 : suf === "2" ? 1 : 2; // "'" or "2'" -> ccw
    moves.push(face * 3 + power);
  }
  return moves;
}

export function formatMoves(moves: number[]): string {
  return moves.map(moveName).join(" ");
}

/** Apply a move-index sequence to a solved cube, returning the scrambled state. */
export function cubeFromMoves(moves: number[]): CubieCube {
  let cur = solvedCube();
  let nxt = solvedCube();
  for (const m of moves) {
    applyMoveIndex(cur, m, nxt);
    const t = cur;
    cur = nxt;
    nxt = t;
  }
  return cur;
}

export function isSolved(c: CubieCube): boolean {
  for (let i = 0; i < 8; i++) if (c.cp[i] !== i || c.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (c.ep[i] !== i || c.eo[i] !== 0) return false;
  return true;
}

// ---------------- facelet string conversion (competition IO) ----------------
// Facelet order: U1..U9, R1..R9, F1..F9, D1..D9, L1..L9, B1..B9, each face
// read row by row as seen from outside (the checker's convention).

const CORNER_FACELET: number[][] = [
  [8, 9, 20], // URF: U9 R1 F3
  [6, 18, 38], // UFL: U7 F1 L3
  [0, 36, 47], // ULB: U1 L1 B3
  [2, 45, 11], // UBR: U3 B1 R3
  [29, 26, 15], // DFR: D3 F9 R7
  [27, 44, 24], // DLF: D1 L9 F7
  [33, 53, 42], // DBL: D7 B9 L7
  [35, 17, 51], // DRB: D9 R9 B7
];
const EDGE_FACELET: number[][] = [
  [5, 10], // UR: U6 R2
  [7, 19], // UF: U8 F2
  [3, 37], // UL: U4 L2
  [1, 46], // UB: U2 B2
  [32, 16], // DR: D6 R8
  [28, 25], // DF: D2 F8
  [30, 43], // DL: D4 L8
  [34, 52], // DB: D8 B8
  [23, 12], // FR: F6 R4
  [21, 41], // FL: F4 L6
  [50, 39], // BL: B6 L4
  [48, 14], // BR: B4 R6
];
const CORNER_COLOR = ["URF", "UFL", "ULB", "UBR", "DFR", "DLF", "DBL", "DRB"];
const EDGE_COLOR = ["UR", "UF", "UL", "UB", "DR", "DF", "DL", "DB", "FR", "FL", "BL", "BR"];

/** Parse a 54-letter facelet string into a cubie cube (null if invalid). */
export function fromFacelets(s: string): CubieCube | null {
  if (!/^[URFDLB]{54}$/.test(s)) return null;
  const faceLetters = "URFDLB";
  for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== faceLetters[i]) return null;
  const c = solvedCube();
  const seenC = new Set<number>();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== "U" && s[CORNER_FACELET[i][ori]] !== "D") ori++;
    if (ori === 3) return null;
    const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
    const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
    let j = -1;
    for (let k = 0; k < 8; k++) {
      if (CORNER_COLOR[k][0] === s[CORNER_FACELET[i][ori]] && CORNER_COLOR[k][1] === col1 && CORNER_COLOR[k][2] === col2) {
        j = k;
        break;
      }
    }
    if (j < 0 || seenC.has(j)) return null;
    seenC.add(j);
    c.cp[i] = j;
    c.co[i] = ori;
  }
  const seenE = new Set<number>();
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]];
    const b = s[EDGE_FACELET[i][1]];
    let j = -1;
    let o = 0;
    for (let k = 0; k < 12; k++) {
      if (EDGE_COLOR[k][0] === a && EDGE_COLOR[k][1] === b) {
        j = k;
        break;
      }
    }
    if (j < 0) {
      o = 1;
      for (let k = 0; k < 12; k++) {
        if (EDGE_COLOR[k][0] === b && EDGE_COLOR[k][1] === a) {
          j = k;
          break;
        }
      }
    }
    if (j < 0 || seenE.has(j)) return null;
    seenE.add(j);
    c.ep[i] = j;
    c.eo[i] = o;
  }
  return c;
}

/** Inverse of a cubie state: inv ∘ c = c ∘ inv = identity arrangement. */
export function inverseCube(c: CubieCube): CubieCube {
  const inv = solvedCube();
  for (let i = 0; i < 8; i++) {
    inv.cp[c.cp[i]] = i;
    inv.co[c.cp[i]] = (3 - c.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    inv.ep[c.ep[i]] = i;
    inv.eo[c.ep[i]] = c.eo[i];
  }
  return inv;
}

/** Inverse of a move sequence (reverse order, invert each move). */
export function invertSequence(moves: number[]): number[] {
  const out = new Array<number>(moves.length);
  for (let i = 0; i < moves.length; i++) {
    const m = moves[moves.length - 1 - i];
    const face = (m / 3) | 0;
    const power = m % 3;
    out[i] = face * 3 + (power === 0 ? 2 : power === 2 ? 0 : 1);
  }
  return out;
}

/**
 * Simplify a move sequence without changing the cube state it produces:
 * merge same-face moves that are adjacent or separated only by moves of
 * the opposite face (which commutes), e.g. U D U -> U2 D, R2 R2 -> (none).
 * Quarter-turn counts are kept mod 4; the result is never longer, and its
 * half-turn-metric length is what the scorer counts.
 */
export function simplifyMoves(moves: number[]): number[] {
  // work in (face, quarterTurns) with quarterTurns in 1..3 (cw=1, half=2, ccw=3)
  const out: { face: number; q: number }[] = [];
  const toQ = (m: number): { face: number; q: number } => {
    const face = (m / 3) | 0;
    const p = m % 3;
    return { face, q: p === 0 ? 1 : p === 1 ? 2 : 3 };
  };
  for (const m of moves) {
    let cur: { face: number; q: number } | null = toQ(m);
    let i = out.length - 1;
    while (i >= 0 && cur !== null) {
      const prev = out[i];
      if (prev.face === cur.face) {
        const sum = (prev.q + cur.q) % 4;
        out.splice(i, 1);
        cur = sum === 0 ? null : { face: cur.face, q: sum };
        break; // one merge suffices: `out` was already reduced (see README)
      }
      if (prev.face % 3 === cur.face % 3) {
        i--; // opposite face: commutes, look further left
        continue;
      }
      break;
    }
    // Append at the end: every element the scan skipped over commutes with
    // cur (opposite faces), so end placement is group-equal in both the
    // merged and unmerged cases, and keeps `out` reduced.
    if (cur !== null) out.push(cur);
  }
  return out.map(({ face, q }) => face * 3 + (q === 1 ? 0 : q === 2 ? 1 : 2));
}

// ---- whole-cube rotations (derived from 3D geometry, see test rotations) ----
// Rotation by +90 degrees (right-hand rule) about the +x axis (R/L axis).
export const ROT_X: CubieCube = {
  cp: new Uint8Array([3, 2, 6, 7, 0, 1, 5, 4]),
  co: new Uint8Array([2, 1, 2, 1, 1, 2, 1, 2]),
  ep: new Uint8Array([11, 3, 10, 7, 8, 1, 9, 5, 0, 2, 6, 4]),
  eo: new Uint8Array([0, 1, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0]),
};
// Rotation by +90 degrees (right-hand rule) about the +z axis (F/B axis).
export const ROT_Z: CubieCube = {
  cp: new Uint8Array([4, 0, 3, 7, 5, 1, 2, 6]),
  co: new Uint8Array([1, 2, 1, 2, 2, 1, 2, 1]),
  ep: new Uint8Array([4, 8, 0, 11, 6, 9, 2, 10, 5, 1, 3, 7]),
  eo: new Uint8Array([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]),
};

/** Conjugate a state by rotation rho: returns rho^-1 ∘ state ∘ rho.
 *  Phase 1 on the result targets the G1 subgroup of a different axis. */
export function conjugateState(rho: CubieCube, state: CubieCube): CubieCube {
  const rhoInv = inverseCube(rho);
  const tmp = solvedCube();
  const out = solvedCube();
  applyMoveTo(rhoInv, state, tmp);
  applyMoveTo(tmp, rho, out);
  return out;
}

/** Move-conjugation map for rotation rho: map[m'] = the move m such that
 *  rho ∘ m' ∘ rho^-1 = m. A solution's moves for the rho-conjugated state
 *  map back to the original state through this table. */
export function conjugateMoveMap(rho: CubieCube): number[] {
  const rhoInv = inverseCube(rho);
  const map = new Array<number>(18).fill(-1);
  const tmp = solvedCube();
  const conj = solvedCube();
  for (let m = 0; m < 18; m++) {
    applyMoveTo(rho, MOVE_CUBES[m], tmp);
    applyMoveTo(tmp, rhoInv, conj);
    for (let k = 0; k < 18; k++) {
      const mc = MOVE_CUBES[k];
      let same = true;
      for (let i = 0; i < 8 && same; i++) if (conj.cp[i] !== mc.cp[i] || conj.co[i] !== mc.co[i]) same = false;
      for (let i = 0; i < 12 && same; i++) if (conj.ep[i] !== mc.ep[i] || conj.eo[i] !== mc.eo[i]) same = false;
      if (same) {
        map[m] = k;
        break;
      }
    }
    if (map[m] < 0) throw new Error("rotation conjugation did not yield a face move");
  }
  return map;
}
