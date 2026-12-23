import { z } from 'zod'
import { TAXONOMY } from '../data/taxonomy.ts'
import { applyMachineTags } from '../model/garment.ts'
import { MATERIALS, PATTERNS, type Garment } from '../model/schema.ts'
import { cleanColours, Label } from './gemini.ts'

export const CHAT_BATCH = 10
/** Prompt for the ordinary Gemini app. No API key involved. */
export function chatPrompt(): string {
  return `You are labelling photos of clothes for a wardrobe app. I will upload up to ${CHAT_BATCH} photos at a time, one item per photo.

Reply with ONLY one JSON code block: an array with exactly one object per photo. No other text.

Each object needs these fields:
- "file": the item number stamped in the corner of the photo, such as "item-012". If there is no stamp, use the exact filename, such as "IMG_2041.jpg". If you can see neither, use "unknown". Never invent a filename.
- "type": one id from the list at the end. Use the closest match.
- "name": a short plain name with the colour, such as "Navy linen shirt". No brand guesses.
- "colours": 1 to 3 real fabric colours, largest first, as {"name": "navy", "hex": "#232f4f", "share": 0.9}. Allow for shadows and warm indoor light. Shares add up to 1. Ignore the background.
- "pattern": one of ${PATTERNS.join(', ')}
- "material": one of ${MATERIALS.join(', ')}. Use "other" if you cannot tell.
- "formality": 0 gym, 1 lounge, 2 casual, 3 smart casual, 4 formal, 5 ceremonial. Decimals are fine.
- "confidence": 0 to 1, how sure you are of the type.

Example:
[{"file":"item-012","type":"casualshirt","name":"Navy linen shirt","colours":[{"name":"navy","hex":"#232f4f","share":1}],"pattern":"solid","material":"linen","formality":3,"confidence":0.95}]

When I upload more photos, reply in the same format for the new photos only.

Allowed types (id: meaning):
${TAXONOMY.filter((t) => t.slot !== 'basic').map((t) => `${t.id}: ${t.label}`).join('\n')}`
}

const ChatLabel = Label.extend({ file: z.string().min(1).max(260), confidence: z.number().min(0).max(1).default(0.8) })
export type ChatLabel = z.infer<typeof ChatLabel>
export interface ParsedLabels { labels: ChatLabel[]; problems: string[] }

/** Find every JSON array in the pasted text, so several replies can be pasted at once. */
export function parseLabels(text: string): ParsedLabels {
  const labels: ChatLabel[] = [], problems: string[] = []
  const clean = text.replace(/[\u201c\u201d]/g, '"').replace(/\u00a0/g, ' ')
  let found = 0
  for (let i = 0; i < clean.length; i++) {
    if (clean[i] !== '[') continue
    let depth = 0, quoted = false, end = -1
    for (let j = i; j < clean.length; j++) {
      const c = clean[j]
      if (quoted) { if (c === '\\') j++; else if (c === '"') quoted = false } else if (c === '"') quoted = true
      else if (c === '[') depth++
      else if (c === ']' && --depth === 0) { end = j; break }
    }
    if (end < 0) { problems.push('The last reply looks cut off. Copy it again, including the final ].'); break }
    let data: unknown
    try { data = JSON.parse(clean.slice(i, end + 1).replace(/,\s*([\]}])/g, '$1')) } catch { continue }
    if (!Array.isArray(data) || !data.some((x) => typeof x === 'object' && x !== null && 'type' in x)) continue
    found++
    for (const [n, row] of data.entries()) {
      const p = ChatLabel.safeParse(row)
      if (p.success) labels.push(p.data)
      else { const f = z.object({ file: z.string() }).safeParse(row); problems.push(`${f.success ? f.data.file : `Entry ${n + 1}`}: ${p.error.issues[0]?.path.join('.') || 'entry'} is not valid.`) }
    }
    i = end
  }
  if (found === 0 && problems.length === 0) problems.push('No labels found. Paste the whole reply, including the square brackets.')
  return { labels, problems }
}

const stem = (f: string): string => f.trim().toLowerCase().replace(/^.*[\\/]/, '').replace(/\.(jpe?g|png|webp|hei[cf]|avif)$/, '')
export const refName = (ref: number): string => `item-${String(ref).padStart(3, '0')}`
export interface LabelMatch { label: ChatLabel; garment: Garment }
/** Match by stamped number or filename only. Order is never used, because a skipped photo would mislabel everything after it. */
export function matchLabels(labels: readonly ChatLabel[], closet: readonly Garment[]): { matches: LabelMatch[]; unmatched: ChatLabel[] } {
  const matches: LabelMatch[] = [], unmatched: ChatLabel[] = []
  const used = new Set<string>()
  for (const label of labels) {
    const s = stem(label.file)
    const num = /^(?:item)?[\s_#-]*0*(\d{1,4})$/.exec(s)
    const files = closet.filter((g) => g.sourceFile && stem(g.sourceFile) === s)
    const hits = files.length > 0 ? files : num ? closet.filter((g) => g.photoId && g.ref === Number(num[1])) : []
    const g = hits.length === 1 ? hits[0]! : null
    if (!g || used.has(g.id)) unmatched.push(label); else { used.add(g.id); matches.push({ label, garment: g }) }
  }
  return { matches, unmatched }
}
export const applyLabel = ({ label, garment }: LabelMatch): Garment => {
  const { file: _file, confidence, colours, ...rest } = label
  void _file
  return applyMachineTags(garment, { ...rest, colours: cleanColours(colours) }, 'llm', Math.max(0.31, confidence))
}

export const promptDoc = (): string => `# Label your photos with Gemini

Use this after adding your photos to the app. No API key is needed.

1. In the app, open **Closet**, then **Label with Gemini**, and click **Download numbered copies**.
2. Extract the zip. Each \`batch\` folder holds up to ${CHAT_BATCH} photos.
3. Start a new Gemini chat, paste the prompt below, attach the first batch and send it.
4. Copy the whole reply into the box in the app, check the labels, and click **Save**.
5. Attach the next batch in the same chat. Repeat until done.

The reply is JSON. You do not need to save it as a file.

## The prompt

\`\`\`text
${chatPrompt()}
\`\`\`
`
