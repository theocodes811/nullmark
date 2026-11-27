import {
  ALL_ENTITY_TYPES,
  computeLuhnCheckDigit,
  detectPii,
  generateVerhoeffCheckDigit,
  type EntityType,
} from '../src/engine';

/**
 * Deterministic PRNG (Mulberry32) so benchmark corpus & metrics are 100% reproducible.
 */
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface GoldSpan {
  type: EntityType;
  value: string;
  start: number;
  end: number;
}

interface CorpusCase {
  text: string;
  gold: GoldSpan[];
}

function buildSeededCorpus(seed = 20261127): CorpusCase[] {
  const rng = createRng(seed);
  const cases: CorpusCase[] = [];

  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)]!;
  const randDigits = (len: number): string => {
    let s = '';
    for (let i = 0; i < len; i += 1) s += String(Math.floor(rng() * 10));
    return s;
  };

  const firstNames = ['aarav', 'meera', 'rohan', 'kavya', 'dev', 'ananya', 'vikram', 'neha'];
  const domains = ['example.com', 'ops.example.org', 'mail.northstar.example.net'];
  const holderLetters = ['A', 'B', 'C', 'F', 'G', 'H', 'J', 'L', 'P', 'T'];

  for (let i = 0; i < 120; i += 1) {
    const parts: string[] = [];
    const gold: GoldSpan[] = [];
    let cursor = 0;

    const pushRaw = (s: string) => {
      parts.push(s);
      cursor += s.length;
    };

    const pushGold = (type: EntityType, value: string) => {
      const start = cursor;
      parts.push(value);
      cursor += value.length;
      gold.push({ type, value, start, end: cursor });
    };

    // 1. Support ticket / log prefix + hard negative date & version
    pushRaw(`[2026-11-${String((i % 28) + 1).padStart(2, '0')} 12:34:56] v2.${i % 9}.1.7 TKT-${1000 + i} `);

    // 2. Email (always)
    const email = `${pick(firstNames)}.${i}${rng() > 0.5 ? '+alerts' : ''}@${pick(domains)}`;
    pushRaw('user=<');
    pushGold('EMAIL', email);
    pushRaw('> ');

    // 3. Phone (Indian / NANP / Intl)
    const phoneMode = i % 3;
    const phone10 = `${6 + (i % 4)}${randDigits(9)}`;
    const phoneStr =
      phoneMode === 0
        ? `+91-${phone10.slice(0, 5)}-${phone10.slice(5)}`
        : phoneMode === 1
          ? `0${phone10}`
          : `+1 (${2 + (i % 7)}15) 555-${randDigits(4)}`;
    pushRaw('tel=');
    pushGold('PHONE', phoneStr);
    pushRaw(' ');

    // 4. IP (valid IPv4 or IPv6 + hard negative invalid IP)
    if (i % 2 === 0) {
      const ip = `10.${i % 250}.${(i * 3) % 250}.${(i * 7) % 250}`;
      pushRaw('ip=');
      pushGold('IP_ADDRESS', ip);
      pushRaw(` bad_ip=${300 + (i % 50)}.999.1.1 `);
    } else {
      const ipv6 = `2001:db8:${(i + 10).toString(16)}::1`;
      pushRaw('ipv6=');
      pushGold('IP_ADDRESS', ipv6);
      pushRaw(' mac=00:1A:2B:3C:4D:5E ');
    }

    // 5. PAN (valid + embedded negative)
    const letters = 'ABCDE';
    const pan = `${letters.slice(0, 3)}${pick(holderLetters)}Z${randDigits(4)}K`;
    pushRaw('pan=');
    pushGold('PAN', pan);
    pushRaw(` ref=X${pan}9 `);

    // 6. Aadhaar (Verhoeff valid + 0/1-prefixed negative, avoiding 00 IDD dialing prefix)
    const aadhaarPrefix = `${2 + (i % 8)}${randDigits(10)}`;
    const aadhaarDigits = `${aadhaarPrefix}${generateVerhoeffCheckDigit(aadhaarPrefix)}`;
    const aadhaarFmt = `${aadhaarDigits.slice(0, 4)} ${aadhaarDigits.slice(4, 8)} ${aadhaarDigits.slice(8, 12)}`;
    const negPrefix = pick(['01', '02', '05', '10', '14', '18']);
    pushRaw('uid=');
    pushGold('AADHAAR', aadhaarFmt);
    pushRaw(` neg_uid=${negPrefix}${randDigits(10)} `);

    // 7. Credit Card (Visa/MC Luhn valid + Luhn-invalid tracking ID)
    const cardPrefix = i % 2 === 0 ? `45327562796${randDigits(4)}` : `54252334301${randDigits(4)}`;
    const check = computeLuhnCheckDigit(cardPrefix);
    const validCard = `${cardPrefix}${check}`;
    const validCardFmt = `${validCard.slice(0, 4)}-${validCard.slice(4, 8)}-${validCard.slice(8, 12)}-${validCard.slice(12, 16)}`;
    const badCard = `${cardPrefix}${(check + 1) % 10}`;
    const badCardFmt = `${badCard.slice(0, 4)} ${badCard.slice(4, 8)} ${badCard.slice(8, 12)} ${badCard.slice(12, 16)}`;

    pushRaw('card=');
    pushGold('CREDIT_CARD', validCardFmt);
    pushRaw(` order_id=${badCardFmt}`);

    cases.push({ text: parts.join(''), gold });
  }

  return cases;
}

