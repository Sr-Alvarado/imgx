import { useState } from 'react'
import type { Table } from './data'
import { download } from './download'
import { emptyRow, isSpreadsheet, pasteCells, readCsv, toCsv } from './table'

const PAGE = 100

interface DataTableProps {
  table: Table
  onChange: (table: Table) => void
  onLoad: (table: Table) => void
  addImages: (files: File[]) => void
  imageCount: number
}

export function DataTable({ table, onChange, onLoad, addImages, imageCount }: DataTableProps) {
  const [shown, setShown] = useState(PAGE)
  const { columns, rows } = table

  return (
    <section>
      <h2>Variables</h2>
      <p>Cada fila crea una imagen y cada columna es una variable. Pulsa «Variable» en un campo o carga un CSV, y usa <code>{'{{columna}}'}</code> dentro de cualquier texto.</p>
      <div className="actions">
        <label className="button">
          Cargar CSV
          <input type="file" accept=".csv,.tsv,.txt,text/csv" onChange={async (event) => {
            const [file] = event.target.files!
            event.target.value = ''
            if (file) onLoad(await readCsv(file))
          }} />
        </label>
        <label className="button quiet">
          Subir imágenes{imageCount > 0 && ` (${imageCount})`}
          <input type="file" multiple accept="image/*,application/pdf" onChange={(event) => { addImages([...event.target.files!]); event.target.value = '' }} />
        </label>
        {columns.length > 0 && <button type="button" className="quiet" onClick={() => download(toCsv(table), 'datos.csv')}>Descargar CSV</button>}
        {columns.length > 0 && <button type="button" className="quiet" onClick={() => onChange({ columns: [], rows: [] })}>Vaciar</button>}
      </div>
      {columns.length > 0 && (
        <>
          <div className="table">
            <table>
              <thead>
                <tr>
                  <th scope="col">fila</th>
                  {columns.map(column => (
                    <th scope="col" key={column}>
                      {column}
                      <button type="button" className="quiet" aria-label={`Quitar la columna ${column}`} onClick={() => onChange({ columns: columns.filter(name => name !== column), rows: rows.map(({ [column]: _, ...row }) => row) })}>×</button>
                    </th>
                  ))}
                  <th><span className="hidden">Quitar</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, shown).map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    <th scope="row">{rowIndex + 1}</th>
                    {columns.map((column, columnIndex) => (
                      <td key={column}>
                        <input
                          aria-label={`${column}, fila ${rowIndex + 1}`}
                          value={row[column]}
                          onChange={event => onChange({ columns, rows: rows.with(rowIndex, { ...row, [column]: event.target.value }) })}
                          onPaste={(event) => {
                            const text = event.clipboardData.getData('text')
                            if (!isSpreadsheet(text)) return
                            event.preventDefault()
                            onChange(pasteCells(table, text, rowIndex, columnIndex))
                          }}
                        />
                      </td>
                    ))}
                    <td><button type="button" className="quiet" aria-label={`Quitar la fila ${rowIndex + 1}`} onClick={() => onChange({ columns, rows: rows.toSpliced(rowIndex, 1) })}>×</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="actions">
            <button type="button" className="quiet" onClick={() => onChange({ columns, rows: [...rows, emptyRow(columns)] })}>+ Añadir fila</button>
            {rows.length > shown && <button type="button" className="quiet" onClick={() => setShown(shown + PAGE)}>Ver más filas ({rows.length - shown} ocultas)</button>}
          </div>
          <p>Puedes pegar celdas copiadas de Excel o Google Sheets. En una columna de imágenes, escribe un enlace o el nombre de una imagen subida.</p>
        </>
      )}
    </section>
  )
}
