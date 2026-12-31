import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ApiError } from '../api'
import { describeError } from '../engine/messages'

/** Runs one request at a time and keeps the reason when it fails. */
export function useAttempt() {
  const [status, setStatus] = useState<{ isBusy: boolean; error?: string }>({ isBusy: false })
  const attempt = async (action: () => Promise<void>, reasons: Record<string, string> = {}) => {
    setStatus({ isBusy: true })
    try {
      await action()
      setStatus({ isBusy: false })
    } catch (err) {
      setStatus({ isBusy: false, error: reasons[(err as Error).message] ?? (err instanceof ApiError ? describeError(err) : 'No hay conexión con el servidor') })
    }
  }
  return { ...status, attempt }
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { dialog.current!.showModal() }, [])
  return (
    <dialog ref={dialog} aria-labelledby="dialog-title" onClose={onClose}>
      <h2 id="dialog-title">{title}</h2>
      {children}
    </dialog>
  )
}
