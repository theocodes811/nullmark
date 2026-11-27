/**
 * Verhoeff dihedral group D5 checksum implementation.
 * Verified against published vector: '2363' is valid; '2364' is invalid.
 */

const D_TABLE: readonly (readonly number[])[] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];

const P_TABLE: readonly (readonly number[])[] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

const INV_TABLE: readonly number[] = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9];

/**
 * Returns true if the digit string has a valid Verhoeff check digit.
 */
export function isValidVerhoeff(digits: string): boolean {
  if (!/^\d+$/.test(digits) || digits.length === 0) {
    return false;
  }

  let c = 0;
  for (let i = 0; i < digits.length; i += 1) {
    const digit = digits.charCodeAt(digits.length - 1 - i) - 48;
    const pRow = P_TABLE[i % 8]!;
    c = D_TABLE[c]![pRow[digit]!]!;
  }

  return c === 0;
}

/**
 * Generates the Verhoeff check digit for a partial numeric string.
 */
export function generateVerhoeffCheckDigit(partialDigits: string): number {
  if (!/^\d+$/.test(partialDigits) || partialDigits.length === 0) {
    throw new Error('Input must be a non-empty string of digits');
  }

  let c = 0;
  for (let i = 0; i < partialDigits.length; i += 1) {
    const digit = partialDigits.charCodeAt(partialDigits.length - 1 - i) - 48;
    const pRow = P_TABLE[(i + 1) % 8]!;
    c = D_TABLE[c]![pRow[digit]!]!;
  }

  return INV_TABLE[c]!;
}
