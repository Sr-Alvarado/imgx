import { useEffect, useRef, useState } from 'react'

export interface Action {
  name: string
  run: () => void
}

export function Menu({ label, actions }: { label: string; actions: Action[] }) {
  const [isOpen, setIsOpen] = useState(false)
  const menu = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isOpen) return
    const leave = (event: Event) => { if (!menu.current!.contains(event.target as Node)) setIsOpen(false) }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setIsOpen(false) }
    document.addEventListener('pointerdown', leave)
    document.addEventListener('focusin', leave)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', leave)
      document.removeEventListener('focusin', leave)
      document.removeEventListener('keydown', escape)
    }
  }, [isOpen])

  return (
    <div className="menu" ref={menu}>
      <button type="button" className="quiet" aria-label={label} aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>⋯</button>
      {isOpen && <ul>{actions.map(({ name, run }) => <li key={name}><button type="button" onClick={() => { setIsOpen(false); run() }}>{name}</button></li>)}</ul>}
    </div>
  )
}
