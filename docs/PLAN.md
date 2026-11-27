# Nullmark Implementation Plan

## 1. Architecture & Layering
- `src/engine/` — Pure TS PII detection, validation (Luhn, Verhoeff, IPv4/IPv6, PAN, Email, Phone), deterministic overlap resolution, and ordinal confidence mapping.
- `src/redaction/` — Pure TS masking (`FULL_MASK`, `PARTIAL_MASK`), consistent pseudonymization (`PSEUDONYM`), and single-pass UTF-16 offset reconstruction.
- `src/processing/` — Pure TS TXT/CSV parsing (PapaParse 2-D array), binary/NUL sniffing, export serialization, and synthetic sample fixtures.
- `src/audit/` — Pure TS metadata-only audit logger and Web Crypto SHA-256 hash-chaining.
- `src/workers/` — Module Web Worker for non-blocking text & CSV scanning with request-ID cancellation and progress reporting.
- `src/store/` — Zustand store separating ephemeral in-memory sensitive state from non-sensitive UI preferences.
- `src/components/` — Compact 3-region workspace UI (Navigation Rail, Command Bar, Document Canvas, Collapsible Contextual Inspector) + Dashboard, Sanitizer, Analytics, Audit Trail, Privacy & Security, and Settings views.

## 2. Quality Gates (Phases 1–8)
1. Scaffold, tokens, CSP, lint/typecheck/test/build tooling.
2. Detection engine + unit/adversarial/perf tests.
3. Redaction engine + Unicode/property tests.
4. File handling (TXT/CSV) + 5k-row perf tests.
5. Worker, store, audit, UI + browser demo walkthrough.
6. Privacy audit (zero network, zero raw PII leaks, reset) + Tier 2 features.
7. Full QA, Playwright E2E + responsive screenshots (`docs/screenshots/`).
8. Documentation (`README.md`, `docs/ARCHITECTURE.md`, `SECURITY.md`, `docs/DEMO_GUIDE.md`, `PROMPT_LOG.md`) and final gate.
