import { useId, type ReactNode } from 'react'
import { fieldKind, unwrap, variable, type FieldSchema, type FormObject, type FormValue } from './data'

export interface FieldTools {
  columns: string[]
  imageNames: string[]
  addColumn: (path: string) => string
  addImages: (files: File[]) => void
  errorAt: (path: string) => string | undefined
}

interface FieldProps {
  name: string
  path: string
  schema: FieldSchema
  isRequired: boolean
  value: FormValue
  onChange: (value: FormValue) => void
  tools: FieldTools
}

const VARIABLE = /^\{\{[^}]*\}\}$/

function Leaf({ path, schema, value, onChange, tools, id }: Omit<FieldProps, 'name' | 'isRequired'> & { id: string }) {
  const kind = fieldKind(schema)
  const text = (value ?? '') as string
  const fallback = schema.default == null ? '' : typeof schema.default === 'object' ? JSON.stringify(schema.default) : String(schema.default)
  const isVariable = VARIABLE.test(text)
  const input = (extra?: { list?: string; inputMode?: 'decimal' }) => (
    <input id={id} value={text} placeholder={fallback} onChange={event => onChange(event.target.value)} className={isVariable ? 'variable' : undefined} {...extra} />
  )
  const choices: Array<[string, string]> = kind === 'boolean' ? [['true', 'Sí'], ['false', 'No']] : (schema.enum ?? []).map(option => [option, option])

  let control: ReactNode
  if (kind === 'text' || kind === 'json') {
    control = <textarea id={id} rows={1} value={text} placeholder={fallback} onChange={event => onChange(event.target.value)} className={isVariable ? 'variable' : undefined} />
  } else if (kind === 'number') {
    control = input({ inputMode: 'decimal' })
  } else if (kind === 'color') {
    const color = [text, fallback].find(candidate => /^#[\da-f]{6}$/i.test(candidate)) ?? '#000000'
    control = <><input type="color" aria-label={`Elegir color de ${path}`} value={color} onChange={event => onChange(event.target.value)} />{input()}</>
  } else if (kind === 'image') {
    control = (
      <>
        {input({ list: 'images' })}
        <label className="button quiet">
          Subir
          <input
            type="file"
            accept="image/*,application/pdf"
            aria-label={`Subir imagen de ${path}`}
            onChange={(event) => {
              const files = [...event.target.files!]
              event.target.value = ''
              if (!files.length) return
              tools.addImages(files)
              onChange(files[0].name)
            }}
          />
        </label>
      </>
    )
  } else {
    control = (
      <select id={id} value={text} onChange={event => onChange(event.target.value)} className={isVariable ? 'variable' : undefined}>
        <option value="">{fallback ? `Por defecto (${choices.find(([option]) => option === fallback)?.[1] ?? fallback})` : 'Sin elegir'}</option>
        {choices.map(([option, label]) => <option key={option} value={option}>{label}</option>)}
        {tools.columns.length > 0 && <optgroup label="Variables">{tools.columns.map(column => <option key={column}>{variable(column)}</option>)}</optgroup>}
      </select>
    )
  }
  return (
    <div className="control">
      {control}
      <button
        type="button"
        className="quiet"
        aria-pressed={isVariable}
        title={isVariable ? 'Volver a un valor fijo' : 'Cada fila de la tabla tendrá su propio valor'}
        onClick={() => onChange(isVariable ? '' : variable(tools.addColumn(path)))}
      >
        Variable
      </button>
    </div>
  )
}

export function Field({ name, path, schema: field, isRequired, value, onChange, tools }: FieldProps) {
  const id = useId()
  const { schema, nullable } = unwrap(field)
  const kind = fieldKind(schema)
  const error = tools.errorAt(path)
  const isGroup = kind === 'object' || kind === 'list' || kind === 'tuple'
  const entries = (value ?? []) as FormValue[]
  const replaceAt = (index: number, entry: FormValue) => onChange(Object.assign([...entries], { [index]: entry }))

  const title = <>{name}{isRequired && <span className="required" title="Obligatorio"> *</span>}</>
  const body = value === null ? null : (
    <>
      {kind === 'object' && <Fields schema={schema} path={path} value={(value ?? {}) as FormObject} onChange={onChange} tools={tools} />}
      {kind === 'tuple' && schema.prefixItems!.map((item, index) => (
        <Field key={index} name={String(index + 1)} path={`${path}.${index}`} schema={item} isRequired value={entries[index]} onChange={entry => replaceAt(index, entry)} tools={tools} />
      ))}
      {kind === 'list' && (
        <>
          {entries.map((entry, index) => (
            <div className="entry" key={index}>
              <Field name={String(index + 1)} path={`${path}.${index}`} schema={unwrap(schema.items as FieldSchema).schema} isRequired={false} value={entry} onChange={changed => replaceAt(index, changed)} tools={tools} />
              <button type="button" className="quiet" aria-label={`Quitar ${name} ${index + 1}`} onClick={() => onChange(entries.filter((_, position) => position !== index))}>×</button>
            </div>
          ))}
          {entries.length < (schema.maxItems ?? Infinity) && <button type="button" className="quiet" onClick={() => onChange([...entries, undefined])}>+ Añadir</button>}
        </>
      )}
      {!isGroup && <Leaf id={id} path={path} schema={schema} value={value} onChange={onChange} tools={tools} />}
    </>
  )
  const notes = (
    <>
      {field.description && <small>{field.description}</small>}
      {nullable && <label className="remove"><input type="checkbox" checked={value === null} onChange={event => onChange(event.target.checked ? null : undefined)} /> Quitar de la imagen</label>}
      {error && <strong className="error" role="alert">{error}</strong>}
    </>
  )
  return isGroup
    ? <fieldset><legend>{title}</legend>{body}{notes}</fieldset>
    : <div className="field"><label htmlFor={id}>{title}</label>{body}{notes}</div>
}

export function Fields({ schema, path = '', value, onChange, tools }: { schema: FieldSchema; path?: string; value: FormObject; onChange: (value: FormObject) => void; tools: FieldTools }) {
  const names = Object.keys(schema.properties!)
  const isRequired = (name: string) => schema.required?.includes(name) ?? false
  const render = (shown: string[]) => shown.map(name => (
    <Field
      key={name}
      name={name}
      path={path ? `${path}.${name}` : name}
      schema={schema.properties![name]}
      isRequired={isRequired(name)}
      value={value[name]}
      onChange={changed => onChange({ ...value, [name]: changed })}
      tools={tools}
    />
  ))
  const required = names.filter(isRequired)
  const optional = names.filter(name => !isRequired(name))
  if (path || !required.length || !optional.length) return <div className="fields">{render(names)}</div>
  return (
    <>
      <div className="fields">{render(required)}</div>
      <details><summary>Campos opcionales ({optional.length})</summary><div className="fields">{render(optional)}</div></details>
    </>
  )
}
