# Nullmark 3-Minute Demo Guide

## Pre-flight & Offline Fallback
- Build and serve locally (no internet required once loaded):
  ```bash
  npm run build
  npm run preview -- --host 127.0.0.1 --port 4173
  ```
- Open `http://127.0.0.1:4173` in Chromium/Chrome.

---

## Script & Jury Talking Points

### 0:00 – 0:30 · Problem & Zero-Network Proof (Dashboard)
- **Action:** Point to the **100% LOCAL PROCESSING** badge in the top command bar and the workspace tagline: *"Your sensitive data. Your browser. Your control."*
- **Talking point:** Engineers, support reps, and analysts paste tickets, logs, and CSVs into external tools and AI prompts every day. Nullmark runs 100% client-side with a strict CSP (`connect-src 'none'`).

### 0:30 – 1:15 · Detection + Checksum Validation (Sanitizer)
- **Action:** Click **LOAD SAMPLE DATA** on the Dashboard.
- **Observe exact counts:**
  - **Total entities:** `18` (`15` unique canonical)
  - **Categories:** Email (`5`), Phone (`4`), IP Address (`3`), PAN (`2`), Aadhaar (`2`), Credit Card (`2`)
  - **Rejected candidates:** `2` Luhn-invalid 16-digit order/tracking IDs (`LUHN_FAILED`), `2` out-of-range IPs (`999.999.999.999`, `300.1.1.1`), and version strings (`v2.4.1.7` ignored).
- **Action:** Click or focus a Credit Card highlight, a Verhoeff-valid Aadhaar, and a gray `SKIP` rejected order ID to show the validation details in the right Inspector Rail.
- **Talking point:** Bare regexes over-redact order IDs and version numbers. Nullmark runs real Luhn, Verhoeff, and IPv4/IPv6 structural validation and surfaces what it refused.

### 1:15 – 2:00 · Three Redaction Modes & Consistent Pseudonymization
- **Action:** Toggle **Full Mask** (`[REDACTED]`), then **Partial Mask** (`p******@example.com`, `10.24.8.XXX`, `XXXXX1234X`), then **Pseudonymize** (`USER_01`, `PHONE_01`, `CARD_01`).
- **Talking point:** Notice `priya.sharma@example.com` appears three times across the ticket, server log, and recruiter thread — and resolves to `USER_01` every time without re-scanning. `+91-98765-43210` and `09876543210` canonicalize to `PHONE_01`.
- **Action:** Open **Mappings** in the Inspector Rail. Point out hidden values (`••••••••••••`), click **Reveal 10s**, and show the **Re-identify** tool.

### 2:00 – 2:35 · Structured CSV, Analytics & Metadata-Only Audit
- **Action:** Switch to **Analytics** (SVG donut + category breakdown + validation funnel), then **Audit Trail**, click **Verify Chain** (Web Crypto SHA-256), and confirm zero raw PII or filenames appear.
- **Action:** Click **LOAD SAMPLE CSV** to show 2-D cell-preserving table redaction (`17 rows × 7 cols`) with per-column PII counts and heatbars.

### 2:35 – 3:00 · Live Trust Panel & Offline Test
- **Action:** Open **Privacy & Security** (click **100% LOCAL PROCESSING** badge) to show live CSP, `0` CSP violations, `0` external network requests, and `0` document keys in browser storage.
- **Action:** Toggle browser DevTools **Offline** mode, click **LOAD SAMPLE DATA**, and click **Download TXT** — everything continues working with zero network. Click **Reset session** to wipe all memory state and recreate the Web Worker.