function runEval() {
  const corpus = buildSeededCorpus();

  const metrics: Record<EntityType, { tp: number; fp: number; fn: number }> = {
    EMAIL: { tp: 0, fp: 0, fn: 0 },
    PHONE: { tp: 0, fp: 0, fn: 0 },
    IP_ADDRESS: { tp: 0, fp: 0, fn: 0 },
    PAN: { tp: 0, fp: 0, fn: 0 },
    AADHAAR: { tp: 0, fp: 0, fn: 0 },
    CREDIT_CARD: { tp: 0, fp: 0, fn: 0 },
    SECRET: { tp: 0, fp: 0, fn: 0 },
  };

  let totalMs = 0;

  for (const item of corpus) {
    const res = detectPii(item.text);
    totalMs += res.stats.durationMs;

    const matchedGold = new Set<number>();

    for (const pred of res.entities) {
      const goldIdx = item.gold.findIndex(
        (g, idx) =>
          !matchedGold.has(idx) &&
          g.type === pred.type &&
          g.start === pred.start &&
          g.end === pred.end,
      );
      if (goldIdx !== -1) {
        matchedGold.add(goldIdx);
        metrics[pred.type]!.tp += 1;
      } else {
        metrics[pred.type]!.fp += 1;
      }
    }

    item.gold.forEach((g, idx) => {
      if (!matchedGold.has(idx)) {
        metrics[g.type]!.fn += 1;
      }
    });
  }

  console.log(`\nNullmark Seeded Accuracy Evaluation (${corpus.length} synthetic documents, ${totalMs.toFixed(2)} ms total)\n`);
  console.log('Category     | TP   | FP  | FN  | Precision | Recall | F1');
  console.log('-------------|------|-----|-----|-----------|--------|-------');

  let macroF1Sum = 0;
  for (const type of ALL_ENTITY_TYPES) {
    const { tp, fp, fn } = metrics[type]!;
    const precision = tp + fp > 0 ? tp / (tp + fp) : 1;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 1;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    macroF1Sum += f1;

    console.log(
      `${type.padEnd(12)} | ${String(tp).padStart(4)} | ${String(fp).padStart(3)} | ${String(fn).padStart(3)} | ${(precision * 100).toFixed(2).padStart(8)}% | ${(recall * 100).toFixed(2).padStart(5)}% | ${(f1 * 100).toFixed(2).padStart(5)}%`,
    );
  }

  console.log(`\nMacro-F1: ${((macroF1Sum / ALL_ENTITY_TYPES.length) * 100).toFixed(2)}%\n`);
}

runEval();
