/// <reference types="vite/client" />
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Send, X } from 'lucide-react'
import faqText from './faqs.md?raw'

type Faq = { n: number; q: string; a: string }
type Message = { from: 'bot' | 'user'; text: string; contact?: boolean }

const EMAILS = ['sahaindranil30@gmail.com', 'sudipseth416@gmail.com']

// Corrections for answers that describe more than the website does today.
// When you build a feature, delete its line so the answer from faqs.md shows again.
const SOON = 'This is planned, but it is not available in this version yet.'
const fixes: Record<number, string> = {
  6: 'BriefReady offers assisted analysis that sorts requirements into confirmed, ambiguous, missing and suggested. Demo mode uses simple keyword rules.',
  19: 'You can currently draft a message in Email or WhatsApp style.',
  24: 'You can create, view, search and duplicate projects. Filtering, archiving and deleting are not available yet.',
  25: 'For a project a client sent you, open it and choose Send draft to client. They read it under My requests. Public share links are not available.',
  26: 'BriefReady does not estimate costs. Client Studio lets you record a budget range.',
  27: 'It does not check deadlines automatically. Please review the timeline yourself.',
  32: 'Business website, Portfolio, E-commerce website, Web application, Dashboard, Blog, Mobile application or Custom project.',
  34: 'You can choose a visual theme, light, dark or system mode, and a primary colour.',
  35: 'Pick from the listed features, and describe anything else under Additional requirements.',
  39: 'Open My requests to read the draft your freelancer sent.',
  40: 'Open the request under My requests and choose Ask for changes, or write in Messages.',
  50: 'A conflict is when two requirements contradict each other. Automatic conflict detection is not available yet.',
  70: 'Automatic checks for unrealistic requirements are not available yet.',
  73: 'You can edit, reclassify or delete requirements. Reordering sections is not available yet.',
  77: 'You can copy the complete brief. PDF and Markdown export are not available yet.',
  81: 'Draft, Awaiting clarification, Ready for review and Approved.',
  84: SOON, 87: SOON,
  91: 'Signed-in projects are saved in your cloud account. An unfinished Client Studio request stays in this browser. Demo data is lost on refresh.',
  93: 'Deleting a whole project is not available yet. Please contact us by email.',
  94: 'You can use Copy brief to take your project text with you.',
  107: 'Saved projects stay in your account. An unfinished Client Studio request is kept in this browser.',
}
;[22, 23, 51, 52, 55, 56, 58, 59, 60, 61, 62, 63, 74, 78, 79, 86, 105, 142, 163, 165].forEach((n) => { fixes[n] = SOON })

