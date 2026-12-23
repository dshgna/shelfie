import { describe, expect, it, vi } from 'vitest'
import { createOpenAICompatibleReader } from './openai-compatible'
import { testReaderContract } from '../testing/adapter-contract'

const STRUCTURED_ROWS = {
  rows: [{ name: 'Meadow Soap', brand: 'Green Field', size: '250 ml', count: 2 }],
}
const SAVED_REPLY = {
  choices: [
    {
      finish_reason: 'stop',
      message: { content: JSON.stringify(STRUCTURED_ROWS), refusal: null },
    },
  ],
  usage: { prompt_tokens: 19, completion_tokens: 8 },
}

testReaderContract(
  'OpenAI-compatible',
  (fetcher) =>
    createOpenAICompatibleReader({
      apiKey: 'invented-openai-key',
      baseUrl: 'https://provider.example/v1/',
      model: 'invented-model',
      fetcher,
    }),
  {
    success: SAVED_REPLY,
    unreadable: {
      choices: [{ finish_reason: 'stop', message: { content: 'not JSON', refusal: null } }],
      usage: {},
    },
    row: { name: 'Meadow Soap', brand: 'Green Field', size: '250 ml', count: 2 },
    usage: { inputTokens: 19, outputTokens: 8 },
  },
)

describe('OpenAI-compatible request adapter', () => {
  it('uses Chat Completions JSON Schema and base64 image input without forwarding caller data', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json(SAVED_REPLY))
    const reader = createOpenAICompatibleReader({
      apiKey: 'invented-openai-key',
      baseUrl: 'https://provider.example/v1/',
      model: 'invented-model',
      fetcher,
    })
    await reader.readItems({ kind: 'screenshot', image: '/9j/invented-base64' })
    await reader.readItems({ kind: 'text', text: 'Invented product text' })

    const request = fetcher.mock.calls[0]?.[1]
    expect(fetcher.mock.calls[0]?.[0]).toBe('https://provider.example/v1/chat/completions')
    expect(request?.headers).toEqual({
      authorization: 'Bearer invented-openai-key',
      'content-type': 'application/json',
    })
    const screenshotBody = JSON.parse(String(request?.body)) as {
      messages: Array<{
        role: string
        content: Array<{ type: string; image_url?: { url: string } }>
      }>
      response_format: { type: string; json_schema: { strict: boolean; schema: unknown } }
      store: boolean
    }
    expect(screenshotBody.messages[1]?.content[0]).toMatchObject({
      type: 'image_url',
      image_url: { url: 'data:image/jpeg;base64,/9j/invented-base64' },
    })
    expect(screenshotBody.response_format).toMatchObject({
      type: 'json_schema',
      json_schema: { strict: true, schema: { required: ['rows'] } },
    })
    expect(screenshotBody.store).toBe(false)

    const textBody = JSON.parse(String(fetcher.mock.calls[1]?.[1]?.body)) as {
      messages: Array<{ role: string; content: string }>
    }
    expect(textBody.messages[1]?.content).toContain('Invented product text')
    expect(JSON.stringify(textBody)).not.toContain('invented-openai-key')
  })

  it('retries one screenshot reply that has no usable JSON', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          choices: [{ finish_reason: 'stop', message: { content: 'not JSON' } }],
        }),
      )
      .mockResolvedValueOnce(Response.json(SAVED_REPLY))
    const reader = createOpenAICompatibleReader({
      apiKey: 'invented-openai-key',
      baseUrl: 'https://provider.example/v1',
      model: 'invented-model',
      fetcher,
    })
    const result = await reader.readItems({ kind: 'screenshot', image: '/9j/invented-base64' })
    expect(result.rows).toEqual(STRUCTURED_ROWS.rows)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })
})
