require('dotenv').config()
const express = require('express')
const cors = require('cors')
const { z } = require('zod')
const { analyzeRequest } = require('./analysis')

const app = express()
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
    req.user = { id: user.id, email: user.email }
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

app.listen(port, () => console.log(`BriefReady API running on http://localhost:${port}`))
