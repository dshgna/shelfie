import { describe, expect, it, vi } from 'vitest'
import { createAnthropicReader } from './anthropic'
import { testReaderContract } from '../testing/adapter-contract'

const STRUCTURED_ROWS = {
  rows: [{ name: 'Meadow Soap', brand: 'Green Field', size: '250 ml', count: 2 }],
}
const SAVED_REPLY = {
  content: [{ type: 'text', text: JSON.stringify(STRUCTURED_ROWS) }],
  stop_reason: 'end_turn',
  usage: { input_tokens: 17, output_tokens: 9 },
}

testReaderContract(
  'Anthropic',
  (fetcher) =>
    createAnthropicReader({ apiKey: 'invented-anthropic-key', model: 'invented-model', fetcher }),
  {
    success: SAVED_REPLY,
    unreadable: { content: [{ type: 'text', text: 'not JSON' }], usage: {} },
    row: { name: 'Meadow Soap', brand: 'Green Field', size: '250 ml', count: 2 },
    usage: { inputTokens: 17, outputTokens: 9 },
  },
)

describe('Anthropic request adapter', () => {
  it('sends image or text with the shared versioned prompt and JSON schema', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json(SAVED_REPLY))
    const reader = createAnthropicReader({
      apiKey: 'invented-anthropic-key',
      model: 'invented-model',
      fetcher,
    })
    await reader.readItems({ kind: 'screenshot', image: '/9j/invented-base64' })
    await reader.readItems({ kind: 'text', text: 'Invented product text' })

    const screenshotRequest = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body)) as {
      messages: Array<{ content: Array<{ type: string; source?: { data: string } }> }>
      output_config: { format: { type: string; schema: unknown } }
    }
    expect(fetcher.mock.calls[0]?.[0]).toBe('https://api.anthropic.com/v1/messages')
    expect(fetcher.mock.calls[0]?.[1]?.headers).toEqual({
      'content-type': 'application/json',
      'x-api-key': 'invented-anthropic-key',
      'anthropic-version': '2026-10-21',
    })
    expect(screenshotRequest.messages[0]?.content[0]).toMatchObject({
      type: 'image',
      source: { data: '/9j/invented-base64' },
    })
    expect(screenshotRequest.output_config.format.type).toBe('json_schema')
    expect(screenshotRequest.output_config.format.schema).toMatchObject({
      required: ['rows'],
    })

    const textRequest = JSON.parse(String(fetcher.mock.calls[1]?.[1]?.body)) as {
      messages: Array<{ content: Array<{ text?: string }> }>
    }
    expect(textRequest.messages[0]?.content[0]?.text).toContain('Invented product text')
  })

  it('retries one screenshot reply that has no usable JSON, but not a refusal', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ content: [], usage: {} }))
      .mockResolvedValueOnce(Response.json(SAVED_REPLY))
    const reader = createAnthropicReader({
      apiKey: 'invented-anthropic-key',
      model: 'invented-model',
      fetcher,
    })
    const result = await reader.readItems({ kind: 'screenshot', image: '/9j/invented-base64' })
    expect(result.rows).toEqual(STRUCTURED_ROWS.rows)
    expect(fetcher).toHaveBeenCalledTimes(2)

    const refusalFetch = vi.fn<typeof fetch>(async () =>
      Response.json({ content: [], stop_reason: 'refusal', usage: {} }),
    )
    await expect(
      createAnthropicReader({
        apiKey: 'invented-anthropic-key',
        model: 'invented-model',
        fetcher: refusalFetch,
      }).readItems({ kind: 'screenshot', image: '/9j/invented-base64' }),
    ).rejects.toMatchObject({ reason: 'unreadable' })
    expect(refusalFetch).toHaveBeenCalledTimes(1)
  })
})
