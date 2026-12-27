import { parse } from 'papaparse'
import { isKnownGlyph } from '../data/glyphs'
import type { PieceInventory } from '../types'
import { blankPieceInventory } from '../inventory/blankInventory'

export type SkippedInventoryRow = { label: string; isGlyph: boolean }

export type ParsedPieceInventory = {
  inventory: PieceInventory
  importedRows: number
  /** Rows for things the inventory does not track, such as glyphs. */
  skippedRows: SkippedInventoryRow[]
}

export const normalizePieceInventory = (
  maybeInventory?: Record<string, unknown> | null,
): PieceInventory => {
  const normalized: PieceInventory = { ...blankPieceInventory }

  for (const pieceID of Object.keys(blankPieceInventory)) {
    const value = maybeInventory?.[pieceID]
    const count = Number.isFinite(value) ? Number(value) : 0
    normalized[pieceID] = Math.max(0, Math.floor(count))
  }

  return normalized
}

const readCountValue = (row: Record<string, string>) =>
  row.Count ??
  row.count ??
  row.Quantity ??
  row.quantity ??
  row.Qty ??
  row.qty ??
  ''

const readCountCell = (row: Record<string, string>): number => {
  const parsed = Number.parseInt(`${readCountValue(row)}`, 10)
  return Number.isNaN(parsed) ? 0 : Math.max(0, parsed)
}

const readPieceIDCell = (row: Record<string, string>): string => {
  return `${row.ID ?? row.id ?? row.PieceID ?? row.pieceID ?? row['Piece ID'] ?? ''}`.trim()
}

const readTitleCell = (row: Record<string, string>): string =>
  `${row.Title ?? row.title ?? row.Name ?? row.name ?? ''}`.trim()

const isGlyphRow = (
  row: Record<string, string>,
  pieceID: string,
  label: string,
) =>
  isKnownGlyph(pieceID) ||
  isKnownGlyph(label) ||
  Object.values(row).some((cell) => /glyph/i.test(`${cell}`))

const MAX_SKIPPED_NAMES = 5

/** What was left out of an imported file, or '' when nothing was. */
export const describeSkippedInventoryRows = (
  skippedRows: SkippedInventoryRow[],
): string => {
  const glyphCount = skippedRows.filter((row) => row.isGlyph).length
  const others = skippedRows.filter((row) => !row.isGlyph)
  const names = others.slice(0, MAX_SKIPPED_NAMES).map((row) => row.label)
  const unnamed = others.length - names.length
  return [
    glyphCount
      ? `${glyphCount} glyph ${glyphCount === 1 ? 'row was' : 'rows were'} left out: Hexoscape inventories don't track glyphs.`
      : '',
    others.length
      ? `${others.length} ${others.length === 1 ? 'row was' : 'rows were'} not recognized and left out: ${names.join(', ')}${unnamed ? ` and ${unnamed} more` : ''}.`
      : '',
  ]
    .filter(Boolean)
    .join(' ')
}

export type InventoryImportResult = {
  severity: 'success' | 'warning' | 'error'
  message: string
}

/** The outcome to show beside the button that loaded the file. */
export const describeInventoryImport = (
  { importedRows, skippedRows }: ParsedPieceInventory,
  successMessage: string,
): InventoryImportResult => {
  const skipped = describeSkippedInventoryRows(skippedRows)
  const main =
    importedRows > 0 ? successMessage : 'No valid inventory rows found in file.'
  return {
    severity: importedRows > 0 && !skipped ? 'success' : 'warning',
    message: [main, skipped].filter(Boolean).join(' '),
  }
}

// Accept a few common header spellings so inventory files exported elsewhere can
// still be used as terrain constraints without manual cleanup.
export const parsePieceInventoryRows = (
  rows: Record<string, string>[],
): ParsedPieceInventory => {
  const nextInventory = { ...blankPieceInventory }
  const skippedRows: SkippedInventoryRow[] = []
  let importedRows = 0

  for (const row of rows) {
    const pieceID = readPieceIDCell(row)
    if (
      !pieceID ||
      !Object.prototype.hasOwnProperty.call(blankPieceInventory, pieceID)
    ) {
      const label = readTitleCell(row) || pieceID
      // A row that says 0 has nothing to lose, so it is not worth a notice.
      if (label && `${readCountValue(row)}`.trim() !== '0') {
        skippedRows.push({ label, isGlyph: isGlyphRow(row, pieceID, label) })
      }
      continue
    }

    nextInventory[pieceID] = readCountCell(row)
    importedRows += 1
  }

  return {
    inventory: nextInventory,
    importedRows,
    skippedRows,
  }
}

export const parsePieceInventoryFile = (
  file: File,
): Promise<ParsedPieceInventory> => {
  return new Promise((resolve, reject) => {
    parse<Record<string, string>>(file, {
      header: true,
      delimiter: '',
      skipEmptyLines: 'greedy',
      complete: (results) => {
        resolve(parsePieceInventoryRows(results.data))
      },
      error: (error) => {
        reject(error)
      },
    })
  })
}
