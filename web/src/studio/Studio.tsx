import { useAuth } from '@clerk/react'
import { useEffect, useState } from 'react'
import { request, type TemplateSummary } from '../api'
import { EnginePool } from '../engine/pool'
import { removeCover, removeDraft } from './draft'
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
  const send = async (method: string, path = '', body?: object) =>
    request(await token(), `/v1/templates${path}`, body ? { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { method })
  const load = async () => setTemplates(await (await send('GET')).json())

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
      draftId={draftId}
      onImport={async (name, url, page) => {
        await send('POST', '', { name, url, page })
        await load()
        location.hash = name
      }}
      onEdit={async (name, title, description) => {
        await send('PATCH', `/${name}`, { title, description })
        await load()
      }}
      onArchive={async (name, isArchived) => {
        await send(isArchived ? 'PUT' : 'DELETE', `/${name}/archive`)
        await load()
      }}
      onRemove={async (name) => {
        await send('DELETE', `/${name}`)
        await Promise.all([removeDraft(draftId(name)), removeCover(draftId(name))]).catch(() => undefined)
        await load()
      }}
      sharing={{
        list: async name => (await send('GET', `/${name}/shares`)).json(),
        add: async (name, email) => {
          await send('POST', `/${name}/shares`, { email })
          await load()
        },
        remove: async (name, user) => {
          await send('DELETE', `/${name}/shares/${user}`)
          await load()
        },
      }}
    />
  )
}
