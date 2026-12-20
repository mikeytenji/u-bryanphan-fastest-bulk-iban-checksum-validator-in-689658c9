// Fastest Bulk IBAN Checksum Validator (Node, stdlib only).
//
// main.ts is a one-line CJS trampoline into this file, so the hot code
// skips the ESM loader. The checksum never divides in the hot loop:
// 100 = 3 (mod 97), so a letter step multiplies the remainder by 3 and
// a digit step by 10, and the body is consumed two bytes at a time
// through a packed pair table whose entries carry the stripped-char
// count, the multiplier 10^expandedDigits mod 97, and the expanded
// value. A 4400-entry table reduces rem*mul+val mod 97 by lookup, so
// rem stays a small integer and the only division left is one % 97
// per line when the four header characters are folded in last, which
// is exactly the ISO 13616 rearrangement. Header defects and bad body
// bytes skip the rest of the line with a native indexOf for the LF.
// Small inputs take a plain per-byte path and never build the table.
//
// Scoring is CPU time net of a null entry, and V8's background
// recompilation threads spend CPU that the null entry never spends;
// asking V8 (through the stdlib node:v8 module) to recompile on the
// main thread trades a little wall time for less total CPU.
try {
  require("node:v8").setFlagsFromString("--no-concurrent-recompilation");
} catch {}
const fs = require("node:fs");
const inDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const name = fs.readdirSync(inDir).find((f) => f.endsWith(".in")) || "";
const fdIn = fs.openSync(inDir + "/" + name, "r");
const n = fs.fstatSync(fdIn).size;
// Sentinel-padded buffer: LF bytes past the end let scans run without
// bounds checks; indexOf always finds a terminator at or before n.
const buf = Buffer.allocUnsafe(n + 16);
let got = 0;
while (got < n) got += fs.readSync(fdIn, buf, got, n - got, got);
buf.fill(10, n);

// kind: 0 other, 1 digit, 2 letter. val: digit value or 10..35. up: upper byte.
const kind = new Uint8Array(256);
const val = new Uint8Array(256);
const up = new Uint8Array(256);
for (let i = 0; i < 256; i++) up[i] = i;
for (let i = 48; i <= 57; i++) { kind[i] = 1; val[i] = i - 48; }
for (let i = 65; i <= 90; i++) { kind[i] = 2; val[i] = i - 55; }
for (let i = 97; i <= 122; i++) { kind[i] = 2; val[i] = i - 87; up[i] = i - 32; }

let cap = (n >> 1) + 64;
let out = Buffer.allocUnsafe(cap);
let o = 0;

function emit(c0, c1, valid) {
  if (o + 11 > cap) {
    const bigger = Buffer.allocUnsafe(cap * 2);
    bigger.set(out.subarray(0, o));
    out = bigger; cap *= 2;
  }
  out[o++] = c0; out[o++] = c1; out[o++] = 32;
  if (valid) {
    out[o++] = 86; out[o++] = 65; out[o++] = 76; out[o++] = 73; out[o++] = 68;
  } else {
    out[o++] = 73; out[o++] = 78; out[o++] = 86; out[o++] = 65;
    out[o++] = 76; out[o++] = 73; out[o++] = 68;
  }
  out[o++] = 10;
}

// Small inputs: plain per-byte scan, no pair table to build.
function smallRun() {
  let i = 0;
  while (i < n) {
    let pos = 0, ok = 1, rem = 0, k0 = 0, emitted = 0;
    let h0 = 0, h1 = 0, h2 = 0, h3 = 0, c0 = 88, c1 = 88;
    while (i < n) {
      const b = buf[i++];
      if (b === 10) break;
      if (b === 32) continue;
      const k = kind[b];
      if (pos === 0) { k0 = k; h0 = val[b]; if (k === 2) c0 = up[b]; else ok = 0; }
      else if (pos === 1) {
        h1 = val[b];
        if (k === 2 && k0 === 2) c1 = up[b]; else { c0 = 88; c1 = 88; }
        if (k !== 2) ok = 0;
      }
      else if (pos === 2) { h2 = val[b]; if (k !== 1) ok = 0; }
      else if (pos === 3) { h3 = val[b]; if (k !== 1) ok = 0; }
      else if (ok) {
        if (k === 0) ok = 0;
        else rem = (rem * (k === 1 ? 10 : 3) + val[b]) % 97;
      }
      pos++;
      if ((!ok || pos > 34) && pos >= 2) {
        const j = buf.indexOf(10, i);
        i = j >= n ? n : j + 1;
        emit(c0, c1, 0);
        emitted = 1;
        break;
      }
    }
    if (!emitted) {
      if (pos < 2) { c0 = 88; c1 = 88; }
      const tail = 9 * h0 + 3 * h1 + h2 * 10 + h3;
      emit(c0, c1, ok && pos >= 15 && pos <= 34 && (27 * rem + tail) % 97 === 1 ? 1 : 0);
    }
  }
}

