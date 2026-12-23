// Regenerates docs/gemini-prompt.md so it always matches what the app accepts. A test checks this.
import { writeFileSync } from 'node:fs'
import { promptDoc } from '../src/services/labels.ts'

writeFileSync(new URL('../docs/gemini-prompt.md', import.meta.url), promptDoc())
