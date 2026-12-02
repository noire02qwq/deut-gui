import { useEffect, useRef, useState } from 'react'
import { YStack, XStack, Text, Spinner } from 'tamagui'
import { Midi } from '@tonejs/midi'
import { api } from '../api'
import { C } from '../tamagui.config'

interface RollNote {
  pitch: number
  start: number
  dur: number
  track: number
}

const W = 1200
const H = 230

function midiToFreq(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12)
}

/** 浏览器里点一下响一下的简易钢琴音色 */
function playNote(pitch: number) {
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  const ctx = new Ctx()
  const now = ctx.currentTime
  const osc = ctx.createOscillator()
  const osc2 = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = 'triangle'
  osc2.type = 'sine'
  osc.frequency.value = midiToFreq(pitch)
  osc2.frequency.value = midiToFreq(pitch) * 2
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(0.22, now + 0.008)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9)
  osc.connect(gain)
  osc2.connect(gain)
  gain.connect(ctx.destination)
  osc.start(now)
  osc2.start(now)
  osc.stop(now + 1)
  osc2.stop(now + 1)
  setTimeout(() => void ctx.close(), 1200)
}

const TRACK_COLORS = ['#F0B429', '#7C8CF8', '#4ADE80', '#F87171']

export function PianoRoll({ jobId }: { jobId: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [notes, setNotes] = useState<RollNote[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [hover, setHover] = useState<RollNote | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const buf = await api.fetchFileBlob(jobId, 'score.mid')
        const midi = new Midi(buf)
        const out: RollNote[] = []
        midi.tracks.forEach((track, ti) => {
          track.notes.forEach((n) =>
            out.push({ pitch: n.midi, start: n.time, dur: n.duration, track: ti }),
          )
        })
        if (!cancelled) setNotes(out)
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : '无法读取 score.mid')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [jobId])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !notes) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, W, H)
    ctx.fillStyle = '#151922'
    ctx.fillRect(0, 0, W, H)

    if (notes.length === 0) return
    const maxPitch = Math.max(...notes.map((n) => n.pitch)) + 2
    const minPitch = Math.min(...notes.map((n) => n.pitch)) - 2
    const endTime = Math.max(...notes.map((n) => n.start + n.dur)) || 1
    const pad = 8
    const rowH = (H - pad * 2) / (maxPitch - minPitch + 1)

    // 钢琴黑白键行底色
    for (let p = minPitch; p <= maxPitch; p++) {
      const y = pad + (maxPitch - p) * rowH
      const black = [1, 3, 6, 8, 10].includes(p % 12)
      ctx.fillStyle = black ? '#181C26' : '#1B202B'
      ctx.fillRect(0, y, W, rowH)
    }
    // C 键参考线
    for (let p = minPitch; p <= maxPitch; p++) {
      if (p % 12 === 0) {
        const y = pad + (maxPitch - p) * rowH
        ctx.strokeStyle = 'rgba(240,180,41,0.12)'
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(W, y)
        ctx.stroke()
      }
    }

    for (const n of notes) {
      const x = (n.start / endTime) * W
      const w = Math.max(2, (n.dur / endTime) * W - 1)
      const y = pad + (maxPitch - n.pitch) * rowH
      ctx.fillStyle = TRACK_COLORS[n.track % TRACK_COLORS.length]
      ctx.globalAlpha = 0.85
      ctx.fillRect(x, y, w, Math.max(2.2, rowH * 0.78))
      ctx.globalAlpha = 1
    }
  }, [notes])

  const onMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas || !notes || notes.length === 0) return
    const rect = canvas.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * W
    const y = ((e.clientY - rect.top) / rect.height) * H
    const maxPitch = Math.max(...notes.map((n) => n.pitch)) + 2
    const minPitch = Math.min(...notes.map((n) => n.pitch)) - 2
    const endTime = Math.max(...notes.map((n) => n.start + n.dur)) || 1
    const rowH = (H - 16) / (maxPitch - minPitch + 1)
    const pitch = Math.round(maxPitch - (y - 8) / rowH)
    const t = (x / W) * endTime
    const hit = notes.find(
      (n) => n.pitch === pitch && t >= n.start && t <= n.start + n.dur,
    )
    setHover(hit ?? null)
    canvas.style.cursor = hit ? 'pointer' : 'default'
  }

  return (
    <YStack gap={10}>
      <XStack alignItems="center" gap={10}>
        <Text fontSize={15} fontWeight="700">
          音符卷帘
        </Text>
        <Text fontSize={12} color={C.faint}>
          score.mid · 点击音符试听
        </Text>
        {hover && (
          <Text fontSize={12} color={C.accent}>
            pitch {hover.pitch} · {hover.dur.toFixed(2)}s
          </Text>
        )}
      </XStack>
      {!notes && !error && (
        <XStack alignItems="center" gap={10} padding={20}>
          <Spinner color={C.accent} />
          <Text color={C.faint} fontSize={13}>
            解析 MIDI…
          </Text>
        </XStack>
      )}
      {error && (
        <Text color={C.danger} fontSize={13}>
          {error}
        </Text>
      )}
      {notes && (
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onMouseMove={onMove}
          onMouseLeave={() => setHover(null)}
          onClick={() => {
            if (hover) playNote(hover.pitch)
          }}
          style={{
            width: '100%',
            height: H,
            borderRadius: 10,
            border: `1px solid ${C.border}`,
            display: 'block',
          }}
        />
      )}
    </YStack>
  )
}
