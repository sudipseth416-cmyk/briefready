require('dotenv').config()
const express = require('express')
const cors = require('cors')
const nodemailer = require('nodemailer')
const { z } = require('zod')
const { analyzeRequest } = require('./analysis')

const app = express()

// Turns a mail error into advice, and logs the real reason in the server terminal.
function mailProblem(error) {
  console.error(`[api] Gmail delivery failed: ${error.code || ''} ${error.message}`)
  return error.code === 'EAUTH'
    ? 'Gmail rejected the sign-in. Check GMAIL_USER and GMAIL_APP_PASSWORD in .env.'
    : 'Gmail could not be reached. See the server terminal for the reason.'
}
const port = Number(process.env.PORT || 4000)
const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
const supabasePublishableKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY
const clientOrigins = new Set((process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map((origin) => origin.trim()).filter(Boolean))
const isAllowedClientOrigin = (origin) => !origin
  || clientOrigins.has(origin)
  || (process.env.NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin))

app.use(cors({ origin: (origin, callback) => callback(null, isAllowedClientOrigin(origin)) }))
app.use(express.json({ limit: '1mb' }))
app.use((req, res, next) => {
  if (!req.path.startsWith('/api/')) return next()
  const origin = req.get('origin') || 'no-origin'
  console.log(`[api] ${req.method} ${req.path} origin=${origin}`)
  res.on('finish', () => console.log(`[api] ${req.method} ${req.path} status=${res.statusCode}`))
  next()
})

async function requireVerifiedUser(req, res, next) {
  const token = req.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) return res.status(401).json({ error: 'Authentication required' })
  if (!supabaseUrl || !supabasePublishableKey) return res.status(503).json({ error: 'Supabase authentication is not configured on the API' })

  try {
    const response = await fetch(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/user`, {
      headers: {
        apikey: supabasePublishableKey,
        Authorization: `Bearer ${token}`,
      },
    })
    if (!response.ok) return res.status(401).json({ error: 'Invalid or expired session' })
    const user = await response.json()
    if (!user.id || !(user.email_confirmed_at || user.confirmed_at)) {
      return res.status(403).json({ error: 'Verify your email before using this feature' })
    }
    req.user = { id: user.id, email: user.email, role: user.user_metadata?.role === 'client' ? 'client' : 'freelancer' }
    return next()
  } catch {
    console.error('[api] Supabase session verification request failed')
    return res.status(503).json({ error: 'Unable to verify your session right now' })
  }
}

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'briefready-api' }))

app.post('/api/analyze', requireVerifiedUser, async (req, res) => {
  const parsed = z.object({ request: z.string().trim().min(20).max(20000) }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'A request of at least 20 characters is required' })
  try {
    return res.json(await analyzeRequest(parsed.data.request))
  } catch (error) {
    console.error(`[api] Analysis provider request failed: ${error.message}`)
    return res.status(502).json({ error: error.message || 'Unable to analyze request' })
  }
})

app.post('/api/project-invitations', requireVerifiedUser, async (req, res) => {
  if (req.user.role !== 'client') return res.status(403).json({ error: 'Only client accounts can share project briefs' })
  const parsed = z.object({
    freelancerEmail: z.string().trim().email().max(254),
    clientEmail: z.string().trim().email().max(254),
    clientPhone: z.string().trim().max(40).optional().default(''),
    projectTitle: z.string().trim().min(1).max(160),
    originalRequest: z.string().max(20000),
    requirements: z.array(z.object({
      classification: z.enum(['Confirmed', 'Ambiguous', 'Missing', 'Suggested']),
      text: z.string().max(1000),
    })).max(100),
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'A valid freelancer email and project title are required' })
  if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
    return res.status(503).json({ error: 'Project access is saved, but email delivery is not configured yet' })
  }

  const signInUrl = `${req.get('origin') || clientOrigins.values().next().value || 'http://localhost:5173'}/`
  try {
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD.replace(/\s/g, '') },
    })
    await transporter.sendMail({
      from: `BriefReady <${process.env.GMAIL_USER}>`,
      to: parsed.data.freelancerEmail,
      subject: `Project brief shared: ${parsed.data.projectTitle}`,
      text: [
          `A client shared the project brief “${parsed.data.projectTitle}” with you in BriefReady.`,
          '',
          'Client request',
          parsed.data.originalRequest,
          '',
          `Client email: ${parsed.data.clientEmail}`,
          ...(parsed.data.clientPhone ? [`Client phone: ${parsed.data.clientPhone}`] : []),
          '',
          'Requirements',
          ...parsed.data.requirements.map((requirement) => `• ${requirement.classification}: ${requirement.text}`),
          '',
          `Sign in to BriefReady with this email address to review the full brief: ${signInUrl}`,
      ].join('\n'),
    })
    return res.json({ sent: true })
  } catch (error) {
    return res.status(502).json({ error: mailProblem(error) })
  }
})

app.post('/api/project-replies', requireVerifiedUser, async (req, res) => {
  if (req.user.role !== 'freelancer') return res.status(403).json({ error: 'Only freelancers can email clients from a shared brief' })
  const parsed = z.object({
    clientEmail: z.string().trim().email().max(254),
    projectTitle: z.string().trim().min(1).max(160),
    message: z.string().trim().min(1).max(10000),
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'A client email and message are required' })
  if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
    return res.status(503).json({ error: 'Add GMAIL_USER and GMAIL_APP_PASSWORD to .env, then restart the server.' })
  }
  try {
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD.replace(/\s/g, '') },
    })
    await transporter.sendMail({
      from: `BriefReady <${process.env.GMAIL_USER}>`,
      to: parsed.data.clientEmail,
      subject: `BriefReady reply: ${parsed.data.projectTitle}`,
      text: `${parsed.data.message}\n\nSent by ${req.user.email} through BriefReady.`,
    })
    return res.json({ sent: true })
  } catch (error) {
    return res.status(502).json({ error: mailProblem(error) })
  }
})

app.listen(port, () => console.log(`BriefReady API running on http://localhost:${port}`))
