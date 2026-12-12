import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ClipboardCheck, Menu, Search, X } from 'lucide-react'
import BrandMark from '../BrandMark'

export type WipeLink = { label: string; href: string }

interface PendulumWipeHeroProps {
  brand?: string
  links?: WipeLink[]
  questions?: string[]
  answers?: string[]
  tagline?: string
  ctaLabel?: string
  onCta?: () => void
  className?: string
}

const defaultLinks = [{ label: 'How it works', href: '#how-it-works' }, { label: 'Freelancer flow', href: '#freelancers' }, { label: 'Client Studio', href: '#clients' }]

export default function PendulumWipeHero({ brand = 'briefready', links = defaultLinks, questions = ['UNCLEAR\nREQUEST?', 'SAME OLD\nBACK & FORTH?', 'MISSING\nDETAILS?'], answers = ['BRIEF\nREADY.', 'WORK\nALIGNED.', 'SCOPE\nCLEAR.'], tagline = 'Turn the first conversation into a shared understanding your whole team can trust.', ctaLabel = 'Open workspace', onCta, className = '' }: PendulumWipeHeroProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [angle, setAngle] = useState(.1)
  const [menu, setMenu] = useState(false)
  const drag = useRef<{ startX: number; startAngle: number } | null>(null)
  const current = useRef(.1)
  const velocity = useRef(.012)

  useEffect(() => {
    let frame = 0
    let previous = performance.now()
    const tick = (now: number) => {
      const delta = Math.min(34, now - previous)
      previous = now
      if (!drag.current) {
        const force = -current.current * .000055
        velocity.current += force * delta
        velocity.current *= Math.pow(.994, delta)
        current.current += velocity.current * delta
        if (Math.abs(current.current) < .018 && Math.abs(velocity.current) < .0008) velocity.current += current.current >= 0 ? -.0015 : .0015
        setAngle(current.current)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  const swing = (event: React.PointerEvent<HTMLButtonElement>) => { drag.current = { startX: event.clientX, startAngle: current.current }; event.currentTarget.setPointerCapture(event.pointerId) }
  const move = (event: React.PointerEvent<HTMLButtonElement>) => { if (!drag.current) return; const next = Math.max(-.95, Math.min(.95, drag.current.startAngle + (event.clientX - drag.current.startX) / 370)); current.current = next; setAngle(next) }
  const release = () => { if (drag.current) velocity.current = angle >= 0 ? .018 : -.018; drag.current = null }
  const nudge = () => { velocity.current += angle >= 0 ? -.032 : .032 }
  const split = Math.max(10, Math.min(90, 50 + Math.sin(angle) * 46))
  const faceStyle = { clipPath: `polygon(0 0, ${split}% 0, ${split}% 100%, 0 100%)` }
  const otherStyle = { clipPath: `polygon(${split}% 0, 100% 0, 100% 100%, ${split}% 100%)` }

  return <main ref={rootRef} className={`pwh-root ${className}`} onPointerMove={(event) => { if (event.pointerType === 'mouse' && !drag.current) { const bounds = rootRef.current?.getBoundingClientRect(); if (bounds) current.current += ((event.clientX - bounds.left) / bounds.width - .5) * .000015 } }}>
    <section className="pwh-face pwh-bone" style={faceStyle}><Header brand={brand} links={links} fg="#181818" bg="#ece7dd" menu={menu} setMenu={setMenu} /><HeroCopy headline={answers[0]} tagline={tagline} fg="#181818" drift={angle * 88} /><button className="pwh-cta pwh-cta-bone" onClick={onCta}>{ctaLabel}<ArrowRight size={18} /></button></section>
    <section className="pwh-face pwh-ink" style={otherStyle}><Header brand={brand} links={links} fg="#ece7dd" bg="#141414" menu={menu} setMenu={setMenu} /><HeroCopy headline={questions[0]} tagline="A better starting point for every project." fg="#ece7dd" drift={angle * -88} /><button className="pwh-cta pwh-cta-ink" onClick={onCta}>{ctaLabel}<ArrowRight size={18} /></button></section>
    <div className="pwh-rope" style={{ left: `${split}%`, transform: `rotate(${angle * 18}deg)` }}><span className="pwh-charm-line" /><button className="pwh-charm" aria-label="Swing between clarity and uncertainty" onPointerDown={swing} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onClick={nudge}><BrandMark size={44} /></button></div>
    {menu && <div className="pwh-menu-sheet"><button className="pwh-menu-close" onClick={() => setMenu(false)}><X size={18} /></button><span className="pwh-menu-label">Navigate</span>{links.map((link) => <a key={link.href} href={link.href} onClick={() => setMenu(false)}>{link.label}<ArrowRight size={16} /></a>)}<button className="pwh-sheet-cta" onClick={onCta}>{ctaLabel}<ArrowRight size={16} /></button></div>}
  </main>
}

function Header({ brand, links, fg, bg, menu, setMenu }: { brand: string; links: WipeLink[]; fg: string; bg: string; menu: boolean; setMenu: (value: boolean) => void }) { return <header className="pwh-header" style={{ color: fg }}><a className="pwh-brand" href="#top" style={{ display: 'flex', alignItems: 'center', gap: 9 }}><BrandMark size={36} />{brand}</a><nav>{links.map((link) => <a href={link.href} key={link.href}>{link.label}</a>)}</nav><div className="pwh-tools"><button aria-label="Search"><Search size={18} /></button><button aria-label="Open briefs" onClick={() => setMenu(!menu)}><ClipboardCheck size={18} /><span className="pwh-badge" style={{ background: fg, color: bg }}>3</span></button><button aria-label="Menu" onClick={() => setMenu(!menu)}><Menu size={20} /></button></div></header> }
function HeroCopy({ headline, tagline, fg, drift = 0 }: { headline: string; tagline: string; fg: string; drift?: number }) { return <div className="pwh-copy" style={{ color: fg, transform: `translate3d(${drift}px, -50%, 0)` }}><h1>{headline.split('\n').map((line) => <span key={line}>{line}</span>)}</h1><p>{tagline}</p></div> }
