import { useEffect, useRef, type ReactNode } from 'react'
import { Icon } from './Icons'

export function Dialog({ title, onClose, children, busy = false }: {
  title: string; onClose: () => void; children: ReactNode; busy?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    const active = document.activeElement
    dialog.showModal()
    return () => {
      dialog.close()
      if (active instanceof HTMLElement && active.isConnected) active.focus()
    }
  }, [])
  return <dialog ref={ref} className="dialog" aria-labelledby="dialog-heading"
    onCancel={event => { event.preventDefault(); if (!busy) onClose() }}>
    <div className="dialog-heading">
      <h2 id="dialog-heading">{title}</h2>
      <button type="button" className="icon-button" aria-label="Schließen" disabled={busy} onClick={onClose}><Icon name="close" /></button>
    </div>
    {children}
  </dialog>
}
