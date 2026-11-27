export interface CardNetworkInfo {
  network: string;
  validLengths: readonly number[];
}

/**
 * Validates a digit-only string using the Luhn (mod-10) algorithm.
 */
export function isValidLuhn(digits: string): boolean {
  if (!/^\d+$/.test(digits) || digits.length === 0) {
    return false;
  }

  let sum = 0;
  let shouldDouble = false;

  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = digits.charCodeAt(i) - 48;
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }

  return sum % 10 === 0;
}

/**
 * Computes the Luhn check digit for a partial numeric string.
 */
export function computeLuhnCheckDigit(partialDigits: string): number {
  if (!/^\d+$/.test(partialDigits) || partialDigits.length === 0) {
    throw new Error('Input must be a non-empty string of digits');
  }

  let sum = 0;
  let shouldDouble = true;

  for (let i = partialDigits.length - 1; i >= 0; i -= 1) {
    let digit = partialDigits.charCodeAt(i) - 48;
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }

  return (10 - (sum % 10)) % 10;
}

/**
 * Identifies card network metadata from IIN/BIN prefix.
 * Prefix recognition is metadata only — never proof of validity.
 */
export function detectCardNetwork(digits: string): CardNetworkInfo | null {
  if (!/^\d{6,}$/.test(digits)) {
    return null;
  }

  const p2 = Number(digits.slice(0, 2));
  const p3 = Number(digits.slice(0, 3));
  const p4 = Number(digits.slice(0, 4));

  // American Express: 34, 37
  if (p2 === 34 || p2 === 37) {
    return { network: 'Amex', validLengths: [15] };
  }

  // Visa: 4
  if (digits.startsWith('4')) {
    return { network: 'Visa', validLengths: [13, 16, 19] };
  }

  // Mastercard: 51-55, 2221-2720
  if ((p2 >= 51 && p2 <= 55) || (p4 >= 2221 && p4 <= 2720)) {
    return { network: 'Mastercard', validLengths: [16] };
  }

  // RuPay: 508, 607, 608, 6521-6522, 81, 82 (check before broad 65 Discover)
  if (
    p3 === 508 ||
    p3 === 607 ||
    p3 === 608 ||
    p4 === 6521 ||
    p4 === 6522 ||
    p2 === 81 ||
    p2 === 82
  ) {
    return { network: 'RuPay', validLengths: [16] };
  }

  // Discover: 6011, 644-649, 65
  if (p4 === 6011 || (p3 >= 644 && p3 <= 649) || p2 === 65) {
    return { network: 'Discover', validLengths: [16, 19] };
  }

  // Diners Club: 300-305, 36, 38-39
  if ((p3 >= 300 && p3 <= 305) || p2 === 36 || p2 === 38 || p2 === 39) {
    return { network: 'Diners', validLengths: [14, 16, 19] };
  }

  // JCB: 3528-3589
  if (p4 >= 3528 && p4 <= 3589) {
    return { network: 'JCB', validLengths: [16, 17, 18, 19] };
  }

  // UnionPay: 62
  if (p2 === 62) {
    return { network: 'UnionPay', validLengths: [16, 17, 18, 19] };
  }

  return null;
}
