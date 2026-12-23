import { describe, expect, it } from 'vitest'
import { createConfiguredReader } from './create-reader'

const COMMON = {
  model: 'invented-model',
  anthropicApiKey: 'invented-anthropic-key',
  openAICompatibleBaseUrl: 'https://provider.example/v1',
  openAICompatibleApiKey: 'invented-openai-key',
}

describe('configured AI reader selection', () => {
  it('selects only the explicitly configured provider', () => {
    expect(createConfiguredReader({ ...COMMON, provider: 'anthropic' })).toBeDefined()
    expect(createConfiguredReader({ ...COMMON, provider: 'openai-compatible' })).toBeDefined()
    expect(createConfiguredReader({ ...COMMON, provider: undefined })).toBeUndefined()
    expect(createConfiguredReader({ ...COMMON, provider: 'unknown' })).toBeUndefined()
  })

  it('does not fall back when the selected provider is missing configuration', () => {
    expect(
      createConfiguredReader({
        ...COMMON,
        provider: 'anthropic',
        anthropicApiKey: undefined,
      }),
    ).toBeUndefined()
    expect(
      createConfiguredReader({
        ...COMMON,
        provider: 'openai-compatible',
        openAICompatibleApiKey: undefined,
      }),
    ).toBeUndefined()
    expect(
      createConfiguredReader({
        ...COMMON,
        provider: 'openai-compatible',
        openAICompatibleBaseUrl: 'http://provider.example/v1',
      }),
    ).toBeUndefined()
  })
})
