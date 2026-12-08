import { useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { Zap } from 'lucide-react'

interface AetherFlowHeroProps {
  trustBadge?: string
  headline: { line1: string; line2: string }
  subtitle: string
  className?: string
}

interface ParticlePoint {
  x: number
  y: number
  directionX: number
  directionY: number
  size: number
}

export default function AetherFlowHero({ trustBadge = 'Dynamic project clarity', headline, subtitle, className = '' }: AetherFlowHeroProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    const particles: ParticlePoint[] = []
    const pointer = { x: -1000, y: -1000, radius: 170 }
    let animationFrame = 0
    let ratio = 1

    const init = () => {
      particles.length = 0
      const amount = Math.min(120, Math.floor((canvas.width * canvas.height) / 9000))
      for (let index = 0; index < amount; index += 1) particles.push({ x: Math.random() * canvas.width, y: Math.random() * canvas.height, directionX: Math.random() * 0.42 - 0.21, directionY: Math.random() * 0.42 - 0.21, size: Math.random() * 1.8 + .7 })
    }
    const resize = () => { ratio = Math.min(2, window.devicePixelRatio || 1); canvas.width = Math.max(1, Math.floor(canvas.clientWidth * ratio)); canvas.height = Math.max(1, Math.floor(canvas.clientHeight * ratio)); init() }
    const move = (event: PointerEvent) => { const bounds = canvas.getBoundingClientRect(); pointer.x = (event.clientX - bounds.left) * ratio; pointer.y = (event.clientY - bounds.top) * ratio }
    const leave = () => { pointer.x = -1000; pointer.y = -1000 }
    const draw = () => { context.beginPath(); context.arc(0, 0, 0, 0, Math.PI * 2); context.fill() }
    const animate = () => {
      context.fillStyle = '#2d211c'
      context.fillRect(0, 0, canvas.width, canvas.height)
      for (const particle of particles) {
        if (particle.x > canvas.width || particle.x < 0) particle.directionX *= -1
        if (particle.y > canvas.height || particle.y < 0) particle.directionY *= -1
        const dx = pointer.x - particle.x
        const dy = pointer.y - particle.y
        const distance = Math.sqrt(dx * dx + dy * dy)
        if (distance < pointer.radius * ratio && distance > 0) { particle.x -= (dx / distance) * ((pointer.radius * ratio - distance) / (pointer.radius * ratio)) * 3; particle.y -= (dy / distance) * ((pointer.radius * ratio - distance) / (pointer.radius * ratio)) * 3 }
        particle.x += particle.directionX
        particle.y += particle.directionY
        context.beginPath(); context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2); context.fillStyle = 'rgba(239, 143, 101, .85)'; context.fill()
      }
      for (let first = 0; first < particles.length; first += 1) for (let second = first + 1; second < particles.length; second += 1) { const a = particles[first]; const b = particles[second]; const distance = (a.x - b.x) ** 2 + (a.y - b.y) ** 2; if (distance < 15500) { const opacity = Math.max(0, .34 - distance / 50000); context.strokeStyle = `rgba(226, 150, 110, ${opacity})`; context.lineWidth = ratio; context.beginPath(); context.moveTo(a.x, a.y); context.lineTo(b.x, b.y); context.stroke() } }
      draw(); animationFrame = requestAnimationFrame(animate)
    }
    window.addEventListener('resize', resize); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerleave', leave); resize(); animate()
    return () => { window.removeEventListener('resize', resize); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerleave', leave); cancelAnimationFrame(animationFrame) }
  }, [])

  return <div className={`aether-hero ${className}`}><canvas ref={canvasRef} className="aether-canvas" aria-hidden="true" /><div className="aether-overlay"><motion.div initial={{ opacity: 0, y: -14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .6 }} className="aether-badge"><Zap size={13} /> {trustBadge}</motion.div><div className="aether-copy"><motion.h1 initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .15, duration: .7 }}>{headline.line1}<br /><em>{headline.line2}</em></motion.h1><motion.p initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .3, duration: .7 }}>{subtitle}</motion.p></div></div></div>
}
