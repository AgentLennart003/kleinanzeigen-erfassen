import type { CSSProperties, ReactNode } from 'react'

const paths: Record<string, ReactNode> = {
  play: <path d="m7 4 13 8-13 8Z" fill="currentColor" stroke="none"/>,
  pause: <><path d="M8 5v14m8-14v14" strokeWidth="4"/></>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01" strokeWidth="2"/></>,
  box: <><path d="m3 7 9-5 9 5v10l-9 5-9-5Z"/><path d="m3 7 9 5 9-5M12 12v10M7.5 4.5l9 5"/></>,
  layers: <><path d="m2.5 8 9.5-5 9.5 5-9.5 5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/></>,
  image: <><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.2" cy="8.2" r="1.4"/><path d="m3.5 17 5-5 3.5 3.5 4.5-6 4.5 6"/></>,
  mic: <><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v4m-3.5 0h7"/></>,
  camera: <><path d="M4 6h3l1.6-2.5h6.8L17 6h3a1.8 1.8 0 0 1 1.8 1.8v10.4A1.8 1.8 0 0 1 20 20H4a1.8 1.8 0 0 1-1.8-1.8V7.8A1.8 1.8 0 0 1 4 6Z"/><circle cx="12" cy="13" r="4"/></>,
  lock: <><rect x="5.5" y="10" width="13" height="11" rx="2.3"/><path d="M8.5 10V7a3.5 3.5 0 0 1 7 0v3M12 14v3"/></>,
  shield: <><path d="M12 2.5c2.5 2 5.5 3 8 3v6c0 5-3 8.5-8 11-5-2.5-8-6-8-11v-6c2.5 0 5.5-1 8-3Z"/><path d="m8.5 12 2.2 2.3 4.8-4.9"/></>,
  plus: <path d="M12 5v14M5 12h14"/>,
  download: <><path d="M12 3v12m-4.5-4.5L12 15l4.5-4.5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></>,
  share: <><path d="M12 15V2m-4 4 4-4 4 4M7.5 9H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2h-1.5"/></>,
  help: <><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 4.1 2c-1 .8-1.6 1.1-1.6 2.8m0 3.1h.01"/></>,
  back: <path d="m10 5-7 7 7 7M3 12h18"/>,
  next: <path d="m9 5 7 7-7 7"/>,
  stop: <rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" stroke="none"/>,
  trash: <><path d="M3.5 6.5h17M9 6.5V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2.5M6 7l.8 13a1.1 1.1 0 0 0 1.1 1h8.2a1.1 1.1 0 0 0 1.1-1L18 7M10 10.5v7m4-7v7"/></>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  check: <path d="m4.5 12 5.2 5.2 10-10.5"/>,
  refresh: <><path d="M20 8a8.5 8.5 0 1 0 .4 7M20 3v5h-5"/></>,
  device: <><rect x="6" y="2" width="12" height="20" rx="2.7"/><path d="M10.5 18.5h3"/></>,
  folder: <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>,
  alert: <><circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 3.5h.01"/></>,
  archive: <><rect x="3" y="3" width="18" height="5" rx="1"/><path d="M5 8v12h14V8M10 12h4"/></>,
}

export function Icon({ name, size = 20, className, style }: {name: keyof typeof paths; size?: number; className?: string; style?: CSSProperties}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className} style={style}>{paths[name]}</svg>
}
