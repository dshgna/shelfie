// Provider selection and credentials stay in this Edge Function. The app always calls ai-import
// with the same request and never receives provider details.
import { createImportState, handleImport, parseOrigins } from './logic.ts'
import { createConfiguredReader } from './providers/create-reader.ts'

const model = Deno.env.get('AI_IMPORT_MODEL')
const reader = createConfiguredReader({
  provider: Deno.env.get('AI_IMPORT_PROVIDER'),
  model,
  anthropicApiKey: Deno.env.get('ANTHROPIC_API_KEY'),
  openAICompatibleBaseUrl: Deno.env.get('OPENAI_COMPATIBLE_BASE_URL'),
  openAICompatibleApiKey: Deno.env.get('OPENAI_COMPATIBLE_API_KEY'),
})
const state = createImportState()
const appOrigins = parseOrigins(Deno.env.get('APP_ORIGINS'))

Deno.serve((request) =>
  handleImport(request, {
    reader,
    model,
    now: Date.now,
    appOrigins,
    state,
  }),
)
