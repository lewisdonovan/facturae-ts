export type SpanishTaxIdKind = 'NIF' | 'NIE' | 'CIF' | 'UNKNOWN';

export interface TaxIdValidationResult {
  valid: boolean;
  kind: SpanishTaxIdKind;
  normalized: string;
  error?: string;
}

const NIF_CONTROL_LETTERS = 'TRWAGMYFPDXBNJZSQVHLCKE';
const CIF_CONTROL_LETTERS = 'JABCDEFGHI';
const CIF_LETTER_ONLY_TYPES = new Set(['P', 'Q', 'S', 'N', 'W']);
const CIF_DIGIT_ONLY_TYPES = new Set(['A', 'B', 'E', 'H']);
const CIF_VALID_PREFIXES = new Set([
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
  'H',
  'J',
  'N',
  'P',
  'Q',
  'R',
  'S',
  'U',
  'V',
  'W',
]);

/**
 * Normalizes a Spanish tax ID by trimming whitespace, removing hyphens/spaces,
 * uppercasing, and stripping an optional leading `ES` country prefix.
 */
export function normalizeSpanishTaxId(raw: string): string {
  const cleaned = raw.trim().replace(/[\s.-]+/g, '').toUpperCase();
  if (cleaned.startsWith('ES') && cleaned.length === 11) {
    return cleaned.slice(2);
  }
  return cleaned;
}

function computeCifControl(digits: string): { digit: string; letter: string } {
  let evenSum = 0;
  let oddSum = 0;

  for (let i = 0; i < 7; i += 1) {
    const n = Number(digits[i]);
    if (i % 2 === 1) {
      // Positions 2, 4, 6 (1-based)
      evenSum += n;
    } else {
      // Positions 1, 3, 5, 7 (1-based)
      const doubled = n * 2;
      oddSum += Math.floor(doubled / 10) + (doubled % 10);
    }
  }

  const total = evenSum + oddSum;
  const controlNumber = (10 - (total % 10)) % 10;
  return {
    digit: String(controlNumber),
    letter: CIF_CONTROL_LETTERS[controlNumber]!,
  };
}

/**
 * Validates a Spanish NIF (8-digit DNI + control letter, or K/L/M special personal NIF).
 */
export function validateNif(value: string): TaxIdValidationResult {
  const normalized = normalizeSpanishTaxId(value);

  // Standard 8-digit DNI + control letter
  if (/^\d{8}[A-Z]$/.test(normalized)) {
    const num = Number(normalized.slice(0, 8));
    const expected = NIF_CONTROL_LETTERS[num % 23]!;
    const actual = normalized[8]!;
    if (actual === expected) {
      return { valid: true, kind: 'NIF', normalized };
    }
    return {
      valid: false,
      kind: 'NIF',
      normalized,
      error: `Invalid NIF control letter for "${normalized}": expected "${expected}", got "${actual}".`,
    };
  }

  // Special personal NIFs starting with K, L, M (use CIF-style letter control)
  if (/^[KLM]\d{7}[A-Z]$/.test(normalized)) {
    const { letter } = computeCifControl(normalized.slice(1, 8));
    const actual = normalized[8]!;
    if (actual === letter) {
      return { valid: true, kind: 'NIF', normalized };
    }
    return {
      valid: false,
      kind: 'NIF',
      normalized,
      error: `Invalid special NIF control letter for "${normalized}": expected "${letter}", got "${actual}".`,
    };
  }

  return {
    valid: false,
    kind: 'NIF',
    normalized,
    error: `"${value}" does not match Spanish NIF format (8 digits + letter, or K/L/M + 7 digits + letter).`,
  };
}

/**
 * Validates a Spanish NIE (X/Y/Z + 7 digits + control letter).
 */
export function validateNie(value: string): TaxIdValidationResult {
  const normalized = normalizeSpanishTaxId(value);

  if (!/^[XYZ]\d{7}[A-Z]$/.test(normalized)) {
    return {
      valid: false,
      kind: 'NIE',
      normalized,
      error: `"${value}" does not match Spanish NIE format (X/Y/Z + 7 digits + letter).`,
    };
  }

  const prefixMap: Record<string, string> = { X: '0', Y: '1', Z: '2' };
  const numericBody = `${prefixMap[normalized[0]!]!}${normalized.slice(1, 8)}`;
  const expected = NIF_CONTROL_LETTERS[Number(numericBody) % 23]!;
  const actual = normalized[8]!;

  if (actual === expected) {
    return { valid: true, kind: 'NIE', normalized };
  }

  return {
    valid: false,
    kind: 'NIE',
    normalized,
    error: `Invalid NIE control letter for "${normalized}": expected "${expected}", got "${actual}".`,
  };
}

/**
 * Validates a Spanish CIF (legal entity tax ID: entity letter + 7 digits + control char).
 */
export function validateCif(value: string): TaxIdValidationResult {
  const normalized = normalizeSpanishTaxId(value);

  if (!/^[A-Z]\d{7}[0-9A-J]$/.test(normalized)) {
    return {
      valid: false,
      kind: 'CIF',
      normalized,
      error: `"${value}" does not match Spanish CIF format (entity letter + 7 digits + control character).`,
    };
  }

  const prefix = normalized[0]!;
  if (!CIF_VALID_PREFIXES.has(prefix)) {
    return {
      valid: false,
      kind: 'CIF',
      normalized,
      error: `Invalid CIF organization prefix "${prefix}" in "${normalized}".`,
    };
  }

  const { digit, letter } = computeCifControl(normalized.slice(1, 8));
  const actual = normalized[8]!;

  if (CIF_LETTER_ONLY_TYPES.has(prefix)) {
    if (actual === letter) {
      return { valid: true, kind: 'CIF', normalized };
    }
    return {
      valid: false,
      kind: 'CIF',
      normalized,
      error: `Invalid CIF control letter for "${normalized}": expected "${letter}", got "${actual}".`,
    };
  }

  if (CIF_DIGIT_ONLY_TYPES.has(prefix)) {
    if (actual === digit) {
      return { valid: true, kind: 'CIF', normalized };
    }
    return {
      valid: false,
      kind: 'CIF',
      normalized,
      error: `Invalid CIF control digit for "${normalized}": expected "${digit}", got "${actual}".`,
    };
  }

  if (actual === digit || actual === letter) {
    return { valid: true, kind: 'CIF', normalized };
  }

  return {
    valid: false,
    kind: 'CIF',
    normalized,
    error: `Invalid CIF control character for "${normalized}": expected "${digit}" or "${letter}", got "${actual}".`,
  };
}

/**
 * Validates any Spanish tax identification number (NIF, NIE, or CIF).
 * Automatically strips an optional leading `ES` country prefix.
 */
export function validateSpanishTaxId(value: string): TaxIdValidationResult {
  const normalized = normalizeSpanishTaxId(value);

  if (/^\d{8}[A-Z]$/.test(normalized) || /^[KLM]\d{7}[A-Z]$/.test(normalized)) {
    return validateNif(normalized);
  }
  if (/^[XYZ]\d{7}[A-Z]$/.test(normalized)) {
    return validateNie(normalized);
  }
  if (/^[A-Z]\d{7}[0-9A-J]$/.test(normalized)) {
    return validateCif(normalized);
  }

  return {
    valid: false,
    kind: 'UNKNOWN',
    normalized,
    error: `"${value}" is not a valid Spanish NIF, NIE, or CIF.`,
  };
}

/**
 * Convenience boolean check for a valid Spanish NIF, NIE, or CIF.
 */
export function isValidSpanishTaxId(value: string): boolean {
  return validateSpanishTaxId(value).valid;
}
