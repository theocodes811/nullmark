# Nullmark Engineering & Prompt Decision Log

*(Contains architectural decisions, verification evidence, and bug-fix notes only — zero PII.)*

## 1. Initial Workspace & Scope Decisions
- **Workspace cleanup:** The workspace initially contained an unrelated `learn-express` Express.js template (`index.js`, `test-api.sh`, `express` dependency). Because Nullmark is strictly client-side with zero backend, those files and `express` were removed and replaced with a clean Vite + React 19 + TypeScript (strict) + Tailwind CSS v4 project.
- **Ambiguity resolutions (safer, privacy-preserving defaults):**
  - `redactUnvalidated` defaults to `true` so grouped `4-4-4` Aadhaar candidates failing Verhoeff and format-only PANs are still redacted by default unless explicitly disabled in Settings.
  - `AuditEntry` records file extension, byte size, and CSV row/column dimensions only — never file names (which frequently contain person names or IDs).
  - Visual category filter chips on the Sanitizer toolbar only filter source/table highlights and never un-redact sanitized output.
  - `ErrorBoundary` displays a generic recovery UI and suppresses stack/component props so sensitive text can never leak on render exceptions.

## 2. Detection & Validation Strategy
- **Whole numeric runs:** Implemented a linear-time run extractor (`extractNumericRuns`) capturing digits joined by single separators (` `, `-`, `.`, `()`) without crossing line breaks, classifying each run by length, prefixes (`+`, `00`, `0`, `91<sep>`), network IIN rules + Luhn (cards), and Verhoeff D5 (Aadhaar).
- **Email & IPv4/IPv6:** Anchored email candidate extraction on `@` via `indexOf`; implemented independent IPv4 octet `0–255` + scope classification (`private`, `loopback`, `link-local`, `documentation`, `public`) and a hand-written IPv6 parser rejecting MAC addresses and timestamps.
- **Deterministic overlap resolution:** Sorted by validation strength > type specificity > longer span > earlier UTF-16 start using $O(N \log N)$ binary-search interval placement.

## 3. Bugs Caught & Fixed During Development
1. **Quadratic email scanning on adversarial input:** Initial regex `/[A-Za-z0-9._%+-]+@.../` exhibited $O(N^2)$ scanning (`1,027 ms`) on 50 KB of repeated `1-1-1-...` with no `@`. Replaced with `indexOf('@')`-anchored bounded scan, reducing adversarial execution to `< 1 ms` and total 15-test engine suite (including 1 MB input) to `~120–150 ms`.
2. **NANP vs. bare 10-digit Indian phone overlap:** US numbers with area codes starting `6–9` such as `(650) 555-2671` matched bare 10-digit Indian logic before NANP. Reordered NANP `(XXX) XXX-XXXX` check ahead of bare 10-digit Indian mobile and excluded parenthesized formats from bare Indian matching.
3. **UTF-8 BOM detection with `TextDecoder`:** `new TextDecoder('utf-8').decode()` strips BOM by default, causing `hadBom` to report `false`. Fixed by inspecting raw byte prefix `[0xEF, 0xBB, 0xBF]` prior to decoding.
4. **Eval corpus `00` IDD prefix edge case:** Random `0`-prefixed 12-digit negative Aadhaar fixtures occasionally generated `00...` (valid `00` international phone dialing prefix). Updated negative Aadhaar generator to test `01–09` and `10–19` prefixes explicitly.
5. **React 19 strict hooks lint:** Fixed `react-hooks/immutability`, `react-hooks/set-state-in-effect`, and conditional hook order in `AnalyticsView`, `PrivacyView`, and `SanitizerView`.

## 4. Known Limitations
- Free-text names, street addresses, and unstructured narrative PII are out of scope.
- Checksum/structural validation proves syntax/checksum integrity only, not official issuance.
- JavaScript engines do not guarantee deterministic physical RAM zeroization on `Reset session`.
- Client-side defenses cannot mitigate compromised OS environments, malicious extensions, or clipboard history managers.
