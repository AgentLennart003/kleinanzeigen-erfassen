import { useEffect, useRef, useState } from 'react'
import type { VoiceRecording } from './data'
import { Icon } from './Icons'
import { formatDuration, readAudioDuration } from './audioDuration'

function Duration({ recording, onDuration }: {
  recording: VoiceRecording
  onDuration: (id: string, seconds: number) => void
}) {
  const [unavailable, setUnavailable] = useState(false)
  useEffect(() => {
    if (recording.durationSeconds !== null) return
    const controller = new AbortController()
    readAudioDuration(recording.blob, controller.signal).then(seconds => {
      if (controller.signal.aborted) return
      if (seconds !== null) onDuration(recording.id, seconds)
      else setUnavailable(true)
    }).catch(() => { if (!controller.signal.aborted) setUnavailable(true) })
    return () => controller.abort()
  }, [recording, onDuration])
  return <span className="recording-duration">
    {recording.durationSeconds !== null ? formatDuration(recording.durationSeconds) :
      unavailable ? 'Dauer unbekannt' : 'Dauer wird ermittelt …'}
  </span>
}

export default function RecordingList({ recordings, disabled, onRemove, onDuration, onError }: {
  recordings: VoiceRecording[]
  disabled: boolean
  onRemove: (id: string) => void
  onDuration: (id: string, seconds: number) => void
  onError: (message: string) => void
}) {
  const player = useRef<HTMLAudioElement>(null)
  const source = useRef<{ id: string; url: string } | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  useEffect(() => {
    const audio = player.current!
    return () => {
      if (source.current) {
        audio.pause()
        audio.removeAttribute('src')
        URL.revokeObjectURL(source.current.url)
        source.current = null
      }
    }
  }, [])
  useEffect(() => {
    if (disabled && source.current) player.current?.pause()
  }, [disabled])

  function toggle(recording: VoiceRecording) {
    const audio = player.current!
    if (source.current?.id === recording.id && !audio.paused) {
      audio.pause()
      return
    }
    if (source.current?.id !== recording.id) {
      if (source.current) {
        audio.pause()
        URL.revokeObjectURL(source.current.url)
      }
      source.current = { id: recording.id, url: URL.createObjectURL(recording.blob) }
      audio.src = source.current.url
    }
    // iOS requires play() within the original tap.
    void audio.play().catch(error => {
      if (source.current?.id === recording.id && error?.name !== 'AbortError') {
        onError('Diese Aufnahme lässt sich auf diesem Gerät nicht abspielen.')
      }
    })
  }

  function remove(recording: VoiceRecording, number: number) {
    if (!window.confirm(`Aufnahme ${number} löschen?`)) return
    if (source.current?.id === recording.id) {
      player.current!.pause()
      player.current!.removeAttribute('src')
      URL.revokeObjectURL(source.current.url)
      source.current = null
      setPlaying(null)
    }
    onRemove(recording.id)
  }

  return <>
    <audio ref={player} hidden preload="none"
      onPlay={event => { if (!event.currentTarget.paused) setPlaying(source.current?.id ?? null) }}
      onPause={event => { if (event.currentTarget.paused) setPlaying(null) }}
      onEnded={() => setPlaying(null)} />
    <ol className="recording-list">
      {recordings.map((recording, index) => {
        const number = index + 1
        const active = playing === recording.id
        return <li key={recording.id}>
          <button className="recording-play" type="button" disabled={disabled}
            aria-label={`Aufnahme ${number} ${active ? 'pausieren' : 'abspielen'}`} onClick={() => toggle(recording)}>
            <Icon name={active ? 'pause' : 'play'} size={18}/>
          </button>
          <strong>Aufnahme {number}</strong>
          <Duration recording={recording} onDuration={onDuration}/>
          <button className="recording-remove" type="button" disabled={disabled} aria-label={`Aufnahme ${number} löschen`}
            onClick={() => remove(recording, number)}><Icon name="trash" size={18}/></button>
        </li>
      })}
    </ol>
  </>
}
