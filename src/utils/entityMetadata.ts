import type {
  AcceptedValidationStatus,
  EntityType,
  RejectionReason,
} from '../engine/entityTypes';

export interface EntityUiMeta {
  type: EntityType;
  label: string;
  shortTag: string;
  colorHex: string;
  bgTint: string;
  borderColor: string;
  underlineStyle: 'solid' | 'dashed' | 'dotted';
}

export const ENTITY_UI_META: Record<EntityType, EntityUiMeta> = {
  EMAIL: {
    type: 'EMAIL',
    label: 'Email',
    shortTag: 'EML',
    colorHex: '#60a5fa',
    bgTint: 'rgba(96, 165, 250, 0.14)',
    borderColor: 'rgba(96, 165, 250, 0.55)',
    underlineStyle: 'solid',
  },
  PHONE: {
    type: 'PHONE',
    label: 'Phone',
    shortTag: 'PHN',
    colorHex: '#34d399',
    bgTint: 'rgba(52, 211, 153, 0.14)',
    borderColor: 'rgba(52, 211, 153, 0.55)',
    underlineStyle: 'dashed',
  },
  IP_ADDRESS: {
    type: 'IP_ADDRESS',
    label: 'IP Address',
    shortTag: 'IP',
    colorHex: '#c084fc',
    bgTint: 'rgba(192, 132, 252, 0.14)',
    borderColor: 'rgba(192, 132, 252, 0.55)',
    underlineStyle: 'dotted',
  },
  PAN: {
    type: 'PAN',
    label: 'PAN',
    shortTag: 'PAN',
    colorHex: '#fbbf24',
    bgTint: 'rgba(251, 191, 36, 0.14)',
    borderColor: 'rgba(251, 191, 36, 0.55)',
    underlineStyle: 'solid',
  },
  AADHAAR: {
    type: 'AADHAAR',
    label: 'Aadhaar',
    shortTag: 'UID',
    colorHex: '#fb923c',
    bgTint: 'rgba(251, 146, 60, 0.14)',
    borderColor: 'rgba(251, 146, 60, 0.55)',
    underlineStyle: 'dashed',
  },
  CREDIT_CARD: {
    type: 'CREDIT_CARD',
    label: 'Credit Card',
    shortTag: 'CRD',
    colorHex: '#f87171',
    bgTint: 'rgba(248, 113, 113, 0.14)',
    borderColor: 'rgba(248, 113, 113, 0.55)',
    underlineStyle: 'solid',
  },
  SECRET: {
    type: 'SECRET',
    label: 'Secret / Key',
    shortTag: 'KEY',
    colorHex: '#f472b6',
    bgTint: 'rgba(244, 114, 182, 0.14)',
    borderColor: 'rgba(244, 114, 182, 0.55)',
    underlineStyle: 'solid',
  },
};

export const VALIDATION_STATUS_LABEL: Record<AcceptedValidationStatus, string> = {
  CHECKSUM_VALID: 'Checksum Valid',
  STRUCTURE_VALID: 'Structure Valid',
  PATTERN_MATCH: 'Pattern Match (Unvalidated)',
};

export const REJECTION_REASON_LABEL: Record<RejectionReason, string> = {
  LUHN_FAILED: 'Failed Luhn checksum',
  VERHOEFF_FAILED: 'Failed Verhoeff checksum',
  FIRST_DIGIT_INVALID: 'Invalid leading digit (0/1)',
  OCTET_OUT_OF_RANGE: 'IPv4 octet out of range (0-255)',
  LENGTH_INVALID: 'Length outside specification',
  FORMAT_INVALID: 'Invalid structure or group count',
  VERSION_STRING: 'Version string ignored',
  TIMESTAMP_OR_MAC: 'Timestamp or MAC address ignored',
  EMBEDDED_IN_LONGER_RUN: 'Embedded inside longer digit run',
  SHORT_NUMBER: 'Too few digits for phone',
  LOW_ENTROPY: 'Low Shannon entropy decoy ignored',
};
