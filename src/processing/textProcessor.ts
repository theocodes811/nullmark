import { detectPii, type DetectionResult } from '../engine';
import { redactText, type RedactionOptions, type RedactionResult } from '../redaction';
import { detectNewlineStyle } from './fileParser';

export interface ProcessedTextDocument {
  newline: '\r\n' | '\n';
  detection: DetectionResult;
  redaction: RedactionResult;
}

export function scanAndRedactText(
  text: string,
  redactionOptions: RedactionOptions,
): ProcessedTextDocument {
  const newline = detectNewlineStyle(text);
  const detection = detectPii(text);
  const redaction = redactText(text, detection.entities, redactionOptions);
  return {
    newline,
    detection,
    redaction,
  };
}

export function normalizeExportNewlines(
  text: string,
  targetNewline: '\r\n' | '\n',
): string {
  if (targetNewline === '\r\n') {
    return text.replace(/\r?\n/g, '\r\n');
  }
  return text.replace(/\r\n/g, '\n');
}
