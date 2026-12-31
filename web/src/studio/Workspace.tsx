import { downloadZip } from 'client-zip'
import { useEffect, useRef, useState } from 'react'
import type { OutputFormat } from '../../../src/types'
import type { TemplateSummary } from '../api'
import type { EnginePool } from '../engine/pool'
import type { FieldProblem, Job, TemplateDetails } from '../engine/worker'
import { buildData, fieldKind, isEmpty, isLeaf, toForm, labelOf, unwrap, type FieldSchema, type FormObject, type Row, type Table } from './data'
import { DataTable } from './DataTable'
import { download } from './download'
import { fieldsOf } from './Field'
import { describeFailure, FORMAT_NAMES, generate } from './generate'
import { AS_VARIABLE, matchColumns, Matching, type Matches } from './Matching'
import { Preview } from './Preview'
import { fillVariables, readCsv, toCsv, variablesIn, type Sheet } from './table'

const CHECK_PAUSE_MS = 250
const ROW_KINDS = ['text', 'number', 'image']
const STYLE_KINDS = ['color', 'enum', 'boolean']

interface WorkspaceProps {
  template: TemplateSummary
  pool: EnginePool
  getToken: () => Promise<string>
}

interface Run {
  isActive: boolean
  done: number
  total: number
  problems: Array<{ row: number; problem: string }>
}

const filled = (form: FormObject) => Object.fromEntries(Object.entries(form).filter(([, value]) => !isEmpty(value)))
const kindOf = (field: FieldSchema) => fieldKind(unwrap(field).schema)

export function Workspace(props: WorkspaceProps) {
  const { template, pool, getToken } = props
  const [details, setDetails] = useState<TemplateDetails>()
  const [error, setError] = useState<string>()

  useEffect(() => {
    pool.run(async engine => engine.describe({ token: await getToken(), template: template.name, files: new Map() })).then((answer) => {
      if ('failure' in answer) setError(describeFailure(answer.failure))
      else setDetails(answer.result)
    })
    return () => pool.cancel()
  }, [])

  if (details) return <Editor {...props} details={details} />
  return <main>{error ? <strong className="error" role="alert">{error}</strong> : <p role="status">Abriendo {template.title}…</p>}</main>
}

