// Authenticated page reader: only the requested public URL is fetched. The logic validates each
// address and redirect; this wrapper supplies DNS, fetch and the existing barcode lookup logic.
import { createLookupState, askOpenFoodFacts } from '../barcode-lookup/logic.ts'
import { createReadLinkState, handleReadLink, parseOrigins } from './logic.ts'

const state = createReadLinkState()
const barcodeState = createLookupState()
const appOrigins = parseOrigins(Deno.env.get('APP_ORIGINS'))

Deno.serve((request) =>
  handleReadLink(request, {
    fetch: (url, init) => fetch(url, init),
    resolve: async (hostname) => {
      const results = await Promise.allSettled([
        Deno.resolveDns(hostname, 'A'),
        Deno.resolveDns(hostname, 'AAAA'),
      ])
      return results.flatMap((result) => (result.status === 'fulfilled' ? result.value : []))
    },
    lookupBarcode: (code) =>
      askOpenFoodFacts(code, {
        fetch: (url, init) => fetch(url, init),
        now: Date.now,
        appOrigins,
        state: barcodeState,
      }),
    now: Date.now,
    appOrigins,
    state,
  }),
)
