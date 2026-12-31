import Papa from 'papaparse'
import type { Row, Table } from './data'

export const columnName = (text: string) => text.trim().replace(/[^\p{L}\p{N}_]+/gu, '_').replace(/^_+|_+$/g, '')

/** Excel saves CSV files in the Windows encoding, not in UTF-8. */
async function readText(file: File): Promise<string> {
  const bytes = await file.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

function toTable([header = [], ...body]: string[][]): Table {
  const columns: string[] = []
  for (const [index, text] of header.entries()) {
    const name = columnName(text) || `columna_${index + 1}`
    columns.push(columns.includes(name) ? `${name}_${index + 1}` : name)
  }
  return { columns, rows: body.map(cells => Object.fromEntries(columns.map((column, index) => [column, cells[index] ?? '']))) }
}

const parse = (text: string, delimiter = '') => Papa.parse<string[]>(text, { delimiter, skipEmptyLines: 'greedy' }).data

export const readCsv = async (file: File): Promise<Table> => toTable(parse(await readText(file)))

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
