import { useState } from 'react'
import type { FieldProblem } from '../engine/worker'
import { fieldKind, labelOf, unwrap, type FieldSchema, type FormObject, type Table } from './data'
import { Control } from './Field'
import { emptyRow, isSpreadsheet, pasteCells } from './table'

const PAGE = 100

interface DataTableProps {
  table: Table
  fields: Record<string, FieldSchema>
  example: FormObject
  selected: number
  problems: Map<number, FieldProblem[]>
  onChange: (table: Table) => void
  onSelect: (row: number) => void
  onFix: (column: string) => void
  /** The columns the person added; the rest belong to the template. */
  extras: Record<string, string>
  onRename: (column: string, title: string) => void
  onRemoveColumn: (column: string) => void
  onAddColumn: () => void
  addImages: (files: File[]) => void
}

export function DataTable({ table, fields, example, selected, problems, onChange, onSelect, onFix, extras, onRename, onRemoveColumn, onAddColumn, addImages }: DataTableProps) {
  const [shown, setShown] = useState(PAGE)
  const { columns, rows } = table

  return (
    <>
      <div className="table">
        <table>
          <thead>
            <tr>
              <th><span className="hidden">Fila</span></th>
              {columns.map((column) => {
                const label = labelOf(column, fields[column])
                if (column in extras) {
                  return (
                    <th scope="col" key={column} className="extra">
                      <input aria-label="Nombre de la columna" value={extras[column]} onChange={event => onRename(column, event.target.value)} />
                      <button type="button" className="link" aria-label={`Quitar la columna ${label}`} onClick={() => onRemoveColumn(column)}>Quitar</button>
                    </th>
                  )
                }
                return (
                  <th scope="col" key={column}>
                    {label}
                    {columns.length > 1 && <button type="button" className="link" aria-label={`Usar ${label} igual en todas las filas`} title="Usar el mismo valor en todas las filas" onClick={() => onFix(column)}>Fijar</button>}
                  </th>
                )
              })}
              <th><span className="hidden">Quitar</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((row, rowIndex) => (
              <tr key={rowIndex} aria-current={rowIndex === selected || undefined} onFocus={() => onSelect(rowIndex)} onClick={() => onSelect(rowIndex)}>
                <th scope="row">{rowIndex + 1}</th>
                {columns.map((column, columnIndex) => {
                  const problem = problems.get(rowIndex)?.find(({ path }) => path === column)
                  return (
                    <td
                      key={column}
                      data-kind={fieldKind(unwrap(fields[column]).schema)}
                      data-error={problem ? '' : undefined}
                      onPaste={(event) => {
                        const text = event.clipboardData.getData('text')
                        if (!isSpreadsheet(text)) return
                        event.preventDefault()
                        onChange(pasteCells(table, text, rowIndex, columnIndex))
                      }}
                    >
                      <Control
                        label={`${labelOf(column, fields[column])}, fila ${rowIndex + 1}`}
                        schema={fields[column]}
                        value={row[column]}
                        placeholder={rowIndex === 0 && typeof example[column] === 'string' ? example[column] : ''}
                        onChange={value => onChange({ columns, rows: rows.with(rowIndex, { ...row, [column]: value as string }) })}
                        addImages={addImages}
                      />
                      {problem && <strong className="error">{problem.message}</strong>}
                    </td>
                  )
                })}
                <td>{rows.length > 1 && <button type="button" className="quiet" aria-label={`Quitar la fila ${rowIndex + 1}`} onClick={(event) => { event.stopPropagation(); onChange({ columns, rows: rows.toSpliced(rowIndex, 1) }) }}>×</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="actions">
        <button type="button" className="quiet" onClick={() => { onChange({ columns, rows: [...rows, emptyRow(columns)] }); onSelect(rows.length); setShown(Math.max(shown, rows.length + 1)) }}>+ Añadir fila</button>
        <button type="button" className="quiet" onClick={onAddColumn}>+ Añadir columna</button>
        {rows.length > shown && <button type="button" className="quiet" onClick={() => setShown(shown + PAGE)}>Ver más filas ({rows.length - shown} ocultas)</button>}
      </div>
    </>
  )
}
