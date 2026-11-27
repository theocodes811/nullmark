import {
  computeLuhnCheckDigit,
  generateVerhoeffCheckDigit,
  type EntityType,
} from '../engine';

function makeValidCard(prefix: string): string {
  return `${prefix}${computeLuhnCheckDigit(prefix)}`;
}

function makeInvalidCard(prefix: string): string {
  const validDigit = computeLuhnCheckDigit(prefix);
  const wrongDigit = (validDigit + 1) % 10;
  return `${prefix}${wrongDigit}`;
}

function makeValidAadhaar(prefix11: string): string {
  return `${prefix11}${generateVerhoeffCheckDigit(prefix11)}`;
}

function makeInvalidAadhaar(prefix11: string): string {
  const validDigit = generateVerhoeffCheckDigit(prefix11);
  const wrongDigit = (validDigit + 1) % 10;
  return `${prefix11}${wrongDigit}`;
}

const VISA_RAW = makeValidCard('453275627962453');
const VISA_SPACED = `${VISA_RAW.slice(0, 4)} ${VISA_RAW.slice(4, 8)} ${VISA_RAW.slice(8, 12)} ${VISA_RAW.slice(12, 16)}`;

const MC_RAW = makeValidCard('542523343010990');
const MC_HYPHEN = `${MC_RAW.slice(0, 4)}-${MC_RAW.slice(4, 8)}-${MC_RAW.slice(8, 12)}-${MC_RAW.slice(12, 16)}`;

const BAD_ORDER_1 = makeInvalidCard('453275627962453');
const BAD_ORDER_1_FMT = `${BAD_ORDER_1.slice(0, 4)}-${BAD_ORDER_1.slice(4, 8)}-${BAD_ORDER_1.slice(8, 12)}-${BAD_ORDER_1.slice(12, 16)}`;

const BAD_TRACKING_2 = makeInvalidCard('542523343010990');
const BAD_TRACKING_2_FMT = `${BAD_TRACKING_2.slice(0, 4)} ${BAD_TRACKING_2.slice(4, 8)} ${BAD_TRACKING_2.slice(8, 12)} ${BAD_TRACKING_2.slice(12, 16)}`;

const AADHAAR_VALID_RAW = makeValidAadhaar('23456789012');
const AADHAAR_VALID_FMT = `${AADHAAR_VALID_RAW.slice(0, 4)} ${AADHAAR_VALID_RAW.slice(4, 8)} ${AADHAAR_VALID_RAW.slice(8, 12)}`;

const AADHAAR_BAD_RAW = makeInvalidAadhaar('34567890123');
const AADHAAR_BAD_FMT = `${AADHAAR_BAD_RAW.slice(0, 4)}-${AADHAAR_BAD_RAW.slice(4, 8)}-${AADHAAR_BAD_RAW.slice(8, 12)}`;

export const SAMPLE_TEXT = [
  '=== SUPPORT TICKET #TKT-88412 (2026-11-27) ===',
  'Reporter: Priya Sharma <priya.sharma@example.com>',
  'Callback numbers: +91-98765-43210 (primary) or 09876543210 (alternate).',
  'Escalation contact: arjun.k+alerts@ops.example.org | US Desk: +1 415 555 2671',
  'Refund requested for INR 42,500.00 on Visa ' + VISA_SPACED + ' and backup Mastercard ' + MC_HYPHEN + '.',
  'Unrelated Order ID ' + BAD_ORDER_1_FMT + ' and Tracking ID ' + BAD_TRACKING_2_FMT + ' failed billing check.',
  'KYC PAN submitted: ABCPD1234F (primary) and secondary XYZQD9876K; ignore ref REF9ABCDE1234F0.',
  'Aadhaar on file: ' + AADHAAR_VALID_FMT + ' (verified) vs OCR scan ' + AADHAAR_BAD_FMT + ' (unverified).',
  '',
  '=== SERVER AUTH LOG (v2.4.1.7) ===',
  '[2026-11-27T09:14:22Z] login_ok user=priya.sharma@example.com src_ip=10.24.8.15 proxy_ip=198.51.100.42 ipv6=2001:db8:85a3::8a2e:370:7334',
  '[2026-11-27T09:15:03Z] parser_skip bad_octets=999.999.999.999 fallback_bad=300.1.1.1 app_version=v2.4.1.7',
  '',
  '=== RECRUITER THREAD ===',
  'From: recruiting@talent.northstar.example.net',
  'To: priya.sharma@example.com',
  'Notes: Candidate reachable on 91 98234 56789 after 14:30 IST. Ticket ref ORD-7719.',
].join('\n');

export const EXPECTED_SAMPLE_RESULTS: {
  totalEntities: number;
  uniqueEntities: number;
  byType: Record<EntityType, number>;
  rejectedMinCount: number;
  luhnRejectedCount: number;
  invalidIpRejectedCount: number;
  versionRejectedCount: number;
} = {
  totalEntities: 18,
  uniqueEntities: 15,
  byType: {
    EMAIL: 5,       // priya.sharma@example.com (x3), arjun.k+alerts@ops.example.org, recruiting@talent.northstar.example.net
    PHONE: 4,       // +91-98765-43210, 09876543210, +1 415 555 2671, 91 98234 56789
    IP_ADDRESS: 3,  // 10.24.8.15, 198.51.100.42, 2001:db8:85a3::8a2e:370:7334
    PAN: 2,         // ABCPD1234F (STRUCTURE_VALID), XYZQD9876K (PATTERN_MATCH)
    AADHAAR: 2,     // AADHAAR_VALID_FMT (CHECKSUM_VALID), AADHAAR_BAD_FMT (PATTERN_MATCH)
    CREDIT_CARD: 2, // VISA_SPACED, MC_HYPHEN
    SECRET: 0,
  },
  rejectedMinCount: 5,
  luhnRejectedCount: 2,
  invalidIpRejectedCount: 2,
  versionRejectedCount: 2,
};

