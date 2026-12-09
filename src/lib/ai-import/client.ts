// The app's screenshot reader: the ai-import edge function through the app's one Supabase client
// (src/auth/client.ts), whose functions.invoke adds the signed-in user's token. No hand-made
// fetch: the app never contacts the AI provider itself.

import { getSupabaseClient } from '../../auth/client'
import { readScreenshot, type Invoke, type ReadScreenshot } from './read'

const invoke: Invoke = async (name, options) => {
  const { data, error } = await getSupabaseClient().functions.invoke(name, options)
  return { data, error }
}

export const readScreenshotWithApp: ReadScreenshot = (jpeg) => readScreenshot(jpeg, { invoke })
