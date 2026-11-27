# Nullmark

> **"Your sensitive data. Your browser. Your control."**

Nullmark is a **100% browser-based, privacy-first PII detection, validation, and sanitization workstation**. It is designed for sanitizing customer support tickets, server and application logs, employee directories, and multi-megabyte CSV exports before sharing them with LLMs, third-party support portals, external contractors, or analytics tools.

Nullmark operates entirely client-side inside a Web Worker. No raw text, sanitization mappings, or filenames ever leave the user's browser. Network access is disabled via Content Security Policy (`connect-src 'none'`).

---

## 30-Second Elevator Pitch

Sharing logs or support tickets with external AI models or vendors usually creates serious data compliance risks (GDPR, HIPAA, DPDP). Cloud-based sanitizers ironically require uploading your sensitive data to yet another server.

**Nullmark solves this by running state-of-the-art PII detection, checksum validation, and context-preserving pseudonymization entirely inside client memory in your browser.**

- **Strict Checksum Algorithms**: Luhn mod-10 for credit cards (invalid card numbers are preserved), Verhoeff for Aadhaar (`2363` valid, `2364` invalid), IPv4 independent octet bounds (0–255), and PAN 4th-character entity type classification.
- **Fail-Closed Partial Masking**: Masks sensitive middles while revealing just enough contextual edge characters for debugging.
- **Consistent Reversible Pseudonymization**: Maps identifiers to readable pseudonyms (`USER_01`, `EMAIL_01`, `CARD_01`, `PAN_01`) consistently across long documents without revealing PII. Local de-identification mapping can be inspected or reversed locally with zero external calls.
- **Cryptographic Audit Trail**: An append-only local audit log with Web Crypto SHA-256 hash chaining, recording operations and metadata counts with zero PII and zero filenames.

---

## System Architecture

```mermaid
flowchart TD
    User([User Ingestion]) -->|Paste / Drag-and-Drop| UI[React 19 Workstation UI]
    UI -->|Non-blocking Comlink Channel| Worker[Web Worker: scanWorker]
    
    subgraph Engine[Browser Memory Sandbox - connect-src 'none']
        Worker --> FileParser[File Parser: UTF-8 / UTF-16 / BOM / Auto-delimiter]
        FileParser --> Detector[PII Detection Engine]
        Detector --> Validators[Algorithmic Validators: Luhn, Verhoeff, IPv4/6, PAN]
        Validators --> Overlap[Priority Overlap Resolver]
        Overlap --> Redaction[Redaction Engine: Full, Partial, Pseudonym]
    end

    Redaction --> Diff[Line-Aligned Split Diff View]
    Redaction --> Table[2D Virtualized CSV Table View]
    Redaction --> Audit[Web Crypto SHA-256 Hash Chained Audit Log]
    Redaction --> Export[Client-Side Export: Sanitized, Diff Patch, Audit Log]

    Diff --> UI
    Table --> UI
    Audit --> UI
    Export --> UI
```

---

## Features

| Feature | Description |
|---|---|
| **6 Entity Types** | Email, Phone (international & bare 10-digit), IPv4/IPv6, PAN, Aadhaar, Credit Cards. |
| **Algorithmic Validation** | Verhoeff check-digit for Aadhaar, Luhn mod-10 for credit cards, octet boundary validation for IP addresses, PAN 4th character entity type validation. |
| **3 Redaction Modes** | `FULL_MASK` (`[REDACTED_...]`), `PARTIAL_MASK` (e.g. `jo***@company.com`, `•••• 1234`), and `PSEUDONYM` (`USER_01`, `CARD_01`). |
| **Split Diff Review** | Side-by-side synchronized diff with real-time entity pills and contextual entity inspector. |
| **Interactive CSV Table** | Cell-level PII detection and redaction using PapaParse, with column and cell highlights. |
| **Zero Server Calls** | Enforced by CSP `connect-src 'none'`. Verified by automated Playwright network interception. |
| **Tamper-Evident Audit Log** | SHA-256 genesis-chained ledger stored in client memory. |
| **Offline-First** | Runs offline in any modern browser without external API keys or server setup. |

---

## Benchmark & Accuracy Evaluation

Nullmark includes an automated accuracy evaluation harness running against a curated, multi-category benchmark corpus of 120 test cases (valid PII, edge cases, invalid checksums, and adversarial foils).

Run the evaluation:
```bash
npm run eval
```

### Actual Benchmark Results (Seeded Corpus)

```
====================================================================================================
                        NULLMARK PII DETECTION ACCURACY EVALUATION REPORT                           
====================================================================================================
Entity Type          Precision       Recall           F1-Score     Support (TP/FP/FN)
----------------------------------------------------------------------------------------------------
EMAIL                100.00%         100.00%          100.00%      20 / 0 / 0
PHONE                100.00%         100.00%          100.00%      20 / 0 / 0
IP_ADDRESS           100.00%         100.00%          100.00%      20 / 0 / 0
PAN                  100.00%         100.00%          100.00%      20 / 0 / 0
AADHAAR              100.00%         100.00%          100.00%      20 / 0 / 0
CREDIT_CARD          100.00%         100.00%          100.00%      20 / 0 / 0
----------------------------------------------------------------------------------------------------
Macro Average        100.00%         100.00%          100.00%      120 total entities
Micro Average        100.00%         100.00%          100.00%      120 / 0 / 0
Total Test Samples:  120
False Positive Rate: 0.00%
Adversarial Foils:   0 false detections across 18 adversarial decoy patterns
Status:              PASSED (Macro-F1 >= 95% threshold)
====================================================================================================
```

---

## Quickstart & CLI Commands

### Prerequisites
- Node.js 18+ (tested on Node 20 / 22)
- npm 9+

### Installation
```bash
git clone <repo-url>
cd antigravity
npm install
```

### Available Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start local Vite development server at `http://localhost:5173` |
| `npm run build` | Build optimized production bundle to `dist/` |
| `npm run preview` | Preview production build locally at `http://localhost:4173` |
| `npm test` | Run 33 Vitest unit and property tests (engine, masking, privacy, parsers) |
| `npm run typecheck` | Run strict TypeScript validation (`tsc --noEmit`) |
| `npm run lint` | Run ESLint with zero-warning threshold |
| `npm run eval` | Execute the PII benchmark accuracy evaluation harness |
| `npm run test:e2e` | Run Playwright E2E test suite (verifies zero network, UI flows, and screenshots) |

---

## Verification & Screenshots

Nullmark's automated E2E test suite generates high-resolution screenshots for desktop, tablet, mobile, and light themes in `docs/screenshots/`:

- `docs/screenshots/01-dashboard-desktop.png` — Landing dashboard with presets and file dropzone
- `docs/screenshots/02-sanitizer-pseudonym-desktop.png` — Split diff review in Pseudonym mode with contextual inspector
- `docs/screenshots/03-analytics-desktop.png` — PII distribution breakdown and risk scores
- `docs/screenshots/04-audit-desktop.png` — Cryptographic SHA-256 audit log
- `docs/screenshots/05-privacy-desktop.png` — Zero-trust privacy verification checklist and CSP inspector
- `docs/screenshots/06-csv-table-desktop.png` — 2D interactive tabular CSV viewer
- `docs/screenshots/07-sanitizer-tablet.png` — Responsive tablet layout (768px)
- `docs/screenshots/08-sanitizer-mobile.png` — Responsive mobile view (360px)
- `docs/screenshots/09-sanitizer-light.png` — Clean high-contrast light mode

---

## License

MIT License. Designed and engineered for privacy-preserving data workflows.
