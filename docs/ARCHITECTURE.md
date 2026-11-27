# Nullmark Architecture

## 1. Layered Design

Nullmark enforces strict separation between pure TypeScript domain logic and React UI components:

```text
src/engine/       Pure TS: patterns, validators (Luhn, Verhoeff, IPv4/IPv6, PAN, Email, Phone),
                  whole numeric run classifier, deterministic overlap resolver, confidence mapping
src/redaction/    Pure TS: FULL_MASK, PARTIAL_MASK (fail-closed), PSEUDONYM session registry,
                  single-pass UTF-16 offset reconstruction
src/processing/   Pure TS: file validation (extension + NUL/binary byte sniffing), TXT newline
                  preservation, PapaParse 2-D CSV parsing/scanning/unparsing, sample fixtures
src/audit/        Pure TS: metadata-only audit logger, Web Crypto SHA-256 hash chaining & verification
src/workers/      Module Web Worker running text and CSV detection off the main thread
src/utils/        Analytics selectors (single source of truth), UI metadata, non-sensitive preferences
src/store/        Zustand store isolating ephemeral in-memory document/mapping state from preferences
src/components/   Workspace shell, dashboard, sanitizer diff/CSV views, inspector, analytics, audit, privacy, settings
```

## 2. Detection & Validation Pipeline

1. **Candidate Extraction (`src/engine/patterns.ts`)**
   - **Email:** Anchors on `@` via `indexOf` and scans bounded local/domain spans in strict $O(N)$ time, trimming trailing `.` and `-` prose punctuation.
   - **PAN:** Matches `[A-Za-z]{5}[0-9]{4}[A-Za-z]` with ASCII non-alphanumeric boundaries on both sides.
   - **IP Address:** Matches dotted runs (3+ dot groups, flagging `v`/`version` prefixes as `VERSION_STRING`) and colon-hex runs (`2+` colons).
   - **Whole Numeric Runs:** Single linear pass captures digits joined by single separators (` `, `-`, `.`, `()`), never crossing line breaks. Prevents phone-like slices inside credit cards or Aadhaar numbers from ever being emitted.
2. **Validation (`src/engine/validators.ts`, `luhn.ts`, `verhoeff.ts`)**
   - `CREDIT_CARD`: 13–19 digits, optional IIN/BIN network length verification, Luhn mod-10 checksum (`CHECKSUM_VALID` or `REJECTED: LUHN_FAILED`).
   - `AADHAAR`: 12 digits, first digit `2–9`, Verhoeff D5 checksum (`CHECKSUM_VALID`). Grouped `4-4-4` candidates failing Verhoeff downgrade to `PATTERN_MATCH` (controlled by `redactUnvalidated`); contiguous 12-digit failures are `REJECTED (VERHOEFF_FAILED)`.
   - `PAN`: Valid 4th holder-type code (`A,B,C,F,G,H,J,L,P,T`) → `STRUCTURE_VALID`; otherwise `PATTERN_MATCH`.
   - `IP_ADDRESS`: Independent octet `0–255` validation for IPv4; hand-written IPv6 parser supporting `::` compression and IPv4-mapped tails while rejecting MACs and timestamps. Annotates scope (`private`, `loopback`, `link-local`, `documentation`, `public`).
   - `PHONE`: Indian mobile (`+91`, `0`, `91<sep>`, bare 10 digits starting `6–9`), NANP `(XXX) XXX-XXXX`, and `+`/`00` international (8–15 digits).
3. **Deterministic Overlap Resolution (`src/engine/overlapResolver.ts`)**
   - Binary-search interval insertion in $O(N \log N)$ time sorted by:
     1. Validation strength (`CHECKSUM_VALID` > `STRUCTURE_VALID` > `PATTERN_MATCH`)
     2. Type specificity (`CREDIT_CARD` > `AADHAAR` > `PAN` > `EMAIL` > `IP_ADDRESS` > `PHONE`)
     3. Longer UTF-16 span
     4. Earlier start offset

## 3. Redaction & Consistent Pseudonymization

- **Single-pass reconstruction (`src/redaction/redactionEngine.ts`):** Slices source text once by sorted UTF-16 `[start, end)` offsets, emitting `{ output, replacements: [{ entityId, srcStart, srcEnd, outStart, outEnd, text }] }`. Non-entity text (CRLF/LF, tabs, emoji surrogate pairs, RTL text) is preserved byte-for-byte.
- **Session Pseudonym Registry (`src/redaction/pseudonymization.ts`):** Keys by `(type, canonical)` with independent per-type counters (`USER_01`, `PHONE_01`, `PAN_01`, `AADHAAR_01`, `CARD_01`, `IP_01`). Mode switching recomputes output directly from the existing `DetectionResult` without re-scanning.

## 4. Web Worker, CSV & CSP

- **Worker Protocol (`src/workers/scanWorker.ts`):** Vite-bundled ES module worker (`worker-src 'self'`). Every scan increments `activeRequestId`; stale worker responses are discarded immediately.
- **CSV Processing (`src/processing/csvProcessor.ts`):** Runs PapaParse inside Nullmark's own module worker with `header: false` into a 2-D string array (avoiding PapaParse's `worker: true` blob worker, which strict CSP blocks). Each cell is scanned independently so entities never cross cell boundaries.
- **Workspace UI Design Decisions:** Nullmark uses a focused three-region desktop layout (persistent navigation rail, command bar, review canvas, and collapsible contextual inspector) inspired by modern developer-tooling ergonomics, built with an original graphite/charcoal CSS token palette, self-hosted `@fontsource/inter` and `@fontsource/jetbrains-mono`, and hand-built SVG charts.
