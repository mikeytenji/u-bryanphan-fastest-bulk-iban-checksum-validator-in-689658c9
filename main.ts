// Fastest Bulk IBAN Checksum Validator: one byte pass over the input.
// Spaces are dropped and a-z is upper-cased in the scan itself; the first
// four characters are folded into the mod-97 remainder only after the body,
// which is exactly the ISO 13616 rearrangement. No per-line strings, no
// regex, no splitting: the answer is written into one pre-sized buffer.
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";

const inDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const name = readdirSync(inDir).find((f) => f.endsWith(".in")) || "";
const buf = readFileSync(inDir + "/" + name);

// kind: 0 = not alphanumeric, 1 = digit, 2 = letter (either case).
// val: digit value, or 10..35 for a letter. up: the upper-case byte.
const kind = new Uint8Array(256);
const val = new Uint8Array(256);
const up = new Uint8Array(256);
for (let i = 0; i < 256; i++) up[i] = i;
for (let i = 48; i <= 57; i++) { kind[i] = 1; val[i] = i - 48; }
for (let i = 65; i <= 90; i++) { kind[i] = 2; val[i] = i - 55; }
for (let i = 97; i <= 122; i++) { kind[i] = 2; val[i] = i - 87; up[i] = i - 32; }

let lines = 0;
for (let p = buf.indexOf(10); p !== -1; p = buf.indexOf(10, p + 1)) lines++;
if (buf.length && buf[buf.length - 1] !== 10) lines++;
const out = Buffer.allocUnsafe(lines * 11 + 16);
let o = 0;

let pos = 0;        // stripped length of the current line
let ok = 1;         // pattern still possible
let rem = 0;        // mod-97 of the body (characters from position 4 on)
let c0 = 88, c1 = 88; // output country bytes, X X until two letters seen
let h0 = 0, h1 = 0, h2 = 0, h3 = 0; // first four values, folded last
let k0 = 0, k1 = 0, k2 = 0, k3 = 0; // their kinds

function flush(): void {
  let valid = 0;
  if (ok && pos >= 15 && pos <= 34) {
    let r = rem;
    r = (r * 100 + h0) % 97;
    r = (r * 100 + h1) % 97;
    r = (r * 10 + h2) % 97;
    r = (r * 10 + h3) % 97;
    valid = r === 1 ? 1 : 0;
  }
  if (pos < 2) { c0 = 88; c1 = 88; }
  out[o++] = c0;
  out[o++] = c1;
  out[o++] = 32;
  if (valid) {
    out[o++] = 86; out[o++] = 65; out[o++] = 76; out[o++] = 73; out[o++] = 68;
  } else {
    out[o++] = 73; out[o++] = 78; out[o++] = 86; out[o++] = 65;
    out[o++] = 76; out[o++] = 73; out[o++] = 68;
  }
  out[o++] = 10;
  pos = 0; ok = 1; rem = 0; c0 = 88; c1 = 88;
}

for (let i = 0; i < buf.length; i++) {
  const b = buf[i];
  if (b === 10) { flush(); continue; }
  if (b === 32) continue;
  const k = kind[b];
  if (pos === 0) { c0 = k === 2 ? up[b] : 88; h0 = val[b]; k0 = k; if (k !== 2) ok = 0; }
  else if (pos === 1) {
    c1 = k === 2 && k0 === 2 ? up[b] : 88; h1 = val[b]; k1 = k;
    if (k !== 2) { ok = 0; c0 = 88; c1 = 88; }
  }
  else if (pos === 2) { h2 = val[b]; k2 = k; if (k !== 1) ok = 0; }
  else if (pos === 3) { h3 = val[b]; k3 = k; if (k !== 1) ok = 0; }
  else if (ok) {
    if (k === 1) rem = (rem * 10 + val[b]) % 97;
    else if (k === 2) rem = (rem * 100 + val[b]) % 97;
    else ok = 0;
  }
  pos++;
}
if (pos > 0 || (buf.length && buf[buf.length - 1] !== 10)) flush();
void k0; void k1; void k2; void k3;

try {
  writeFileSync(outDir + "/" + name.replace(/\.in$/, ".out"), out.subarray(0, o));
} catch {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(outDir + "/" + name.replace(/\.in$/, ".out"), out.subarray(0, o));
}
