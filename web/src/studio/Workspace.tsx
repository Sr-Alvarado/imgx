import { downloadZip } from 'client-zip'
import { useEffect, useRef, useState } from 'react'
import type { OutputFormat } from '../../../src/types'
import type { TemplateSummary } from '../api'
import type { EnginePool } from '../engine/pool'
import type { FieldProblem, Job, TemplateDetails } from '../engine/worker'
import { buildData, fieldKind, isEmpty, isLeaf, toForm, unwrap, type FormObject, type Row, type Table } from './data'
import { DataTable } from './DataTable'
import { download } from './download'
import { fieldsOf } from './Field'
import { describeFailure, FORMAT_NAMES, generate } from './generate'
import { matchColumns, Matching, type Matches } from './Matching'
import { Preview } from './Preview'
import { readCsv, toCsv, type Sheet } from './table'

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
const kindOf = (field: Parameters<typeof unwrap>[0]) => fieldKind(unwrap(field).schema)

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
  const selected = Math.min(chosenRow, rows.length - 1)
  const fit = isFitted ? textVariables : []
  const job = async (): Promise<Job> => ({ token: await getToken(), template: template.name, files: images })
  const addImages = (files: File[]) => setImages(previous => new Map([...previous, ...files.map(file => [file.name, file] as const)]))
  const dataOf = (row: Row) => buildData(schema, { ...design, ...row })
  const used = rows.flatMap((row, index) => !isTable || !isEmpty(row) ? [{ index, row, data: dataOf(row) }] : [])

  const check = async () => {
    const answer = await pool.run(async engine => engine.check(await job(), used.map(({ data }) => data)))
    return new Map('result' in answer ? used.map(({ index }, position) => [index, answer.result[position]] as const).filter(([, found]) => found.length) : [])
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
    setTable({ columns: names.filter(field => field === name || columns.includes(field)), rows: rows.map(row => isEmpty(row) ? row : { ...row, [name]: value }) })
    setDesign({ ...design, [name]: undefined })
  }
  const fix = (name: string) => {
    setDesign({ ...design, [name]: rows[selected][name] })
    setTable({ columns: columns.filter(column => column !== name), rows: rows.map(({ [name]: _, ...row }) => row) })
  }
  const useSheet = ({ lines }: Sheet, matches: Matches) => {
    setTable({
      columns: names.filter(name => columns.includes(name) || matches.includes(name)),
      rows: lines.map(cells => Object.fromEntries(matches.flatMap((name, index) => name ? [[name, cells[index] ?? '']] : []))),
    })
    setDesign(Object.fromEntries(Object.entries(design).filter(([name]) => !matches.includes(name))))
    setChosenRow(0)
    setSheet(undefined)
  }
  const openSheet = (loaded: Sheet) => {
    const matches = matchColumns(loaded, fields)
    if (loaded.lines.length && matches.every(Boolean)) useSheet(loaded, matches)
    else setSheet(loaded)
  }

  const nameOf = (row: Row, index: number) => {
    const column = columns.find(name => kindOf(fields[name]) === 'text' && row[name]?.trim())
    return column ? row[column] : rows.length > 1 ? `${template.name} ${index + 1}` : template.name
  }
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
                <button type="button" disabled={!ready} onClick={start}>{isCarousel ? 'Descargar carrusel' : ready > 1 ? `Descargar ${ready} imágenes` : 'Descargar imagen'}</button>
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
                  {columns.some(name => kindOf(fields[name]) === 'image') && (
                    <label className="button quiet">
                      Subir imágenes{images.size > 0 && ` (${images.size})`}
                      <input type="file" multiple accept="image/*,application/pdf" onChange={(event) => { addImages([...event.target.files!]); event.target.value = '' }} />
                    </label>
                  )}
                  <button type="button" className="quiet" onClick={() => download(toCsv(table), `${template.name}.csv`)}>Descargar CSV</button>
                </div>
              </div>
              <DataTable table={table} fields={fields} example={example} selected={selected} problems={problems} onChange={setTable} onSelect={setChosenRow} onFix={fix} addImages={addImages} />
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
      </div>

      <Preview
        pool={pool}
        job={job}
        data={buildData(schema, shownForm)}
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
