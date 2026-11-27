export type FileFormat = 'txt' | 'csv';

export const DEFAULT_MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export interface ParsedFilePayload {
  format: FileFormat;
  extension: string;
  sizeBytes: number;
  hadBom: boolean;
  newline: '\r\n' | '\n';
  content: string;
}

export class FileValidationError extends Error {
  public readonly code:
    | 'UNSUPPORTED_EXTENSION'
    | 'FILE_TOO_LARGE'
    | 'EMPTY_FILE'
    | 'BINARY_CONTENT'
    | 'INVALID_UTF8';

  constructor(
    code:
      | 'UNSUPPORTED_EXTENSION'
      | 'FILE_TOO_LARGE'
      | 'EMPTY_FILE'
      | 'BINARY_CONTENT'
      | 'INVALID_UTF8',
    message: string,
  ) {
    super(message);
    this.name = 'FileValidationError';
    this.code = code;
  }
}

export function detectExtension(fileName: string): FileFormat | null {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.txt')) return 'txt';
  if (lower.endsWith('.csv')) return 'csv';
  return null;
}

export function detectNewlineStyle(content: string): '\r\n' | '\n' {
  const idx = content.indexOf('\n');
  if (idx > 0 && content[idx - 1] === '\r') {
    return '\r\n';
  }
  return '\n';
}

/**
 * Sniffs raw bytes to reject binary files, NUL bytes, and invalid UTF-8 sequences.
 * Never echoes file contents or file names in thrown error messages.
 */
export function sniffAndDecodeBytes(bytes: Uint8Array): {
  content: string;
  hadBom: boolean;
} {
  if (bytes.byteLength === 0) {
    throw new FileValidationError('EMPTY_FILE', 'The selected file is empty.');
  }

  const inspectLen = Math.min(bytes.byteLength, 8192);
  let suspiciousControls = 0;

  // Reject UTF-16 BOMs or NUL bytes immediately
  if (
    (bytes.byteLength >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) ||
    (bytes.byteLength >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff)
  ) {
    throw new FileValidationError(
      'BINARY_CONTENT',
      'File encoding appears to be UTF-16/binary; please provide UTF-8 plain text or CSV.',
    );
  }

  for (let i = 0; i < inspectLen; i += 1) {
    const b = bytes[i]!;
    if (b === 0) {
      throw new FileValidationError(
        'BINARY_CONTENT',
        'File contains NUL bytes and appears to be binary rather than text.',
      );
    }
    if (b < 0x20 && b !== 0x09 && b !== 0x0a && b !== 0x0d) {
      suspiciousControls += 1;
    }
  }

  if (suspiciousControls > inspectLen * 0.05) {
    throw new FileValidationError(
      'BINARY_CONTENT',
      'File contains excessive control bytes and appears to be binary.',
    );
  }

  const hadBom =
    bytes.byteLength >= 3 &&
    bytes[0] === 0xef &&
    bytes[1] === 0xbb &&
    bytes[2] === 0xbf;

  let decoded: string;
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    decoded = decoder.decode(bytes);
  } catch {
    throw new FileValidationError(
      'INVALID_UTF8',
      'File could not be decoded as valid UTF-8 text.',
    );
  }

  const content = decoded.startsWith('\uFEFF') ? decoded.slice(1) : decoded;

  return { content, hadBom };
}

/**
 * Validates extension, size limit, and byte content before decoding.
 */
export function parseFileBuffer(
  fileName: string,
  buffer: ArrayBuffer,
  maxBytes: number = DEFAULT_MAX_FILE_SIZE_BYTES,
): ParsedFilePayload {
  const format = detectExtension(fileName);
  if (!format) {
    throw new FileValidationError(
      'UNSUPPORTED_EXTENSION',
      'Unsupported file format. Only .txt and .csv files are accepted.',
    );
  }

  if (buffer.byteLength > maxBytes) {
    const limitMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    throw new FileValidationError(
      'FILE_TOO_LARGE',
      `File exceeds the configured ${limitMb} MB size limit.`,
    );
  }

  const bytes = new Uint8Array(buffer);
  const { content, hadBom } = sniffAndDecodeBytes(bytes);

  return {
    format,
    extension: `.${format}`,
    sizeBytes: buffer.byteLength,
    hadBom,
    newline: detectNewlineStyle(content),
    content,
  };
}

export async function readBrowserFile(
  file: File,
  maxBytes: number = DEFAULT_MAX_FILE_SIZE_BYTES,
): Promise<ParsedFilePayload> {
  const format = detectExtension(file.name);
  if (!format) {
    throw new FileValidationError(
      'UNSUPPORTED_EXTENSION',
      'Unsupported file format. Only .txt and .csv files are accepted.',
    );
  }

  if (file.size > maxBytes) {
    const limitMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    throw new FileValidationError(
      'FILE_TOO_LARGE',
      `File exceeds the configured ${limitMb} MB size limit.`,
    );
  }

  const buffer = await file.arrayBuffer();
  return parseFileBuffer(file.name, buffer, maxBytes);
}
