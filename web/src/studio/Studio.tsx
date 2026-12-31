import { useAuth } from '@clerk/react'
import { useEffect, useState } from 'react'
import { request, type TemplateSummary } from '../api'
import { Editor } from './Editor'
import { Templates } from './Templates'

export function Studio() {
  const { getToken } = useAuth()
  const [templates, setTemplates] = useState<TemplateSummary[]>()
  const [hasFailed, setHasFailed] = useState(false)
  const [selected, setSelected] = useState<string>()

  const token = async () => (await getToken())!
  const load = async () => setTemplates(await (await request(await token(), '/v1/templates')).json())

  useEffect(() => { load().catch(() => setHasFailed(true)) }, [])

  if (hasFailed) return <main><strong className="error" role="alert">No se pudieron cargar las plantillas. Recarga la página.</strong></main>
  if (!templates) return <main><p role="status">Cargando las plantillas…</p></main>
  return (
    <main className="studio">
      <Templates
        templates={templates}
        selected={selected}
        onSelect={setSelected}
        onImport={async (name, url, page) => {
          await request(await token(), '/v1/templates', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, url, page }) })
          await load()
          setSelected(name)
        }}
        onRemove={async (name) => {
          await request(await token(), `/v1/templates/${name}`, { method: 'DELETE' })
          if (selected === name) setSelected(undefined)
          await load()
        }}
      />
      {selected
        ? <Editor key={selected} template={selected} getToken={token} />
        : <div className="editor"><h1>Elige una plantilla</h1><p>Llena sus campos, o carga una tabla para crear muchas imágenes con datos distintos. Se generan en tu equipo.</p></div>}
    </main>
  )
}
