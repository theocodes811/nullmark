# Nullmark Security Policy & Zero-Trust Architecture

Nullmark is built around a single non-negotiable security principle:

> **Data that never leaves the client cannot be breached in transit, intercepted at an API gateway, or subpoenaed from a server.**

This document outlines the threat model, zero-trust controls, and security guarantees enforced by Nullmark.

---

## 1. Threat Model & Assets

### Protected Assets
1. **Raw Ingested Text & Files**: Support tickets, error dumps, database logs, and CSV exports containing sensitive PII.
2. **Detected PII Entities**: Specific values (Aadhaar numbers, PAN numbers, credit card numbers, email addresses, phone numbers, IP addresses).
3. **Pseudonym Mappings**: The internal dictionary linking original sensitive values to generated pseudonyms (e.g., `john.doe@company.com` <-> `USER_01`).
4. **Metadata & Filenames**: Ingested filenames and exact user paths that may leak project or client identities.

### Potential Adversaries & Threats
- **Malicious Browser Extensions**: Rogue third-party extensions trying to harvest keystrokes or DOM data.
- **Compromised CDN / Dependencies (Supply Chain)**: Compromised NPM packages attempting to exfiltrate clipboard or document data via background network beacons.
- **Accidental Exfiltration**: Developer telemetry, tracking scripts, or analytics endpoints beaconing unmasked user payloads.
- **Memory Persistence**: PII retained in browser `localStorage`, `sessionStorage`, or `IndexedDB` indefinitely after browser tab closure.

---

## 2. Technical Security Controls

### A. Content Security Policy (CSP) Enforcement
Nullmark enforces strict CSP via both `<meta http-equiv="Content-Security-Policy">` in `index.html` and HTTP response headers in `public/_headers`:

```http
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'none'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
```

- **`connect-src 'none'`**: Browser blocks all outgoing network activity. `fetch()`, `XMLHttpRequest`, `WebSocket`, `EventSource`, and `navigator.sendBeacon()` are completely prohibited by the browser runtime.
- **`object-src 'none'`**: Disables Flash, Java applets, and legacy plugin vectors.
- **`base-uri 'none'`**: Eliminates `<base>` tag injection attacks.
- **`frame-ancestors 'none'`**: Protects against clickjacking and frame embedding.

### B. In-Memory Worker Isolation
All detection, checksum validation, and redaction logic runs inside a dedicated Web Worker (`scanWorker.ts`).
- Heavy text processing is isolated from the main UI thread.
- Memory allocated inside worker scopes is transient and reclaimed upon job completion.

### C. Zero Storage of PII
- Nullmark's Zustand state store resides purely in RAM.
- **No `localStorage`**, **no `sessionStorage`**, and **no `IndexedDB`** are used to persist sensitive text or pseudonym mappings.
- Refreshing or closing the browser tab immediately and irrecoverably clears all sensitive buffers from client RAM.

### D. Zero Filenames in Audit Logs
The local audit trail deliberately sanitizes filenames. File uploads are logged strictly with generic tokens (`Pasted Text`, `Uploaded CSV`, `Uploaded File`) accompanied by byte size, line count, and SHA-256 hash digests of sanitized content.

### E. Tamper-Evident SHA-256 Hash Chain
Audit trail entries are sequentially chained using client-side Web Crypto (`crypto.subtle.digest('SHA-256', ...)`):
- The first entry references a constant genesis hash (`0000000000000000000000000000000000000000000000000000000000000000`).
- Every subsequent log event incorporates the SHA-256 hash of the immediately preceding event.
- Any manual modification or tampering with prior log entries invalidates the cryptographic verification chain.

---

## 3. Algorithmic Validation Against False Redactions

Redacting invalid identifiers (such as false card numbers or arbitrary 12-digit numbers) introduces context corruption into log files. Nullmark uses strict mathematical validation before flagging entities:

1. **Credit Cards**: Luhn mod-10 check-digit algorithm. Invalid numbers (e.g. test strings or mismatched checksums) are preserved as plain text.
2. **Aadhaar**: Verhoeff dihedral group $D_5$ multiplication table check. Valid checksums (e.g. `2363`) are flagged; invalid checksums (e.g. `2364`) are rejected.
3. **IPv4 Addresses**: Independent numeric evaluation of each dotted octet ($0 \le octet \le 255$). Invalid strings like `999.999.999.999` are not flagged as IP addresses.
4. **PAN**: Indian Income Tax PAN structure validation ($5\text{ letters} + 4\text{ digits} + 1\text{ letter}$), strictly validating that the 4th character matches official taxpayer entity categories (`P`, `C`, `H`, `F`, `A`, `T`, `B`, `L`, `J`, `G`).

---

## 4. Automated Security Verification

Every CI build and local test suite execution runs:
1. `npm test`: Comprehensive unit and property tests verifying detection correctness, Unicode resilience, and zero leakage in privacy tests (`src/tests/privacy.test.ts`).
2. `npm run test:e2e`: Automated Playwright test verifying that:
   - Exactly zero external HTTP/HTTPS/WebSocket network requests are made during end-to-end user workflows.
   - Zero sensitive text or mappings exist in `localStorage` or `sessionStorage`.
   - UI controls strictly execute in the browser.

---

## 5. Reporting a Security Vulnerability

If you discover a security vulnerability or CSP bypass in Nullmark, please open a private security advisory on GitHub or contact the repository maintainers. Because Nullmark is entirely client-side, patches will be reviewed and released promptly.
