import { runOcr } from "./ocr.js";

export type EnglishNidDetails = {
  fullName?: string;
  nidNumber?: string;
  dateOfBirth?: string;
};

const MONTHS: Readonly<Record<string, number>> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const HEADER_WORDS =
  /government|people'?s republic|bangladesh|national\s*id|date\s*of\s*birth|identity card/i;

function isRealPastDate(year: number, month: number, day: number): boolean {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 1900 ||
    year > 9999 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return false;
  }

  const candidate = new Date(Date.UTC(year, month - 1, day));
  if (
    candidate.getUTCFullYear() !== year ||
    candidate.getUTCMonth() !== month - 1 ||
    candidate.getUTCDate() !== day
  ) {
    return false;
  }

  const now = new Date();
  const todayUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  return candidate.getTime() < todayUtc;
}

function formatIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseDateLine(line: string): string | null {
  const iso = line.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    if (isRealPastDate(year, month, day)) {
      return formatIsoDate(year, month, day);
    }
  }

  const named = line.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\.?\s+(\d{4})\b/);
  if (named) {
    const month = MONTHS[named[2]?.toLowerCase() ?? ""];
    const day = Number(named[1]);
    const year = Number(named[3]);
    if (month !== undefined && isRealPastDate(year, month, day)) {
      return formatIsoDate(year, month, day);
    }
  }

  const numeric = line.match(/\b(\d{1,2})[-/](\d{1,2})[-/](\d{4})\b/);
  if (numeric) {
    const day = Number(numeric[1]);
    const month = Number(numeric[2]);
    const year = Number(numeric[3]);
    if (isRealPastDate(year, month, day)) {
      return formatIsoDate(year, month, day);
    }
  }

  return null;
}

function parseNidLine(line: string): string | null {
  const labelled = line.match(/\b(?:ID\s*NO|NID\s*No)\b\.?\s*:?\s*([\d\s-]+)/i);
  if (labelled?.[1]) {
    const digits = labelled[1].replace(/\D/g, "");
    if (/^(?:\d{17}|\d{13}|\d{10})$/.test(digits)) return digits;
  }

  const runs = line.match(/\b\d{17}\b|\b\d{13}\b|\b\d{10}\b/g) ?? [];
  for (const length of [17, 13, 10]) {
    const found = runs.find((run) => run.length === length);
    if (found) return found;
  }
  return null;
}

function parseNameLine(line: string): string | null {
  const match = line.match(/^\s*(?:full\s+name|name)\s*[:\-]?\s*(.+?)\s*$/i);
  const candidate = match?.[1]?.trim().replace(/^["']|["']$/g, "").trim();
  if (!candidate) return null;
  if (candidate.length < 3 || candidate.length > 80) return null;
  if (!/^[A-Za-z .'-]+$/.test(candidate)) return null;
  if (HEADER_WORDS.test(candidate)) return null;
  return candidate;
}

/**
 * Best-effort English-only BD NID field extraction. Bengali lines and
 * header boilerplate are deliberately ignored rather than guessed at.
 */
export function parseEnglishNidText(
  rawTexts: readonly string[],
): EnglishNidDetails {
  const lines = rawTexts.flatMap((text) => text.split(/\r?\n/));

  let fullName: string | undefined;
  let nidNumber: string | undefined;
  let dateOfBirth: string | undefined;

  for (const line of lines) {
    if (fullName === undefined) fullName = parseNameLine(line) ?? undefined;

    const nid = parseNidLine(line);
    if (nid !== null && (nidNumber === undefined || nid.length > nidNumber.length)) {
      nidNumber = nid;
    }

    if (dateOfBirth === undefined) dateOfBirth = parseDateLine(line) ?? undefined;
  }

  return {
    ...(fullName !== undefined && { fullName }),
    ...(nidNumber !== undefined && { nidNumber }),
    ...(dateOfBirth !== undefined && { dateOfBirth }),
  };
}

/** OCR each uploaded image once, then parse all recognized text together. */
export async function extractNidDetailsFromBuffers(
  buffers: Buffer[],
): Promise<EnglishNidDetails> {
  const texts: string[] = [];
  for (const buffer of buffers) {
    try {
      texts.push(await runOcr(buffer));
    } catch {
      // A single unreadable image must not block fields from the other side.
    }
  }
  return parseEnglishNidText(texts);
}