// Read the categories and questions from faqs.md
const categories = faqText.replace(/\r/g, '').split(/^## /m).slice(1).map((block) => {
  const heading = block.split('\n')[0].replace(/^\d+\.\s*/, '').trim()
  const faqs: Faq[] = [...block.matchAll(/\*\*Q(\d+)\.\s*(.+?)\*\*\n([\s\S]*?)(?=\n\*\*Q\d+\.|\n---|\n## |$)/g)]
    .map((m) => ({ n: Number(m[1]), q: m[2].trim(), a: fixes[Number(m[1])] ?? m[3].replace(/\*\*/g, '').trim() }))
  return { name: heading.charAt(0) + heading.slice(1).toLowerCase(), faqs }
}).filter((c) => c.faqs.length && !/fallback|quick-reply/i.test(c.name))
const allFaqs = categories.flatMap((c) => c.faqs)

const stop = new Set('a an the is are am was do does did can could will would i my me you your it its to of in on for and or if with what how why when where who which this that there be have has get about please tell briefready platform website'.split(' '))
const same: Record<string, string> = { signin: 'login', make: 'create', build: 'create', remove: 'delete', download: 'export', price: 'pricing', cost: 'pricing', safe: 'private', secure: 'private', phone: 'mobile' }
const words = (text: string) => [...new Set(text.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/)
  .filter((w) => w && !stop.has(w)).map((w) => w.length > 3 ? w.replace(/s$/, '') : w).map((w) => same[w] ?? w))]
const index = allFaqs.map((faq) => ({ faq, w: words(faq.q) }))
// Rare words count for more than common ones
const weight = (word: string) => Math.log(1 + index.length / (1 + index.filter((i) => i.w.includes(word)).length))
const total = (list: string[]) => list.reduce((sum, w) => sum + weight(w), 0)

function findAnswer(input: string): Message {
  const clean = input.toLowerCase().replace(/[^a-z ]/g, '').trim()
  if (/^(hi|hello|hey|good (morning|evening))( sensei)?$/.test(clean)) return { from: 'bot', text: 'Hello! I am Sensei. What would you like to know?' }
  if (/^(thanks|thank you)( sensei)?$/.test(clean)) return { from: 'bot', text: 'You’re welcome!' }
  if (/^(bye|goodbye)( sensei)?$/.test(clean)) return { from: 'bot', text: 'Goodbye! Come back whenever you need help.' }
  const exact = allFaqs.find((f) => f.q.toLowerCase().replace(/[^a-z ]/g, '').trim() === clean)
  if (exact) return { from: 'bot', text: exact.a }
  const asked = words(input)
  let best: Faq | undefined
  let score = 0
  for (const item of index) {
    const shared = total(asked.filter((w) => item.w.includes(w)))
    const s = shared ? (2 * shared) / (total(asked) + total(item.w)) : 0
    if (s > score) { score = s; best = item.faq }
  }
  if (best && score >= 0.5) return { from: 'bot', text: best.a }
  return { from: 'bot', text: 'Sorry, I don’t have an answer for that. Please email us and we will help you:', contact: true }
}

export default function ChatBot() {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [category, setCategory] = useState<number | null>(null)
  const [menu, setMenu] = useState(true)
  const [messages, setMessages] = useState<Message[]>([{ from: 'bot', text: 'Welcome to BriefReady! I am Sensei. Pick a topic or type your question.' }])
  const last = useRef<HTMLDivElement>(null)

  useEffect(() => { last.current?.scrollIntoView({ block: 'nearest' }) }, [messages, open])

  const reply = (question: string, answer = findAnswer(question)) => {
    setMessages((current) => [...current, { from: 'user', text: question }, answer])
    setMenu(false); setCategory(null)
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (input.trim()) { reply(input.trim()); setInput('') }
  }

  return (
    <div className="cb">
      <style>{styles}</style>
      {open && (
        <div className="cb-box" role="dialog" aria-label="Sensei help chat">
          <div className="cb-head"><img src="/images/sensei.png" alt="" /><strong>Sensei</strong><button onClick={() => setOpen(false)} aria-label="Close chat"><X size={18} /></button></div>
          <div className="cb-body" aria-live="polite">
            {messages.map((m, i) => (
              <div key={i} ref={i === messages.length - 1 ? last : undefined} className={`cb-msg cb-${m.from}`}>
                {m.text}
                {m.contact && EMAILS.map((email) => <a key={email} href={`mailto:${email}`}>{email}</a>)}
              </div>
            ))}
            {menu && category === null && categories.map((c, i) => <button key={c.name} className="cb-chip" onClick={() => setCategory(i)}>{c.name}</button>)}
            {menu && category !== null && <>
              <button className="cb-chip cb-back" onClick={() => setCategory(null)}>← All topics</button>
              {categories[category].faqs.map((f) => <button key={f.n} className="cb-chip" onClick={() => reply(f.q, { from: 'bot', text: f.a })}>{f.q}</button>)}
            </>}
            {!menu && <button className="cb-chip cb-back" onClick={() => setMenu(true)}>Browse topics</button>}
          </div>
          <form className="cb-form" onSubmit={submit}>
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask Sensei..." aria-label="Your question" />
            <button aria-label="Send"><Send size={16} /></button>
          </form>
        </div>
      )}
      <button className="cb-toggle" onClick={() => setOpen(!open)} aria-label={open ? 'Close chat' : 'Chat with Sensei'}><img src="/images/sensei.png" alt="" /></button>
    </div>
  )
}

const styles = `
.cb { position: fixed; right: 20px; bottom: 20px; z-index: 1000; display: flex; flex-direction: column; align-items: flex-end; gap: 12px; }
.cb-toggle { width: 64px; height: 64px; padding: 0; border: 0; border-radius: 50%; background: none; cursor: pointer; box-shadow: 0 8px 24px rgba(0,0,0,.35); }
.cb-toggle img { width: 100%; height: 100%; display: block; }
.cb-box { width: min(360px, calc(100vw - 40px)); height: min(500px, calc(100vh - 130px)); display: flex; flex-direction: column; background: #171a22; color: #f4f4f5; border: 1px solid #333846; border-radius: 16px; overflow: hidden; box-shadow: 0 16px 48px rgba(0,0,0,.45); }
.cb-head { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-bottom: 1px solid #333846; }
.cb-head img { width: 36px; height: 36px; }
.cb-head button { margin-left: auto; background: none; border: 0; color: inherit; cursor: pointer; }
.cb-body { flex: 1; overflow-y: auto; padding: 12px; display: flex; flex-direction: column; gap: 8px; }
.cb-body > * { flex-shrink: 0; }
.cb-msg { padding: 9px 12px; border-radius: 12px; font-size: 14px; line-height: 1.45; max-width: 85%; white-space: pre-line; overflow-wrap: anywhere; }
.cb-bot { background: #262b37; align-self: flex-start; }
.cb-bot a { display: block; color: #ffb08f; margin-top: 6px; }
.cb-user { background: #ff8a5c; color: #171a22; align-self: flex-end; }
.cb-chip { align-self: flex-start; text-align: left; background: transparent; color: #ffb08f; border: 1px solid #ff8a5c; border-radius: 14px; padding: 6px 12px; font-size: 13px; cursor: pointer; }
.cb-back { color: #f4f4f5; border-color: #555c6e; }
.cb-form { display: flex; gap: 8px; padding: 10px; border-top: 1px solid #333846; }
.cb-form input { flex: 1; min-width: 0; background: #262b37; color: #f4f4f5; border: 1px solid #333846; border-radius: 10px; padding: 9px 12px; }
.cb-form button { background: #ff8a5c; color: #171a22; border: 0; border-radius: 10px; width: 40px; cursor: pointer; }
`