function Editor({ template, pool, getToken, details: { schema, example: exampleData, isCarousel, textVariables } }: WorkspaceProps & { details: TemplateDetails }) {
  const fields = schema.properties!
  const required = schema.required ?? []
  const names = Object.keys(fields)
  const [example] = useState(() => toForm(schema, exampleData) as FormObject)
  const isTable = !isCarousel && !required.some(name => ['list', 'tuple'].includes(kindOf(fields[name])))

  const [table, setTable] = useState<Table>(() => ({
    columns: isTable ? names.filter(name => isLeaf(fields[name]) && (required.includes(name) || (!isEmpty(example[name]) && ROW_KINDS.includes(kindOf(fields[name]))))) : [],
    rows: [{}],
  }))
  const [extras, setExtras] = useState<Record<string, string>>({})
  const [fileName, setFileName] = useState('')
  const [design, setDesign] = useState<FormObject>(() => isTable ? Object.fromEntries(Object.entries(example).filter(([name]) => STYLE_KINDS.includes(kindOf(fields[name])))) : example)
  const [images, setImages] = useState<Map<string, File>>(new Map())
  const [sheet, setSheet] = useState<Sheet>()
  const [chosenRow, setChosenRow] = useState(0)
  const [format, setFormat] = useState<OutputFormat>('png')
  const [isFitted, setIsFitted] = useState(false)
  const [problems, setProblems] = useState<Map<number, FieldProblem[]>>(new Map())
  const [run, setRun] = useState<Run>()
  const currentRun = useRef<symbol>(undefined)

  const { columns, rows } = table
  const columnFields: Record<string, FieldSchema> = { ...fields, ...Object.fromEntries(Object.entries(extras).map(([key, title]) => [key, { type: 'string', title }])) }
  const titleOf = (column: string) => labelOf(column, columnFields[column])
  const selected = Math.min(chosenRow, rows.length - 1)
  const fit = isFitted ? textVariables : []
  const job = async (): Promise<Job> => ({ token: await getToken(), template: template.name, files: images })
  const addImages = (files: File[]) => setImages(previous => new Map([...previous, ...files.map(file => [file.name, file] as const)]))
  const valuesOf = (row: Row, index: number): Array<[string, string]> => [['fila', String(index + 1)], ...columns.flatMap((column): Array<[string, string]> => [[column, row[column] ?? ''], [titleOf(column), row[column] ?? '']])]
  const dataOf = (row: Row, index: number) => buildData(schema, isTable ? fillVariables({ ...design, ...row }, valuesOf(row, index)) : design)
  const used = rows.flatMap((row, index) => !isTable || !isEmpty(row) ? [{ index, row, data: dataOf(row, index) }] : [])

  const check = async () => {
    const answer = await pool.run(async engine => engine.check(await job(), used.map(({ data }) => data)))
    const unknown = (data: Record<string, unknown>) => !isTable ? [] : Object.entries(data).flatMap(([path, value]) =>
      variablesIn(value).slice(0, 1).map(name => ({ path, message: `No hay una columna «${name}»` })))
    return new Map('result' in answer ? used.map(({ index, data }, position): [number, FieldProblem[]] => [index, [...answer.result[position], ...unknown(data)]]).filter(([, found]) => found.length) : [])
  }

  const usedKey = JSON.stringify(used)
  useEffect(() => {
    let isCurrent = true
    const timer = setTimeout(async () => {
      const found = await check()
      if (isCurrent) setProblems(found)
    }, CHECK_PAUSE_MS)
    return () => {
      isCurrent = false
      clearTimeout(timer)
    }
  }, [usedKey])

  const isExample = isTable && isEmpty(rows[selected])
  const shownForm = isTable
    ? { ...(isExample ? example : Object.fromEntries(required.map(name => [name, example[name]]))), ...filled(design), ...filled(rows[selected]) }
    : design

  const vary = (name: string) => {
    const value = (design[name] ?? '') as string
    setTable({ columns: [...names, ...Object.keys(extras)].filter(field => field === name || columns.includes(field)), rows: rows.map(row => isEmpty(row) ? row : { ...row, [name]: value }) })
    setDesign({ ...design, [name]: undefined })
  }
  const removeColumn = (key: string) => {
    setExtras(({ [key]: _, ...others }) => others)
    setTable({ columns: columns.filter(column => column !== key), rows: rows.map(({ [key]: _, ...row }) => row) })
  }
  const fix = (name: string) => {
    setDesign({ ...design, [name]: rows[selected][name] })
    removeColumn(name)
  }
  const addColumn = () => {
    const key = crypto.randomUUID()
    setExtras({ ...extras, [key]: `columna ${Object.keys(extras).length + 1}` })
    setTable({ columns: [...columns, key], rows })
  }
  const useSheet = ({ header, lines }: Sheet, matches: Matches) => {
    const keys = matches.map(match => match === AS_VARIABLE ? crypto.randomUUID() : match)
    const added = Object.fromEntries(keys.flatMap((key, index) => matches[index] === AS_VARIABLE ? [[key, header[index] || `columna ${index + 1}`]] : []))
    setExtras(added)
    setTable({
      columns: [...names.filter(name => columns.includes(name) || matches.includes(name)), ...Object.keys(added)],
      rows: lines.map(cells => Object.fromEntries(keys.flatMap((key, index) => key ? [[key, cells[index] ?? '']] : []))),
    })
    setDesign(Object.fromEntries(Object.entries(design).filter(([name]) => !matches.includes(name))))
    setChosenRow(0)
    setSheet(undefined)
  }
  const openSheet = (loaded: Sheet) => {
    const matches = matchColumns(loaded, fields)
    if (loaded.lines.length && !matches.includes(AS_VARIABLE)) useSheet(loaded, matches)
    else setSheet(loaded)
  }

  const nameOf = (row: Row, index: number) => {
    const chosen = fillVariables(fileName, valuesOf(row, index)).trim()
    if (chosen) return chosen
    const column = columns.find(name => kindOf(columnFields[name]) === 'text' && row[name]?.trim())
    return column ? row[column] : rows.length > 1 ? `${template.name} ${index + 1}` : template.name
  }
  const unknownInName = variablesIn(fillVariables(fileName, valuesOf({}, 0)))
  const start = async () => {
    const id = Symbol()
    currentRun.current = id
    setRun({ isActive: true, done: 0, total: used.length, problems: [] })
    const found = await check()
    if (currentRun.current !== id) return
    setProblems(found)
    const items = used.filter(({ index }) => !found.has(index)).map(({ index, row, data }) => ({ row: index + 1, name: nameOf(row, index), data }))
    setRun({ isActive: true, done: 0, total: items.length, problems: [] })
    const { files, problems: failed } = await generate(pool, {
      job, isCarousel, items, format, fit,
      onDone: () => setRun(current => currentRun.current === id && current ? { ...current, done: current.done + 1 } : current),
    })
    if (currentRun.current !== id) return
    if (files.length === 1) download(files[0].input, files[0].name)
    if (files.length > 1) download(await downloadZip(files).blob(), `${template.name}.zip`)
    setRun({ isActive: false, done: files.length, total: items.length, problems: failed })
  }
  const cancel = () => {
    currentRun.current = undefined
    pool.cancel()
    setRun(undefined)
  }

  const ready = used.filter(({ index }) => !problems.has(index)).length
  const designProblems = [...problems.values()].flat().filter(({ path }) => !columns.includes(path))
  const tools = {
    addImages,
    errorAt: (path: string) => designProblems.find(problem => problem.path === path)?.message,
    onVary: isTable ? vary : undefined,
  }
  const designNames = names.filter(name => !columns.includes(name))
  const main = designNames.filter(name => !isTable ? required.includes(name) || !isEmpty(example[name]) : required.includes(name))
  const more = designNames.filter(name => !main.includes(name))
  const render = (shown: string[]) => <div className="fields">{fieldsOf(schema, '', design, setDesign, tools, shown)}</div>

  return (
    <main className="workspace">
      <div className="bar">
        <a href="#">‹ Plantillas</a>
        <h1>{template.title}</h1>
        {run?.isActive
          ? (
              <div className="output">
                <span role="status">Dibujando {run.done} de {run.total}</span>
                <progress max={run.total || 1} value={run.done} />
                <button type="button" className="quiet" onClick={cancel}>Cancelar</button>
              </div>
            )
          : (
              <div className="output">
                {problems.size > 0 && isTable && <span className="error" role="status">{problems.size === 1 ? '1 fila por corregir' : `${problems.size} filas por corregir`}</span>}
                <select aria-label="Formato" value={format} title={format === 'pdf' ? 'El PDF no dibuja sombras ni filtros' : undefined} onChange={event => setFormat(event.target.value as OutputFormat)}>{FORMAT_NAMES.map(option => <option key={option} value={option}>{option.toUpperCase()}</option>)}</select>
                <button type="button" disabled={!ready || unknownInName.length > 0} onClick={start}>{isCarousel ? 'Descargar carrusel' : ready > 1 ? `Descargar ${ready} imágenes` : 'Descargar imagen'}</button>
              </div>
            )}
      </div>

      <div className="data">
        {run && !run.isActive && run.problems.length > 0 && (
          <div className="problems" role="alert">
            <strong>{run.problems.length === 1 ? 'Una imagen no se pudo dibujar' : `${run.problems.length} imágenes no se pudieron dibujar`}</strong>
            <ul>{run.problems.map(({ row, problem }, index) => <li key={index}>{isTable && <button type="button" className="link" onClick={() => setChosenRow(row - 1)}>Fila {row}</button>} {problem}</li>)}</ul>
          </div>
        )}
        {sheet
          ? <Matching sheet={sheet} fields={fields} required={required} onApply={matches => useSheet(sheet, matches)} onCancel={() => setSheet(undefined)} />
          : isTable && (
            <section>
              <div className="heading">
                <h2>Datos</h2>
                <p>Cada fila es una imagen. También puedes pegar celdas de Excel.</p>
                <div className="actions">
                  <label className="button quiet">
                    Cargar CSV
                    <input type="file" accept=".csv,.tsv,.txt,text/csv" onChange={async (event) => {
                      const [file] = event.target.files!
                      event.target.value = ''
                      if (file) openSheet(await readCsv(file))
                    }} />
                  </label>
                  {columns.some(name => kindOf(columnFields[name]) === 'image') && (
                    <label className="button quiet">
                      Subir imágenes{images.size > 0 && ` (${images.size})`}
                      <input type="file" multiple accept="image/*,application/pdf" onChange={(event) => { addImages([...event.target.files!]); event.target.value = '' }} />
                    </label>
                  )}
                  <button type="button" className="quiet" onClick={() => download(toCsv(table, columns.map(titleOf)), `${template.name}.csv`)}>Descargar CSV</button>
                </div>
              </div>
              <DataTable table={table} fields={columnFields} extras={extras} onRename={(key, title) => setExtras({ ...extras, [key]: title })} onRemoveColumn={removeColumn} onAddColumn={addColumn} example={example} selected={selected} problems={problems} onChange={setTable} onSelect={setChosenRow} onFix={fix} addImages={addImages} />
              {columns.length > 0 && <p className="hint">Para usar una columna dentro de un texto, escribe su nombre entre llaves: <code>{`Hola {{${titleOf(columns.at(-1)!)}}}`}</code></p>}
            </section>
          )}
        {(designNames.length > 0 || textVariables.length > 0) && (
          <section>
            <div className="heading">
              <h2>{isTable ? 'Diseño' : 'Datos'}</h2>
              {isTable ? <p>Igual en todas las imágenes.</p> : <button type="button" className="quiet" onClick={() => setDesign({})}>Vaciar</button>}
            </div>
            {main.length > 0 && render(main)}
            {textVariables.length > 0 && <label className="check"><input type="checkbox" checked={isFitted} onChange={event => setIsFitted(event.target.checked)} /> Reducir la letra de los textos que no quepan</label>}
            {more.length > 0 && <details open={isTable && !main.length && more.length <= 6}><summary>{main.length ? 'Más opciones' : 'Opciones'} ({more.length})</summary>{render(more)}</details>}
          </section>
        )}
        <details>
          <summary>Nombre de los archivos</summary>
          <input aria-label="Nombre de los archivos" value={fileName} placeholder={isTable ? 'El primer texto de cada fila' : template.name} onChange={event => setFileName(event.target.value)} />
          {unknownInName.length > 0 && <strong className="error">No hay una columna «{unknownInName[0]}»</strong>}
          {columns.length > 0 && <small>Puedes usar columnas: <code>{`{{fila}} - {{${titleOf(columns[0])}}}`}</code></small>}
        </details>
      </div>

      <Preview
        pool={pool}
        job={job}
        data={buildData(schema, isTable ? fillVariables(shownForm, valuesOf(rows[selected], selected)) : shownForm)}
        images={[...images].map(([name, { size, lastModified }]) => `${name} ${size} ${lastModified}`)}
        fit={fit}
        isCarousel={isCarousel}
        isExample={isExample}
        row={selected}
        rowCount={rows.length}
        onRow={setChosenRow}
      />
    </main>
  )
}