function run(P, R) {
  const B = buf, K = kind, V = val, U = up, N = n;
  let i = 0;
  outer: while (i < N) {
    let c0, c1, tail;
    if (K[B[i]] === 2 && K[B[i + 1]] === 2 && K[B[i + 2]] === 1 && K[B[i + 3]] === 1) {
      c0 = U[B[i]]; c1 = U[B[i + 1]];
      tail = 9 * V[B[i]] + 3 * V[B[i + 1]] + V[B[i + 2]] * 10 + V[B[i + 3]];
      i += 4;
    } else {
      // Scan the first four stripped characters; any header defect
      // settles the answer, so skip the rest of the line natively.
      let pos = 0, h0 = 0, h1 = 0, h2 = 0, h3 = 0;
      c0 = 88; c1 = 88;
      for (;;) {
        if (i >= N) {
          emit(pos < 2 ? 88 : c0, pos < 2 ? 88 : c1, 0);
          return;
        }
        const b = B[i++];
        if (b === 10) {
          emit(pos < 2 ? 88 : c0, pos < 2 ? 88 : c1, 0);
          continue outer;
        }
        if (b === 32) continue;
        const k = K[b];
        if (pos === 0) {
          if (k !== 2) {
            const j = B.indexOf(10, i);
            i = j >= N ? N : j + 1;
            emit(88, 88, 0);
            continue outer;
          }
          c0 = U[b]; h0 = V[b];
        } else if (pos === 1) {
          if (k !== 2) {
            const j = B.indexOf(10, i);
            i = j >= N ? N : j + 1;
            emit(88, 88, 0);
            continue outer;
          }
          c1 = U[b]; h1 = V[b];
        } else if (pos === 2) {
          if (k !== 1) {
            const j = B.indexOf(10, i);
            i = j >= N ? N : j + 1;
            emit(c0, c1, 0);
            continue outer;
          }
          h2 = V[b];
        } else {
          if (k !== 1) {
            const j = B.indexOf(10, i);
            i = j >= N ? N : j + 1;
            emit(c0, c1, 0);
            continue outer;
          }
          h3 = V[b];
          break;
        }
        pos++;
      }
      tail = 9 * h0 + 3 * h1 + h2 * 10 + h3;
    }

    let end = B.indexOf(10, i);
    if (end > N) end = N;
    let pos = 4, rem = 0, bad = 0;
    while (i + 8 <= end) {
      const c1p = P[B[i] | (B[i + 1] << 8)];
      const c2p = P[B[i + 2] | (B[i + 3] << 8)];
      const c3p = P[B[i + 4] | (B[i + 5] << 8)];
      const c4p = P[B[i + 6] | (B[i + 7] << 8)];
      if ((c1p | c2p | c3p | c4p) < 0) { bad = 1; break; }
      rem = R[rem * ((c1p >> 2) & 31) + (c1p >> 7)];
      rem = R[rem * ((c2p >> 2) & 31) + (c2p >> 7)];
      rem = R[rem * ((c3p >> 2) & 31) + (c3p >> 7)];
      rem = R[rem * ((c4p >> 2) & 31) + (c4p >> 7)];
      pos += (c1p & 3) + (c2p & 3) + (c3p & 3) + (c4p & 3);
      i += 8;
      if (pos > 34) { bad = 2; break; }
    }
    if (!bad) {
      while (i + 2 <= end) {
        const code = P[B[i] | (B[i + 1] << 8)];
        if (code < 0) { bad = 1; break; }
        rem = R[rem * ((code >> 2) & 31) + (code >> 7)];
        pos += code & 3;
        i += 2;
      }
    }
    if (!bad && i < end) {
      const b = B[i];
      if (b !== 32) {
        if (K[b] === 0) bad = 1;
        else {
          pos++;
          rem = R[rem * (K[b] === 1 ? 10 : 3) + V[b]];
        }
      }
    }
    emit(c0, c1, !bad && pos >= 15 && pos <= 34 && (27 * rem + tail) % 97 === 1 ? 1 : 0);
    i = end + 1;
    if (i > N) i = N;
  }
}

if (n < 131072) {
  smallRun();
} else {
  // Pair table: index b0|b1<<8 -> val<<7 | mul<<2 | cnt, where cnt is the
  // stripped-char count, mul = 10^expandedDigits mod 97 (100 = 3 mod 97),
  // val the expanded decimal value. -1: LF in pair, -2: bad byte.
  const pair = new Int32Array(65536).fill(-2);
  for (let b = 0; b < 256; b++) { pair[b | 2560] = -1; pair[10 | (b << 8)] = -1; }
  const POW = [1, 10, 3, 30, 9];
  const vb = [32], vc = [0], vd = [0], vv = [0], ve = [1];
  for (let i = 0; i < 10; i++) { vb.push(48 + i); vc.push(1); vd.push(1); vv.push(i); ve.push(10); }
  for (let i = 0; i < 26; i++) { vb.push(65 + i); vc.push(1); vd.push(2); vv.push(10 + i); ve.push(100); }
  for (let i = 0; i < 26; i++) { vb.push(97 + i); vc.push(1); vd.push(2); vv.push(10 + i); ve.push(100); }
  for (let a = 0; a < 63; a++) {
    const x = vb[a], cx = vc[a], dx = vd[a], vx = vv[a];
    for (let b = 0; b < 63; b++) {
      pair[x | (vb[b] << 8)] =
        ((vx * ve[b] + vv[b]) << 7) | (POW[dx + vd[b]] << 2) | (cx + vc[b]);
    }
  }
  // red[x] = x % 97 for x <= 4399, the largest rem*mul+val with rem < 97.
  const red = new Uint8Array(4400);
  for (let i = 0; i < 97; i++) red[i] = i;
  for (let s = 97; s < 4400; s += 97) red.set(red.subarray(0, Math.min(97, 4400 - s)), s);
  run(pair, red);
}

const outPath = outDir + "/" + name.slice(0, -3) + ".out";
let fdOut;
try {
  fdOut = fs.openSync(outPath, "w");
} catch {
  fs.mkdirSync(outDir, { recursive: true });
  fdOut = fs.openSync(outPath, "w");
}
fs.writeSync(fdOut, out, 0, o, 0);
// The answer is already with the OS; skip interpreter teardown work.
process.exit(0);
