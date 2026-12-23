import { createAnthropicReader } from './anthropic.ts'
import { createOpenAICompatibleReader } from './openai-compatible.ts'
import type { ShelfieReader } from '../reader.ts'

export interface ReaderSecrets {
  provider: string | undefined
  model: string | undefined
  anthropicApiKey: string | undefined
  openAICompatibleBaseUrl: string | undefined
  openAICompatibleApiKey: string | undefined
}

function isSecureBaseUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return (
      url.protocol === 'https:' &&
      url.username === '' &&
      url.password === '' &&
      url.search === '' &&
      url.hash === ''
    )
  } catch {
    return false
  }
}

export function createConfiguredReader(secrets: ReaderSecrets): ShelfieReader | undefined {
  const model = secrets.model?.trim()
  if (!model) return undefined

  if (secrets.provider === 'anthropic') {
    const apiKey = secrets.anthropicApiKey?.trim()
    return apiKey ? createAnthropicReader({ apiKey, model }) : undefined
  }

  if (secrets.provider === 'openai-compatible') {
    const apiKey = secrets.openAICompatibleApiKey?.trim()
    const baseUrl = secrets.openAICompatibleBaseUrl?.trim()
    if (!apiKey || !baseUrl || !isSecureBaseUrl(baseUrl)) return undefined
    return createOpenAICompatibleReader({ apiKey, baseUrl, model })
  }

  return undefined
}
