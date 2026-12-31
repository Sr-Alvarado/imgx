import { useEffect, useMemo, useRef, useState } from 'react'
import { OUTPUT_FORMATS, type OutputFormat } from '../../../src/types'
import { describeError } from '../engine/messages'
import { EnginePool } from '../engine/pool'
import type { Job, TemplateDetails } from '../engine/worker'
import { fieldKind, unwrap, usedVariables, variable, type FormObject, type Table } from './data'
import { DataTable } from './DataTable'
import { Fields, type FieldTools } from './Field'
import { generate, type Picture, type Problem } from './generate'
import { Results } from './Results'
import { columnName, emptyRow } from './table'

interface Run {
  id: symbol
  total: number
  done: number
  isActive: boolean
  hasTable: boolean
  pictures: Array<{ picture: Picture; position: number }>
  problems: Problem[]
}

export function Editor({ template, getToken }: { template: string; getToken: () => Promise<string> }) {
  const [details, setDetails] = useState<TemplateDetails>()
  const [loadError, setLoadError] = useState<string>()
  const [form, setForm] = useState<FormObject>({})
  const [table, setTable] = useState<Table>({ columns: [], rows: [] })
  const [images, setImages] = useState<Map<string, File>>(new Map())
  const [format, setFormat] = useState<OutputFormat>('png')
  const [fileName, setFileName] = useState(`${template}-{{fila}}`)
  const [isFitted, setIsFitted] = useState(false)
  const [run, setRun] = useState<Run>()
  const pool = useRef<EnginePool>(null)
  const urls = useRef<string[]>([])
  const heading = useRef<HTMLHeadingElement>(null)

  const job = async (): Promise<Job> => ({ token: await getToken(), template, files: images })

  useEffect(() => {
    const engines = new EnginePool()
    pool.current = engines
    engines.run(async engine => engine.describe(await job())).then((answer) => {
      if ('failure' in answer) setLoadError(describeError(answer.failure))
      else setDetails(answer.result)
    })
    return () => {
      engines.close()
      urls.current.forEach(url => URL.revokeObjectURL(url))
    }
  }, [])

  useEffect(() => { heading.current?.scrollIntoView({ block: 'nearest' }) }, [details])

  const tools: FieldTools = {
    columns: table.columns,
    imageNames: [...images.keys()],
    addImages: files => setImages(previous => new Map([...previous, ...files.map(file => [file.name, file] as const)])),
    addColumn(path) {
      const column = columnName(path.split('.').map(part => /^\d+$/.test(part) ? String(Number(part) + 1) : part).join('_'))
      setTable(({ columns, rows }) => columns.includes(column)
        ? { columns, rows }
        : { columns: [...columns, column], rows: (rows.length ? rows : [{}]).map(row => ({ ...row, [column]: '' })) })
      return column
    },
    errorAt: path => run && !run.hasTable ? run.problems.flatMap(problem => problem.fields).find(field => field.path === path)?.message : undefined,
  }

  const loadTable = (loaded: Table) => {
    setTable(loaded)
    const fields = Object.entries(details!.schema.properties!).filter(([, field]) => !['object', 'list', 'tuple'].includes(fieldKind(unwrap(field).schema)))
    setForm(previous => ({
      ...previous,
      ...Object.fromEntries(fields.flatMap(([name]) => {
        const column = loaded.columns.find(candidate => candidate.toLowerCase() === name.toLowerCase())
        return column && !previous[name] ? [[name, variable(column)]] : []
      })),
    }))
  }

  const missing = useMemo(() => {
    const templateVariables = Object.values(details?.schema.properties ?? {}).flatMap(field => field.vars ?? [])
    return table.columns.length || !details?.isCarousel
      ? usedVariables(form).filter(name => name !== 'fila' && !table.columns.includes(name) && !templateVariables.includes(name))
      : []
  }, [details, form, table.columns])

  const start = async (rows: Table['rows']) => {
    urls.current.forEach(url => URL.revokeObjectURL(url))
    urls.current = []
    const id = Symbol()
    const change = (update: (current: Run) => Partial<Run>) => setRun(current => current?.id === id ? { ...current, ...update(current) } : current)
    setRun({ id, total: rows.length, done: 0, isActive: true, hasTable: table.columns.length > 0, pictures: [], problems: [] })
    await generate(pool.current!, {
      job, form, rows, format, fileName, isCarousel: details!.isCarousel, schema: details!.schema, fit: isFitted ? details!.textVariables : [],
    }, {
      onPicture: (picture, position) => {
        urls.current.push(picture.url)
        change(({ pictures }) => ({ pictures: [...pictures, { picture, position }].sort((a, b) => a.position - b.position) }))
      },
      onProblem: problem => change(({ problems }) => ({ problems: [...problems, problem].sort((a, b) => a.row - b.row) })),
      onDone: rows => change(({ done }) => ({ done: done + rows })),
    })
    change(() => ({ isActive: false }))
  }

  if (loadError) return <strong className="error" role="alert">{loadError}</strong>
  if (!details) return <p role="status">Cargando la plantilla…</p>

  const rows = table.columns.length ? table.rows : [emptyRow([])]
  return (
    <div className="editor">
      <datalist id="images">{tools.imageNames.map(name => <option key={name} value={name} />)}</datalist>
      <h1 ref={heading}>{template}</h1>
      <section>
        <h2>Campos</h2>
        <Fields schema={details.schema} value={form} onChange={setForm} tools={tools} />
      </section>
      <DataTable table={table} onChange={setTable} onLoad={loadTable} addImages={tools.addImages} imageCount={images.size} />
      <section>
        <h2>Generar</h2>
        {missing.length > 0 && <p className="notice">No hay columna para {missing.map(variable).join(', ')}: ese texto se dejará tal cual.</p>}
        <div className="actions">
          <label>Formato
            <select value={format} onChange={event => setFormat(event.target.value as OutputFormat)}>{OUTPUT_FORMATS.map(option => <option key={option} value={option}>{option.toUpperCase()}</option>)}</select>
          </label>
          <label className="grow">Nombre de los archivos<input value={fileName} onChange={event => setFileName(event.target.value)} /></label>
        </div>
        {details.textVariables.length > 0 && <label className="remove"><input type="checkbox" checked={isFitted} onChange={event => setIsFitted(event.target.checked)} /> Reducir la letra de los textos que no quepan en su caja</label>}
        {format === 'pdf' && <p>El PDF no dibuja sombras ni filtros.</p>}
        <div className="actions">
          <button type="button" disabled={run?.isActive || !rows.length} onClick={() => start(rows)}>{rows.length === 1 ? 'Generar' : `Generar ${rows.length} filas`}</button>
          {rows.length > 1 && <button type="button" className="quiet" disabled={run?.isActive} onClick={() => start(rows.slice(0, 1))}>Probar con la primera fila</button>}
          {run?.isActive && <button type="button" className="quiet" onClick={() => { pool.current!.cancel(); setRun({ ...run, id: Symbol(), isActive: false }) }}>Cancelar</button>}
        </div>
        {run && (
          <>
            <p role="status">{run.isActive ? `Generando: ${run.done} de ${run.total}` : `${run.pictures.length} ${run.pictures.length === 1 ? 'imagen lista' : 'imágenes listas'}`}</p>
            {run.isActive && <progress max={run.total} value={run.done} />}
            <Results pictures={run.pictures.map(({ picture }) => picture)} problems={run.problems} hasTable={run.hasTable} archiveName={template} />
          </>
        )}
      </section>
    </div>
  )
}
