import { useId, type ReactNode } from 'react'
import { fieldKind, isLeaf, labelOf, unwrap, type FieldSchema, type FormObject, type FormValue } from './data'
import { isPack, packOf, type ImagePack } from './pack'

const HEX = /^#[\da-f]{6}$/i

interface ControlProps {
  id?: string
  label: string
  schema: FieldSchema
  value: FormValue
  placeholder?: string
  onChange: (value: FormValue) => void
  /** Returns the name each image gets. */
  addImages: (files: File[]) => string[]
}

export function PackControl({ id, label, pack, onChange }: { id?: string; label: string; pack: ImagePack; onChange: (value: FormValue) => void }) {
  return (
    <span className="control">
      <select id={id} aria-label={id ? undefined : `Reparto de ${label}`} title={pack.pack.join('\n')} value={pack.isRandom ? 'random' : 'order'} onChange={event => onChange(packOf(pack.pack, event.target.value === 'random'))}>
        <option value="random">{pack.pack.length} imágenes, al azar</option>
        <option value="order">{pack.pack.length} imágenes, en orden</option>
      </select>
      {pack.isRandom && <button type="button" className="quiet" aria-label={`Mezclar ${label}`} onClick={() => onChange(packOf(pack.pack, true))}>Mezclar</button>}
      <button type="button" className="quiet" aria-label={`Quitar las imágenes de ${label}`} onClick={() => onChange(undefined)}>×</button>
    </span>
  )
}

export function Control({ id, label, schema: field, value, placeholder, onChange, addImages }: ControlProps) {
  if (isPack(value)) return <PackControl id={id} label={label} pack={value} onChange={onChange} />
  const { schema } = unwrap(field)
  const kind = fieldKind(schema)
  const text = (value ?? '') as string
  const fallback = schema.default == null ? '' : typeof schema.default === 'object' ? JSON.stringify(schema.default) : String(schema.default)
  const shared = { id, 'aria-label': id ? undefined : label, value: text }
  const hint = placeholder || fallback

  if (kind === 'enum' || kind === 'boolean') {
    const choices = kind === 'boolean' ? [['true', 'Sí'], ['false', 'No']] : (schema.enum as string[]).map(option => [option, schema.labels?.[option] ?? option])
    const usual = choices.find(([option]) => option === fallback)?.[1]
    return (
      <select {...shared} onChange={event => onChange(event.target.value)}>
        <option value="">{usual ?? 'Sin elegir'}</option>
        {choices.filter(([option]) => option !== fallback).map(([option, name]) => <option key={option} value={option}>{name}</option>)}
      </select>
    )
  }
  if (kind === 'color') {
    return (
      <span className="control">
        <input type="color" aria-label={`Elegir ${label}`} value={[text, hint].find(color => HEX.test(color)) ?? '#000000'} onChange={event => onChange(event.target.value)} />
        <input {...shared} placeholder={hint} onChange={event => onChange(event.target.value)} />
      </span>
    )
  }
  if (kind === 'image') {
    return (
      <span className="control">
        <input {...shared} placeholder={placeholder || 'Enlace o archivos'} onChange={event => onChange(event.target.value)} />
        <label className="button quiet">
          Subir
          <input
            type="file"
            multiple
            accept="image/*,application/pdf"
            aria-label={`Subir ${label}`}
            onChange={(event) => {
              const files = [...event.target.files!]
              event.target.value = ''
              if (!files.length) return
              const names = addImages(files)
              onChange(names.length > 1 ? packOf(names, true) : names[0])
            }}
          />
        </label>
      </span>
    )
  }
  if (kind === 'number') return <input {...shared} inputMode="decimal" placeholder={hint} onChange={event => onChange(event.target.value)} />
  return <textarea {...shared} rows={1} placeholder={hint} onChange={event => onChange(event.target.value)} />
}

export interface FieldTools {
  addImages: ControlProps['addImages']
  packHint: string
  errorAt: (path: string) => string | undefined
  /** Only for the fields that can have their own column. */
  onVary?: (name: string) => void
}

interface FieldProps {
  name: string
  path: string
  label: string
  schema: FieldSchema
  isRequired: boolean
  value: FormValue
  onChange: (value: FormValue) => void
  tools: FieldTools
}

export function Field({ name, path, label, schema: field, isRequired, value, onChange, tools }: FieldProps) {
  const id = useId()
  const { schema, nullable } = unwrap(field)
  const kind = fieldKind(schema)
  const error = tools.errorAt(path)
  const inner = { ...tools, onVary: undefined }
  const entries = (value ?? []) as FormValue[]
  const replaceAt = (index: number, entry: FormValue) => onChange(Object.assign([...entries], { [index]: entry }))

  let body: ReactNode = null
  if (value === null) {
    body = null
  } else if (kind === 'object') {
    body = <div className="fields">{fieldsOf(schema, path, (value ?? {}) as FormObject, onChange, inner)}</div>
  } else if (kind === 'tuple') {
    body = (
      <div className="fields">
        {schema.prefixItems!.map((item, index) => (
          <Field key={index} name={String(index)} path={`${path}.${index}`} label={item.title ?? item.description ?? String(index + 1)} schema={item} isRequired value={entries[index]} onChange={entry => replaceAt(index, entry)} tools={inner} />
        ))}
      </div>
    )
  } else if (kind === 'list') {
    body = (
      <>
        {entries.map((entry, index) => (
          <div className="entry" key={index}>
            <Field name={String(index)} path={`${path}.${index}`} label={`${label} ${index + 1}`} schema={schema.items as FieldSchema} isRequired={false} value={entry} onChange={changed => replaceAt(index, changed)} tools={inner} />
            <button type="button" className="quiet" aria-label={`Quitar ${label} ${index + 1}`} onClick={() => onChange(entries.toSpliced(index, 1))}>×</button>
          </div>
        ))}
        {entries.length < (schema.maxItems ?? Infinity) && <button type="button" className="quiet" onClick={() => onChange([...entries, undefined])}>+ Añadir</button>}
      </>
    )
  } else {
    body = <Control id={id} label={label} schema={field} value={value} onChange={onChange} addImages={tools.addImages} />
  }

  const title = <>{label}{isRequired && <span className="required" title="Obligatorio"> *</span>}</>
  const notes = (
    <>
      {field.description && <small>{field.description}</small>}
      {kind === 'image' && <small>{tools.packHint}</small>}
      {nullable && <label className="check"><input type="checkbox" checked={value === null} onChange={event => onChange(event.target.checked ? null : undefined)} /> {field.labels?.null ?? 'No mostrar'}</label>}
      {error && <strong className="error" role="alert">{error}</strong>}
    </>
  )
  if (!isLeaf(field)) return <fieldset><legend>{title}</legend>{body}{notes}</fieldset>
  return (
    <div className="field">
      <div className="title">
        <label htmlFor={id}>{title}</label>
        {tools.onVary && <button type="button" className="link" onClick={() => tools.onVary!(name)}>Cambiar en cada fila</button>}
      </div>
      {body}
      {notes}
    </div>
  )
}

export function fieldsOf(schema: FieldSchema, path: string, value: FormObject, onChange: (value: FormObject) => void, tools: FieldTools, names = Object.keys(schema.properties!)) {
  return names.map((name) => {
    const field = schema.properties![name]
    return (
      <Field
        key={name}
        name={name}
        path={path ? `${path}.${name}` : name}
        label={labelOf(name, field)}
        schema={field}
        isRequired={schema.required?.includes(name) ?? false}
        value={value[name]}
        onChange={changed => onChange({ ...value, [name]: changed })}
        tools={tools}
      />
    )
  })
}
