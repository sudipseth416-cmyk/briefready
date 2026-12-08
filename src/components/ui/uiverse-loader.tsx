// From Uiverse.io by anand_4957 - https://uiverse.io/anand_4957/moody-ladybug-99
// MIT License, Copyright (c) anand_4957 (Anand Kotadiya)
import type { CSSProperties } from 'react'

interface UiverseLoaderProps {
  label?: string
  compact?: boolean
  className?: string
}

export default function UiverseLoader({ label, compact = false, className = '' }: UiverseLoaderProps) {
  const style = { '--brief-loader-scale': compact ? '.58' : '1' } as CSSProperties
  return <div className={`brief-loader-wrap ${compact ? 'brief-loader-compact' : ''} ${className}`} style={style} role="status" aria-label={label || 'Loading'}><div className="brief-loader"><span><span /><span /><span /><span /></span><div className="brief-loader-base"><span /><div className="brief-loader-face" /></div></div>{label && <span className="brief-loader-label">{label}</span>}<div className="brief-longfazers"><span /><span /><span /><span /></div></div>
}
