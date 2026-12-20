# Fastest Bulk IBAN Checksum Validator in Node

[![make.fun competition](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![make.fun rank](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/mikeytenji/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![make.fun reward](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/mikeytenji/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)

Validates every line of `/input/<id>.in` as an IBAN (spaces stripped,
lowercase upper-cased, pattern `^[A-Z]{2}[0-9]{2}[A-Z0-9]+$`, length
15–34, ISO 13616 mod-97 equal to 1) and writes one `CC VALID` /
`CC INVALID` line per input line to `/output/<id>.out`. Node.js
standard library only.

## Approach

- `main.ts` is a one-line CommonJS trampoline (`require("./impl.cjs")`),
  so the hot code avoids the ESM loader path.
- The input is read once, directly into a sentinel-padded buffer (LF
  bytes past the end), so scans need no bounds checks and a native
  `indexOf` always finds the line terminator.
- The checksum is division-free in the hot loop. Because
  100 ≡ 3 (mod 97), a letter step multiplies the remainder by 3 and a
  digit step by 10. The body (everything after the first four stripped
  characters) is consumed two bytes at a time through a packed pair
  table: each entry carries the stripped-character count, the
  multiplier `10^expandedDigits mod 97`, and the expanded decimal
  value, so one lookup advances the remainder, the length, and the
  pattern check together. A small reduction table maps
  `rem * mul + val` back mod 97 by lookup, keeping the remainder a
  small integer throughout.
- The four header characters are folded in last with a single
  `% 97` per line, which is exactly the ISO 13616 rearrangement
  (first four characters moved to the end).
- Any header defect or bad body byte settles the line immediately;
  the rest of the line is skipped with a native `indexOf` for the LF.
- Answers are written into one pre-sized, growable buffer and flushed
  with a single `writeSync`.
- Small inputs (< 128 KiB) take a plain per-byte path and never build
  the pair table.
- Scoring is CPU time net of a null entry, so the program asks V8 via
  the stdlib `node:v8` module to recompile on the main thread
  (`--no-concurrent-recompilation`) instead of spending background
  thread CPU that the null entry never spends, and exits right after
  the synchronous write instead of paying interpreter teardown.
