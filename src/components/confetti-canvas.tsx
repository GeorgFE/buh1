'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * Lightweight canvas-based confetti burst.
 *
 * Renders a fixed full-screen canvas (pointer-events:none) and shoots
 * ~120 confetti pieces from the top-center, then auto-cleans after ~2.5s.
 *
 * Triggered by the global CustomEvent '1c-pro-confetti' with optional
 * `detail.originX / detail.originY` (in viewport pixels) for the burst origin.
 *
 * Designed to be lightweight: no external libs, ~3KB, idle when no burst.
 */
type Piece = {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  rotation: number
  vr: number
  color: string
  shape: 'rect' | 'circle' | 'tri'
  life: number // ms
  maxLife: number
}

const COLORS = [
  '#fbbf24', // amber
  '#f472b6', // pink
  '#a78bfa', // violet
  '#34d399', // emerald
  '#60a5fa', // blue
  '#fb923c', // orange
  '#f87171', // red
  '#fde047', // yellow
]

const SHAPES: Piece['shape'][] = ['rect', 'circle', 'tri']

const CONFETTI_EVENT = '1c-pro-confetti'

export function triggerConfetti(originX?: number, originY?: number) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent(CONFETTI_EVENT, {
      detail: originX !== undefined && originY !== undefined ? { originX, originY } : undefined,
    }),
  )
}

export function ConfettiCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const piecesRef = useRef<Piece[]>([])
  const animRef = useRef<number | null>(null)
  const lastBurstRef = useRef(0)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const resize = () => {
      const dpr = window.devicePixelRatio || 1
      canvas.width = window.innerWidth * dpr
      canvas.height = window.innerHeight * dpr
      canvas.style.width = `${window.innerWidth}px`
      canvas.style.height = `${window.innerHeight}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)

    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail as { originX?: number; originY?: number } | undefined
      // Throttle: don't allow bursts more often than every 600ms
      const now = Date.now()
      if (now - lastBurstRef.current < 600) return
      lastBurstRef.current = now

      const w = window.innerWidth
      const h = window.innerHeight
      const ox = detail?.originX ?? w / 2
      const oy = detail?.originY ?? 80

      const count = 130
      const newPieces: Piece[] = []
      for (let i = 0; i < count; i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.85
        const speed = 6 + Math.random() * 9
        const maxLife = 2000 + Math.random() * 800
        newPieces.push({
          x: ox + (Math.random() - 0.5) * 60,
          y: oy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 6 + Math.random() * 8,
          rotation: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.4,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          shape: SHAPES[Math.floor(Math.random() * SHAPES.length)],
          life: 0,
          maxLife,
        })
      }
      piecesRef.current.push(...newPieces)
      setVisible(true)
      if (animRef.current === null) {
        animate()
      }
    }

    window.addEventListener(CONFETTI_EVENT, handler as EventListener)

    const animate = () => {
      const pieces = piecesRef.current
      if (pieces.length === 0) {
        animRef.current = null
        setVisible(false)
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        return
      }
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight)
      const dt = 16
      const gravity = 0.32
      const drag = 0.992
      for (let i = pieces.length - 1; i >= 0; i--) {
        const p = pieces[i]
        p.life += dt
        if (p.life > p.maxLife) {
          pieces.splice(i, 1)
          continue
        }
        p.vy += gravity
        p.vx *= drag
        p.vy *= drag
        p.x += p.vx
        p.y += p.vy
        p.rotation += p.vr

        const t = 1 - p.life / p.maxLife
        const alpha = Math.max(0, Math.min(1, t * 1.4))
        ctx.save()
        ctx.globalAlpha = alpha
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rotation)
        ctx.fillStyle = p.color
        if (p.shape === 'rect') {
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6)
        } else if (p.shape === 'circle') {
          ctx.beginPath()
          ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2)
          ctx.fill()
        } else {
          // triangle
          ctx.beginPath()
          ctx.moveTo(0, -p.size / 2)
          ctx.lineTo(p.size / 2, p.size / 2)
          ctx.lineTo(-p.size / 2, p.size / 2)
          ctx.closePath()
          ctx.fill()
        }
        ctx.restore()
      }
      animRef.current = requestAnimationFrame(animate)
    }

    return () => {
      window.removeEventListener('resize', resize)
      window.removeEventListener(CONFETTI_EVENT, handler as EventListener)
      if (animRef.current !== null) cancelAnimationFrame(animRef.current)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      className={`fixed inset-0 pointer-events-none z-[100] ${visible ? '' : 'opacity-0'}`}
      aria-hidden="true"
    />
  )
}
