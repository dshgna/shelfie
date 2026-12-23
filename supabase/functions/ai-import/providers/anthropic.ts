import { INPUT_INSTRUCTIONS, ROWS_JSON_SCHEMA, SYSTEM_INSTRUCTIONS } from '../prompt_v1.ts'
import {
  ReaderFailure,
  rowsFromStructuredOutput,
  tokenCount,
  type ReadItemsInput,
  type ReaderResult,
  type ShelfieReader,
} from '../reader.ts'

const ENDPOINT = 'https://api.anthropic.com/v1/messages'
const API_VERSION = '2026-10-21'
const SCREENSHOT_MAX_TOKENS = 8000
const TEXT_MAX_TOKENS = 1200
const TIMEOUT_MS = 60_000

interface AnthropicReply {
  content?: unknown
  stop_reason?: unknown
  usage?: { input_tokens?: unknown; output_tokens?: unknown }
}

function requestBody(model: string, input: ReadItemsInput) {
  const content =
    input.kind === 'screenshot'
      ? [
          {
            type: 'image',
            source: { type: 'base64', media_type: 'image/jpeg', data: input.image },
          },
          { type: 'text', text: INPUT_INSTRUCTIONS.screenshot },
        ]
      : [{ type: 'text', text: `${INPUT_INSTRUCTIONS.text}\n\n${input.text}` }]
  return {
    model,
    max_tokens: input.kind === 'screenshot' ? SCREENSHOT_MAX_TOKENS : TEXT_MAX_TOKENS,
    system: SYSTEM_INSTRUCTIONS,
    messages: [{ role: 'user', content }],
    output_config: { format: { type: 'json_schema', schema: ROWS_JSON_SCHEMA } },
  }
}

function failureForStatus(status: number): ReaderFailure {
  if (status === 429) return new ReaderFailure('rate_limited')
  if (status === 413) return new ReaderFailure('too_large')
  return new ReaderFailure('upstream')
}

function parseReply(value: unknown): ReaderResult | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
  const reply = value as AnthropicReply
  if (reply.stop_reason === 'max_tokens' || reply.stop_reason === 'refusal') {
    console.error('ai-import: no report (unreadable)')
    throw new ReaderFailure('unreadable')
  }
  if (!Array.isArray(reply.content)) return undefined
  const textBlock = reply.content.find(
    (block): block is { type: 'text'; text: string } =>
      typeof block === 'object' &&
      block !== null &&
      !Array.isArray(block) &&
      (block as { type?: unknown }).type === 'text' &&
      typeof (block as { text?: unknown }).text === 'string',
  )
  if (!textBlock) return undefined
  let structured: unknown
  try {
    structured = JSON.parse(textBlock.text)
  } catch {
    return undefined
  }
  const rows = rowsFromStructuredOutput(structured)
  if (!rows) return undefined
  return {
    rows,
    usage: {
      inputTokens: tokenCount(reply.usage?.input_tokens),
      outputTokens: tokenCount(reply.usage?.output_tokens),
    },
  }
}

export function createAnthropicReader({
  apiKey,
  model,
  fetcher = fetch,
}: {
  apiKey: string
  model: string
  fetcher?: typeof fetch
}): ShelfieReader {
  return {
    async readItems(input) {
      let usage = { inputTokens: 0, outputTokens: 0 }
      const attempts = input.kind === 'screenshot' ? 2 : 1
      for (let attempt = 0; attempt < attempts; attempt += 1) {
        let response: Response
        try {
          response = await fetcher(ENDPOINT, {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'x-api-key': apiKey,
              'anthropic-version': API_VERSION,
            },
            body: JSON.stringify(requestBody(model, input)),
            signal: AbortSignal.timeout(TIMEOUT_MS),
          })
        } catch {
          throw new ReaderFailure('upstream')
        }
        if (!response.ok) throw failureForStatus(response.status)

        let body: unknown
        try {
          body = await response.json()
        } catch {
          body = undefined
        }
        if (
          typeof body === 'object' &&
          body !== null &&
          !Array.isArray(body) &&
          typeof (body as AnthropicReply).usage === 'object'
        ) {
          const currentUsage = (body as AnthropicReply).usage
          usage = {
            inputTokens: usage.inputTokens + tokenCount(currentUsage?.input_tokens),
            outputTokens: usage.outputTokens + tokenCount(currentUsage?.output_tokens),
          }
        }
        try {
          const result = parseReply(body)
          if (result) {
            return {
              rows: result.rows,
              usage: {
                inputTokens: usage.inputTokens,
                outputTokens: usage.outputTokens,
              },
            }
          }
        } catch (error) {
          if (error instanceof ReaderFailure) throw error
          throw new ReaderFailure('unreadable')
        }
        console.error('ai-import: no report (unreadable)')
      }
      throw new ReaderFailure('unreadable')
    },
  }
}
