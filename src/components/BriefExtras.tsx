import { useState } from 'react'
import { Download } from 'lucide-react'
import type { ProjectDraft } from '../types'

const key = (text: string) => text.trim().toLowerCase()

function compare(before: string[], after: string[]) {
  const old = new Set(before.map(key))
  const now = new Set(after.map(key))
  return { added: after.filter((t) => !old.has(key(t))), removed: before.filter((t) => !now.has(key(t))) }
}

export function WhatChanged({ before, after }: { before: ProjectDraft; after: ProjectDraft }) {
  const sections = [
    { name: 'Requirements', ...compare((before.requirements ?? []).map((r) => r.text), (after.requirements ?? []).map((r) => r.text)) },
    { name: 'Deliverables', ...compare(before.deliverables ?? [], after.deliverables ?? []) },
    { name: 'Questions', ...compare(before.questions ?? [], after.questions ?? []) },
  ].filter((s) => s.added.length || s.removed.length)

  return (
    <section className="panel request-panel">
      <h3>What changed since the last draft</h3>
      {!sections.length && <p>No items were added or removed.</p>}
      {sections.map((s) => (
        <div key={s.name}>
          <h4>{s.name}</h4>
          <ul>
            {s.added.map((t, i) => <li key={`a${i}`} style={{ color: '#22a861' }}>+ {t}</li>)}
            {s.removed.map((t, i) => <li key={`r${i}`} style={{ color: '#e5484d' }}>− <del>{t}</del></li>)}
          </ul>
        </div>
      ))}
    </section>
  )
}

// The built-in PDF font only supports basic Latin characters.
const plain = (text: string) => text.replace(/₹/g, 'Rs. ').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[^\n\x20-\xFF]/g, '?')

export function PdfButton({ title, draft, approvedAt, onError }: { title: string; draft: ProjectDraft; approvedAt: string; onError: (message: string) => void }) {
  const [busy, setBusy] = useState(false)

  const download = async () => {
    setBusy(true)
    try {
      const { jsPDF } = await import('jspdf')
      const pdf = new jsPDF()
      let y = 20
      const write = (text: string, size = 11, bold = false) => {
        pdf.setFont('helvetica', bold ? 'bold' : 'normal')
        pdf.setFontSize(size)
        for (const line of pdf.splitTextToSize(plain(text), 170) as string[]) {
          if (y > 280) { pdf.addPage(); y = 20 }
          pdf.text(line, 20, y)
          y += size * 0.5
        }
        y += 2
      }

      write(title, 20, true)
      const date = new Date(approvedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
      pdf.setDrawColor(34, 140, 80)
      pdf.setTextColor(34, 140, 80)
      pdf.setLineWidth(0.8)
      pdf.roundedRect(20, y, 105, 12, 2, 2)
      y += 8
      write(`APPROVED BY CLIENT ON ${date.toUpperCase()}`, 11, true)
      pdf.setTextColor(0, 0, 0)
      y += 8

      write('Requirements', 14, true)
      for (const group of ['Confirmed', 'Ambiguous', 'Missing', 'Suggested'] as const) {
        const items = (draft.requirements ?? []).filter((r) => r.classification === group)
        if (!items.length) continue
        write(group === 'Ambiguous' ? 'Needs clarity' : group, 12, true)
        items.forEach((r) => write(`- ${r.text}${r.detail ? `: ${r.detail}` : ''}`))
      }
      if (draft.deliverables?.length) {
        write('Deliverables', 14, true)
        draft.deliverables.forEach((d) => write(`- ${d}`))
      }
      pdf.save(`${title.replace(/[^a-z0-9]+/gi, '-') || 'brief'}-approved.pdf`)
    } catch {
      onError('Could not create the PDF. Please try again.')
    } finally { setBusy(false) }
  }

  return <button className="primary-button" disabled={busy} onClick={() => void download()}><Download size={15} /> {busy ? 'Preparing…' : 'Download PDF'}</button>
}
