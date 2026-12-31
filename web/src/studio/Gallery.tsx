import { useState } from 'react'
import type { TemplateSummary } from '../api'
import type { EnginePool } from '../engine/pool'
import { useAttempt } from './Dialog'
import { loadCover } from './draft'
import { EditDialog } from './EditDialog'
import { ImportDialog } from './ImportDialog'
import { Menu } from './Menu'
import { ShareDialog, type Sharing } from './ShareDialog'
import { useDrawing } from './useDrawing'

interface GalleryProps {
  templates: TemplateSummary[]
  pool: EnginePool
  getToken: () => Promise<string>
  draftId: (name: string) => string
  onImport: (name: string, url: string, page: number) => Promise<void>
  onEdit: (name: string, title: string, description: string) => Promise<void>
  onArchive: (name: string, isArchived: boolean) => Promise<void>
  onRemove: (name: string) => Promise<void>
  sharing: Sharing
}

type Open = { dialog: 'import' } | { dialog: 'edit' | 'share'; template: TemplateSummary }

const PLUS = ['M100 100V50A50 50 0 0 1 200 50V100Z', 'M200 100H250A50 50 0 0 1 250 200H200Z', 'M200 200V250A50 50 0 0 1 100 250V200Z', 'M100 200H50A50 50 0 0 1 50 100H100Z']

/** The person's own designs, the ones others shared, the ones for everybody, and the rest of the engine. */
const rank = ({ owned, imported, public: isPublic }: TemplateSummary) => owned && imported ? 0 : isPublic ? 2 : owned ? 3 : 1

function Flags({ owned, public: isPublic, sharedWith, carousel }: TemplateSummary) {
  const sharing = !owned ? 'Compartida contigo' : sharedWith ? `Compartida con ${sharedWith}` : 'Solo tú'
  return (
    <span className="flags">
      {carousel && <span data-flag="carousel">Carrusel</span>}
      {!isPublic && <span data-flag={owned && !sharedWith ? undefined : 'shared'}>{sharing}</span>}
    </span>
  )
}

function Cover({ template, pool, getToken, draftId }: { template: TemplateSummary } & Pick<GalleryProps, 'pool' | 'getToken' | 'draftId'>) {
  const { url, error } = useDrawing(pool, async (engine) => {
    const last = await loadCover(draftId(template.name)).catch(() => undefined)
    return last ? { result: last } : engine.cover({ token: await getToken(), template: template.name, files: new Map() })
  }, template.name)
  return <span className="cover">{url ? <img src={url} alt="" /> : error && 'Sin vista previa'}</span>
}

export function Gallery({ templates, pool, getToken, draftId, onImport, onEdit, onArchive, onRemove, sharing }: GalleryProps) {
  const [open, setOpen] = useState<Open>()
  const [isArchiveOpen, setIsArchiveOpen] = useState(false)
  const { error, attempt } = useAttempt()
  const close = () => setOpen(undefined)

  const actionsOf = (template: TemplateSummary) => {
    const { name, title, owned, imported, public: isPublic, archived, sharedWith } = template
    const loss = sharedWith ? ` También la perderá quien la tiene compartida (${sharedWith}).` : ''
    return [
      ...owned ? [{ name: 'Editar', run: () => setOpen({ dialog: 'edit', template }) }] : [],
      ...owned && !isPublic ? [{ name: 'Compartir', run: () => setOpen({ dialog: 'share', template }) }] : [],
      { name: archived ? 'Recuperar' : 'Archivar', run: () => attempt(() => onArchive(name, !archived)) },
      ...owned && imported ? [{ name: 'Eliminar', run: () => { if (confirm(`¿Eliminar «${title}» para siempre?${loss}`)) attempt(() => onRemove(name)) } }] : [],
    ]
  }
  const cards = (shown: TemplateSummary[]) => shown.toSorted((a, b) => rank(a) - rank(b)).map(template => (
    <li key={template.name}>
      <a className="tile" href={`#${template.name}`}>
        <Cover template={template} pool={pool} getToken={getToken} draftId={draftId} />
        <Flags {...template} />
        <b>{template.title}</b>
        <small>{template.description}</small>
      </a>
      <Menu label={`Opciones de ${template.title}`} actions={actionsOf(template)} />
    </li>
  ))
  const archived = templates.filter(template => template.archived)

  return (
    <main className="gallery">
      <h1>Elige un diseño</h1>
      {error && <strong className="error" role="alert">{error}</strong>}
      <ul className="cards">
        <li>
          <button type="button" className="tile import" onClick={() => setOpen({ dialog: 'import' })}>
            <span className="cover"><svg viewBox="0 0 300 300" aria-hidden="true">{PLUS.map(arm => <path key={arm} d={arm} />)}</svg></span>
            <b>Importar de Canva</b>
            <small>Usa un diseño tuyo</small>
          </button>
        </li>
        {cards(templates.filter(template => !template.archived))}
      </ul>
      {archived.length > 0 && (
        <details open={isArchiveOpen} onToggle={event => setIsArchiveOpen(event.currentTarget.open)}>
          <summary>Archivadas ({archived.length})</summary>
          {isArchiveOpen && <ul className="cards">{cards(archived)}</ul>}
        </details>
      )}
      {open?.dialog === 'import' && <ImportDialog onImport={onImport} onClose={close} />}
      {open?.dialog === 'edit' && <EditDialog template={open.template} onSave={(title, description) => onEdit(open.template.name, title, description)} onClose={close} />}
      {open?.dialog === 'share' && <ShareDialog template={open.template} sharing={sharing} onClose={close} />}
    </main>
  )
}
