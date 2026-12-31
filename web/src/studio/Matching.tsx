import { useState } from 'react'
import { isLeaf, labelOf, type FieldSchema } from './data'
import { comparable, type Sheet } from './table'

/** For each column of the file, the field it fills, or an empty text. */
export type Matches = string[]

export function matchColumns({ header }: Sheet, fields: Record<string, FieldSchema>): Matches {
  const free = Object.entries(fields).filter(([, field]) => isLeaf(field))
  return header.map((column) => {
    const index = free.findIndex(([name, field]) => [name, labelOf(name, field)].some(text => comparable(text) === comparable(column)))
    return index < 0 ? '' : free.splice(index, 1)[0][0]
  })
}

interface MatchingProps {
  sheet: Sheet
  fields: Record<string, FieldSchema>
  required: string[]
  onApply: (matches: Matches) => void
  onCancel: () => void
}

export function Matching({ sheet, fields, required, onApply, onCancel }: MatchingProps) {
  const [matches, setMatches] = useState(() => matchColumns(sheet, fields))
  const missing = required.filter(name => isLeaf(fields[name]) && !matches.includes(name))

  return (
    <section className="matching" aria-labelledby="matching-title">
      <h2 id="matching-title">¿Qué es cada columna de tu archivo?</h2>
      <ul>
        {sheet.header.map((column, index) => (
          <li key={index}>
            <label htmlFor={`column-${index}`}><b>{column || `Columna ${index + 1}`}</b><small>{sheet.lines[0]?.[index]}</small></label>
            <select id={`column-${index}`} value={matches[index]} onChange={event => setMatches(matches.with(index, event.target.value))}>
              <option value="">No usar</option>
              {Object.entries(fields).filter(([name, field]) => isLeaf(field) && (name === matches[index] || !matches.includes(name))).map(([name, field]) => <option key={name} value={name}>{labelOf(name, field)}</option>)}
            </select>
          </li>
        ))}
      </ul>
      {missing.length > 0 && <p>Falta en tu archivo: {missing.map(name => labelOf(name, fields[name])).join(', ')}. Podrás escribirlo después.</p>}
      <div className="actions">
        <button type="button" disabled={!matches.some(Boolean)} onClick={() => onApply(matches)}>Usar {sheet.lines.length} {sheet.lines.length === 1 ? 'fila' : 'filas'}</button>
        <button type="button" className="quiet" onClick={onCancel}>Cancelar</button>
      </div>
    </section>
  )
}
