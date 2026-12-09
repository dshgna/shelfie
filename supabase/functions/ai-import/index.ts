// AI import for Upload screenshots (Supabase edge function, Deno). The logic is in ./logic.ts and
// tested with Vitest; this file only wires it to Deno and makes the provider's client. It reads
// the products in one screenshot and answers with a small fixed shape: see logic.ts.
//
// Environment (set with `supabase secrets set`): ANTHROPIC_API_KEY (the provider key),
// AI_IMPORT_MODEL (the model id) and APP_ORIGINS (the origins CORS allows, comma-separated).
// Without the key or the model it answers 503 "unavailable". Deployed with JWT verification on
// (supabase/config.toml): only signed-in Shelfie users can call it. The SDK is pinned in deno.json.
//
// Privacy: sends the provider only the picture and fixed instructions; never logs the picture,
// the reply, the user, the IP, headers or bodies (the SDK's own logging is off). Keeps no record:
// the throttles are in memory, per instance.
import Anthropic from '@anthropic-ai/sdk'
import {
  PROVIDER_MAX_RETRIES,
  PROVIDER_TIMEOUT_MS,
  createImportState,
  handleImport,
  parseOrigins,
} from './logic.ts'

const apiKey = Deno.env.get('ANTHROPIC_API_KEY')
const client = apiKey
  ? new Anthropic({
      apiKey,
      maxRetries: PROVIDER_MAX_RETRIES,
      timeout: PROVIDER_TIMEOUT_MS,
      logLevel: 'off',
    })
  : undefined
const state = createImportState()
const appOrigins = parseOrigins(Deno.env.get('APP_ORIGINS'))
const model = Deno.env.get('AI_IMPORT_MODEL')

Deno.serve((request) =>
  handleImport(request, {
    createMessage: client ? (params) => client.messages.create(params) : undefined,
    model,
    now: Date.now,
    appOrigins,
    state,
  }),
)