const CSV_AADHAAR_2 = (() => {
  const p = makeValidAadhaar('28765432109');
  return `${p.slice(0, 4)} ${p.slice(4, 8)} ${p.slice(8, 12)}`;
})();

const CSV_CARD_AMEX = (() => {
  const p = makeValidCard('37828224631000');
  return `${p.slice(0, 4)}-${p.slice(4, 10)}-${p.slice(10, 15)}`;
})();

export const SAMPLE_CSV = [
  'employee_id,name,email,phone,pan,department,notes',
  `EMP-101,Aarav Nair,aarav.nair@example.com,+91-98765-43210,ABCPD1234F,Engineering,"Primary SSH IP 10.12.4.8\nBackup contact: aarav.nair+oncall@ops.example.org"`,
  `EMP-102,Meera Iyer,meera.iyer@example.com,09811223344,BXYPC5678K,Finance,"Corporate card ${VISA_SPACED}, limit INR 150,000"`,
  `EMP-103,Rohan Verma,rohan.verma@example.com,+1 (415) 555-2671,CDEPG9012L,Security,"VPN endpoint 2001:db8::1, ""quoted"" note, Aadhaar ${AADHAAR_VALID_FMT}"`,
  `EMP-104,Kavya Rao,kavya.rao@example.com,91 98234 56789,FGHPT3456M,People Ops,"Recruiter email: hr@talent.example.net, Ref ORD-9012"`,
  `EMP-105,Dev Patel,dev.patel@example.com,+91 97654 32109,JKLMN7890P,Product,"Travel card ${MC_HYPHEN}; non-PII tracking ${BAD_ORDER_1_FMT}"`,
  `EMP-106,Ananya Sen,ananya.sen@example.com,9845012345,PQRST1122A,Support,"Escalated ticket from aarav.nair@example.com\nClient IP 198.51.100.77"`,
  `EMP-107,Vikram Das,vikram.das@example.com,+44 20 7946 0958,UVWPA2233B,Legal,"Bad IP 999.999.999.999 ignored; version v2.4.1.7"`,
  `EMP-108,Neha Kulkarni,neha.k@example.com,+91-99887-76655,XYZQD9876K,Finance,"Amex travel ${CSV_CARD_AMEX}, Aadhaar ${CSV_AADHAAR_2}"`,
  `EMP-109,Siddharth Roy,sid.roy@example.com,09123456789,AAACP4455C,Engineering,"Staging server 172.16.10.4; no sensitive card"`,
  `EMP-110,Tanvi Joshi,tanvi.joshi@example.com,+91 98190 11223,BBBPH6677D,Design,"Workstation 192.168.40.12\nSecondary: tanvi+design@example.com"`,
  `EMP-111,Arjun Malhotra,arjun.m@example.com,9870011223,CCCPG8899E,Data,"Pipeline host 10.0.4.22, batch 2026-11-27"`,
  `EMP-112,Ishita Bose,ishita.bose@example.com,+91-97111-22334,DDDPF1357G,Sales,"CRM sync ok, ticket TKT-4410"`,
  `EMP-113,Karan Mehta,karan.mehta@example.com,09900112233,EEEPP2468H,Operations,"Fleet gateway 10.20.30.40, alt +91-98765-43210"`,
  `EMP-114,Pooja Menon,pooja.menon@example.com,+1 650 555 0199,FFFPT3579J,Support,"Callback requested on 9845012345; ""urgent"""`,
  `EMP-115,Nikhil Gupta,nikhil.g@example.com,+91 96543 21098,GGGPC4680K,Security,"Audit IP 203.0.113.19, order ${BAD_TRACKING_2_FMT}"`,
  `EMP-116,Shreya Kapoor,shreya.k@example.com,9822098220,HHHPL5791L,People Ops,"Offer letter sent to shreya.k@example.com"`,
].join('\n');

export const SAMPLE_CLINICAL_NOTE = [
  '=== CLINICAL INTAKE NOTE #CLN-2026-409 ===',
  'Patient: Meera Iyer | Contact: +91-98112-23344 | Email: meera.iyer@example.com',
  'Identity Verification: Aadhaar ' + AADHAAR_VALID_FMT + ' | Insurance PAN: BXYPC5678K',
  'Co-pay Settlement: Visa ' + VISA_SPACED + ' (Ref Claim ID ' + BAD_ORDER_1_FMT + ' - non-card)',
  'Telehealth Session IP: 198.51.100.42 | EHR Portal Node: 10.24.8.15',
  'Follow-up: Notify caregiver at caregiver.iyer@example.org or +1 415 555 2671.',
].join('\n');

export const SAMPLE_RESUME = [
  '=== CANDIDATE DOSSIER · SENIOR SYSTEMS ENGINEER ===',
  'Name: Aarav Nair | Email: aarav.nair@example.com | Phone: +91-98765-43210',
  'Alt Contact: aarav.nair+work@ops.example.org | US Mobile: +1 650 555 0199',
  'Tax / KYC: PAN ABCPD1234F | Aadhaar ' + AADHAAR_VALID_FMT,
  'Corporate Travel Card: ' + MC_HYPHEN + ' | GitHub Runner IP: 203.0.113.19',
  'Portfolio Reference ID: ' + BAD_TRACKING_2_FMT + ' (Luhn-invalid, preserved as non-PII).',
].join('\n');
