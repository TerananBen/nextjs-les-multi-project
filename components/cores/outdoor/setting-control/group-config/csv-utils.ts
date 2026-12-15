/**
 * Decode a CSV ArrayBuffer as UTF-8, falling back to Windows-874 (Thai) when invalid UTF-8 bytes
 * are encountered, and strip any leading UTF-8 BOM (\uFEFF).
 */
export const decodeCsvBuffer = (buffer: ArrayBuffer): string => {
  const utf8 = new TextDecoder("utf-8").decode(buffer)
  let decoded = utf8

  if (utf8.includes("\uFFFD")) {
    try {
      decoded = new TextDecoder("windows-874").decode(buffer)
    } catch {
      decoded = utf8
    }
  }

  return decoded.replace(/^\uFEFF/, "")
}

/**
 * Detect the most likely column delimiter (",", ";", or "\t") from a sample line,
 * ignoring delimiters enclosed inside double quotes.
 */
export const detectCsvDelimiter = (sampleLine: string): string => {
  const candidates = [",", ";", "\t"]
  const counts: Record<string, number> = { ",": 0, ";": 0, "\t": 0 }
  let inQuotes = false

  for (let i = 0; i < sampleLine.length; i++) {
    const ch = sampleLine[i]
    if (ch === '"') {
      if (inQuotes && sampleLine[i + 1] === '"') {
        i++
      } else {
        inQuotes = !inQuotes
      }
      continue
    }
    if (!inQuotes && ch in counts) {
      counts[ch] += 1
    }
  }

  let best = ","
  let bestCount = 0
  for (const candidate of candidates) {
    if (counts[candidate] > bestCount) {
      best = candidate
      bestCount = counts[candidate]
    }
  }

  return best
}

/**
 * Parse a single CSV line into trimmed, unquoted cells (RFC 4180 quote-aware).
 */
export const parseCsvLine = (line: string, delimiter: string): string[] => {
  const cells: string[] = []
  let current = ""
  let inQuotes = false

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i++
      } else if (!inQuotes && current.trim() === "=") {
        // Handle Excel formula text-escape syntax directly: ="123456789012345"
        current = ""
        inQuotes = true
      } else {
        inQuotes = !inQuotes
      }
      continue
    }
    if (!inQuotes && ch === delimiter) {
      cells.push(cleanCsvCell(current))
      current = ""
      continue
    }
    current += ch
  }

  cells.push(cleanCsvCell(current))
  return cells
}

const cleanCsvCell = (raw: string): string => {
  let cleaned = raw.replace(/^\uFEFF/, "").trim()

  // Strip Excel formula text-escape wrapper: ="123456789012345"
  if (cleaned.startsWith('="') && cleaned.endsWith('"') && cleaned.length >= 3) {
    cleaned = cleaned.slice(2, -1).trim()
  }

  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim()
  }

  // Strip single leading apostrophe used by Excel to force text
  if (cleaned.startsWith("'")) {
    cleaned = cleaned.slice(1).trim()
  }

  return cleaned
}

const SCIENTIFIC_NOTATION_REGEX = /^(\d+)(?:\.(\d+))?[eE]\+?(\d+)$/

export interface NormalizedDeviceIdResult {
  value: string
  wasScientificNotation: boolean
}

/**
 * Normalize a raw Device ID / IMSI cell from CSV.
 * Expands Excel scientific notation (e.g., "9.901E+12" -> "9901000000000") using exact string math.
 */
export const normalizeDeviceId = (raw: string): NormalizedDeviceIdResult => {
  const cleaned = cleanCsvCell(raw)
  const match = cleaned.match(SCIENTIFIC_NOTATION_REGEX)
  if (!match) {
    return { value: cleaned, wasScientificNotation: false }
  }

  const intPart = match[1]
  const fracPart = match[2] || ""
  const exponent = Number.parseInt(match[3], 10)
  const digits = `${intPart}${fracPart}`
  const shift = exponent - fracPart.length

  if (shift >= 0) {
    const expanded = `${digits}${"0".repeat(shift)}`.replace(/^0+(?=\d)/, "")
    return { value: expanded, wasScientificNotation: true }
  }

  const splitIndex = digits.length + shift
  if (splitIndex > 0) {
    const expanded = `${digits.slice(0, splitIndex)}.${digits.slice(splitIndex)}`
    return { value: expanded, wasScientificNotation: true }
  }

  return { value: cleaned, wasScientificNotation: true }
}

export const splitCsvLines = (text: string): string[] =>
  text
    .split(/\r\n|\n|\r/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
