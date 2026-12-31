import { useAuth } from '@clerk/react'
import { useEffect, useState } from 'react'
import { request, type TemplateSummary } from '../api'
import { EnginePool } from '../engine/pool'
import { removeDraft } from './draft'
import { Gallery } from './Gallery'
import { Workspace } from './Workspace'
import './studio.css'

const templateInAddress = () => location.hash.slice(1)

export function Studio() {
  const { getToken, userId } = useAuth()
  const [pool, setPool] = useState<EnginePool>()
  const [templates, setTemplates] = useState<TemplateSummary[]>()
  const [hasFailed, setHasFailed] = useState(false)
  const [selected, setSelected] = useState(templateInAddress)

  const token = async () => (await getToken())!
  const draftId = (name: string) => `${userId}/${name}`
  const load = async () => setTemplates(await (await request(await token(), '/v1/templates')).json())

  useEffect(() => {
    const engines = new EnginePool()
    const select = () => { setSelected(templateInAddress()); scrollTo(0, 0) }
    setPool(engines)
    load().catch(() => setHasFailed(true))
    addEventListener('hashchange', select)
    return () => {
      engines.close()
      removeEventListener('hashchange', select)
    }
  }, [])

  if (hasFailed) return <main><strong className="error" role="alert">No se pudieron cargar las plantillas. Recarga la página.</strong></main>
  if (!templates || !pool) return <main><p role="status">Cargando las plantillas…</p></main>

  const template = templates.find(({ name }) => name === selected)
  if (template) return <Workspace key={template.name} template={template} draftId={draftId(template.name)} pool={pool} getToken={token} />
  return (
    <Gallery
      templates={templates}
      pool={pool}
      getToken={token}
      onImport={async (name, url, page) => {
        await request(await token(), '/v1/templates', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, url, page }) })
        await load()
        location.hash = name
      }}
      onRemove={async (name) => {
        await request(await token(), `/v1/templates/${name}`, { method: 'DELETE' })
        await removeDraft(draftId(name)).catch(() => undefined)
        await load()
      }}
    />
  )
}
