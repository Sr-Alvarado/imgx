import Papa from 'papaparse'
import type { Row, Table } from './data'

export interface Sheet {
  header: string[]
  lines: string[][]
}

/** Accents, capitals and signs do not count when a column looks for its field. */
export const comparable = (text: string) => text.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase()

/** Excel saves CSV files in the Windows encoding, not in UTF-8. */
async function readText(file: File): Promise<string> {
  const bytes = await file.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

const parse = (text: string, delimiter = '') => Papa.parse<string[]>(text, { delimiter, skipEmptyLines: 'greedy' }).data

export async function readCsv(file: File): Promise<Sheet> {
  const [header = [], ...lines] = parse(await readText(file))
  return { header, lines }
}

export const toCsv = ({ columns, rows }: Table) => new Blob(['\uFEFF', Papa.unparse({ fields: columns, data: rows.map(row => columns.map(column => row[column])) })], { type: 'text/csv' })

export const emptyRow = (columns: string[]): Row => Object.fromEntries(columns.map(column => [column, '']))

export const isSpreadsheet = (text: string) => /[\t\n]/.test(text.trimEnd())

/** Cells copied from a spreadsheet fill the table from the chosen cell, and add the rows they need. */
export function pasteCells({ columns, rows }: Table, text: string, rowIndex: number, columnIndex: number): Table {
  const cells = parse(text, '\t')
  const filled = Array.from({ length: Math.max(rows.length, rowIndex + cells.length) }, (_, index) => ({ ...rows[index] ?? emptyRow(columns) }))
  cells.forEach((line, lineIndex) => line.forEach((cell, cellIndex) => {
    const column = columns[columnIndex + cellIndex]
    if (column) filled[rowIndex + lineIndex][column] = cell
  }))
  return { columns, rows: filled }
}
