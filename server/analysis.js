const { z } = require('zod')

const analysisSchema = z.object({
  confirmedRequirements: z.array(z.object({ text: z.string(), sourceQuote: z.string().nullish(), detail: z.string() })),
  ambiguousRequirements: z.array(z.object({ text: z.string(), sourceQuote: z.string().nullish(), detail: z.string() })),
  missingInformation: z.array(z.object({ text: z.string(), detail: z.string() })),
  suggestions: z.array(z.object({ text: z.string(), detail: z.string() })),
  clarificationQuestions: z.array(z.string()),
  deliverables: z.array(z.string()),
})

function fallbackAnalysis(request) {
  const source = request.trim()
  const lower = source.toLowerCase()
  const confirmedRequirements = []
  const ambiguousRequirements = []

  const addConfirmed = (text, quote, detail) => confirmedRequirements.push({ text, sourceQuote: quote, detail })
  if (lower.includes('website') || lower.includes('web')) addConfirmed('A responsive website', source.match(/.{0,20}(website|web).{0,38}/i)?.[0].trim(), 'The request names a web presence. The final page count still needs confirmation.')
  if (lower.includes('product')) addConfirmed('Product pages or a product catalog', source.match(/.{0,22}product.{0,42}/i)?.[0].trim(), 'Product content is explicitly mentioned in the request.')
  if (lower.includes('contact')) addConfirmed('A way for customers to contact the business', source.match(/.{0,22}contact.{0,35}/i)?.[0].trim(), 'Contact functionality is requested; the preferred channel is still open.')
  if (lower.includes('dashboard')) addConfirmed('A dashboard for the intended team', source.match(/.{0,22}dashboard.{0,42}/i)?.[0].trim(), 'The request names a dashboard but does not yet define the data model or roles.')
  if (lower.includes('reserve') || lower.includes('booking')) addConfirmed('A reservation or booking path', source.match(/.{0,20}(reserve|booking).{0,40}/i)?.[0].trim(), 'A booking experience is requested; the provider and rules need confirmation.')
  if (lower.includes('modern') || lower.includes('professional') || lower.includes('warm') || lower.includes('simple')) ambiguousRequirements.push({ text: 'A specific visual tone', sourceQuote: source.match(/.{0,24}(modern|professional|warm|simple).{0,26}/i)?.[0].trim(), detail: 'Words that describe a feeling need a reference, examples, or a short design direction.' })
  if (lower.includes('quick') || lower.includes('fast') || lower.includes('soon')) ambiguousRequirements.push({ text: 'A fast delivery timeline', sourceQuote: source.match(/.{0,20}(quick|fast|soon).{0,30}/i)?.[0].trim(), detail: 'The urgency is clear, but no date or milestone has been specified.' })

  return {
    confirmedRequirements,
    ambiguousRequirements,
    missingInformation: [{ text: 'Exact scope and content responsibility', detail: 'The request does not provide enough detail to confirm page count, content ownership, or handoff expectations.' }],
    suggestions: [{ text: 'A lightweight search or filter experience', detail: 'A possible enhancement based on the need to help users find information quickly. This remains a proposal until approved.' }],
    clarificationQuestions: ['What does the first release need to include?', 'Do you have visual references or existing brand assets?', 'Who will provide the copy, imagery, and other content?'],
    deliverables: ['Project scope and requirements', 'Responsive experience', 'Content and asset checklist', 'Review-ready specification'],
  }
}

async function analyzeRequest(request) {
  if (process.env.GEMINI_API_KEY) {
    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'
    const responseSchema = {
      type: 'OBJECT',
      properties: {
        confirmedRequirements: { type: 'ARRAY', items: { type: 'OBJECT', properties: { text: { type: 'STRING' }, sourceQuote: { type: 'STRING' }, detail: { type: 'STRING' } }, required: ['text', 'detail'] } },
        ambiguousRequirements: { type: 'ARRAY', items: { type: 'OBJECT', properties: { text: { type: 'STRING' }, sourceQuote: { type: 'STRING' }, detail: { type: 'STRING' } }, required: ['text', 'detail'] } },
        missingInformation: { type: 'ARRAY', items: { type: 'OBJECT', properties: { text: { type: 'STRING' }, detail: { type: 'STRING' } }, required: ['text', 'detail'] } },
        suggestions: { type: 'ARRAY', items: { type: 'OBJECT', properties: { text: { type: 'STRING' }, detail: { type: 'STRING' } }, required: ['text', 'detail'] } },
        clarificationQuestions: { type: 'ARRAY', items: { type: 'STRING' } },
        deliverables: { type: 'ARRAY', items: { type: 'STRING' } },
      },
      required: ['confirmedRequirements', 'ambiguousRequirements', 'missingInformation', 'suggestions', 'clarificationQuestions', 'deliverables'],
    }
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: 'Analyze project requests without inventing facts. Preserve exact source quotes only when they appear in the request. Classify facts as confirmed, ambiguous, missing, or suggested. Return only the requested JSON object.' }] },
        contents: [{ role: 'user', parts: [{ text: request }] }],
        generationConfig: { temperature: 0.2, responseMimeType: 'application/json', responseSchema },
      }),
    })
    if (!response.ok) throw new Error(`Gemini analysis failed with status ${response.status}`)
    const body = await response.json()
    const text = body.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('')
    const parsed = analysisSchema.parse(JSON.parse(text || '{}'))
    return { mode: 'gemini', data: parsed }
  }

  if (!process.env.OPENAI_API_KEY) return { mode: 'demo', data: fallbackAnalysis(request) }

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: 'Analyze project requests without inventing facts. Return JSON with arrays named confirmedRequirements, ambiguousRequirements, missingInformation, suggestions, clarificationQuestions, and deliverables. Each requirement includes text, detail, and sourceQuote only when the exact quote exists.' }, { role: 'user', content: request }],
    }),
  })
  if (!response.ok) throw new Error(`AI analysis failed with status ${response.status}`)
  const body = await response.json()
  const parsed = analysisSchema.parse(JSON.parse(body.choices?.[0]?.message?.content || '{}'))
  return { mode: 'openai', data: parsed }
}

module.exports = { analyzeRequest, analysisSchema, fallbackAnalysis }
