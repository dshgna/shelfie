// Barcode lookup for the phone app (Supabase edge function, Deno). The logic is in ./logic.ts and
// tested with Vitest; this file only wires it to Deno. It asks Open Food Facts' universal product
// endpoint for one barcode number and answers with a small fixed shape: see logic.ts.
//
// Environment: APP_ORIGINS (the origins CORS allows, comma-separated, set with `supabase secrets
// set`). Open Food Facts needs no key. Deployed with JWT verification on (supabase/config.toml):
// only signed-in Shelfie users can call it.
//
// Privacy: forwards only the barcode number; never logs the barcode, the user, the IP, headers
// or bodies. Keeps no record: the cache and throttles are in memory, per instance.
import { createLookupState, handleLookup, parseOrigins } from './logic.ts'

const state = createLookupState()
const appOrigins = parseOrigins(Deno.env.get('APP_ORIGINS'))

Deno.serve((request) =>
  handleLookup(request, {
    fetch: (url, init) => fetch(url, init),
    now: Date.now,
    appOrigins,
    state,
  }),
)
