import { INPUT_INSTRUCTIONS, ROWS_JSON_SCHEMA, SYSTEM_INSTRUCTIONS } from '../prompt_v1.ts'
import {
  ReaderFailure,
  rowsFromStructuredOutput,
  tokenCount,
  type ReadItemsInput,
  type ReaderResult,
  type ShelfieReader,
} from '../reader.ts'

const SCREENSHOT_MAX_TOKENS = 8000
const TEXT_MAX_TOKENS = 1200
const TIMEOUT_MS = 60_000

interface OpenAIReply {
  choices?: unknown
  usage?: { prompt_tokens?: unknown; completion_tokens?: unknown }
}

function requestBody(model: string, input: ReadItemsInput) {
  const content =
    input.kind === 'screenshot'
      ? [
          {
            type: 'image_url',
            image_url: { url: `data:image/jpeg;base64,${input.image}` },
          },
          { type: 'text', text: INPUT_INSTRUCTIONS.screenshot },
        ]
      : `${INPUT_INSTRUCTIONS.text}\n\n${input.text}`
  return {
    model,
    messages: [
      { role: 'system', content: SYSTEM_INSTRUCTIONS },
      { role: 'user', content },
    ],
    max_completion_tokens: input.kind === 'screenshot' ? SCREENSHOT_MAX_TOKENS : TEXT_MAX_TOKENS,
    response_format: {
      type: 'json_schema',
      json_schema: {
        name: 'shelfie_raw_rows_v1',
        strict: true,
        schema: ROWS_JSON_SCHEMA,
      },
    },
    store: false,
  }
}

function failureForStatus(status: number): ReaderFailure {
  if (status === 429) return new ReaderFailure('rate_limited')
  if (status === 413) return new ReaderFailure('too_large')
  return new ReaderFailure('upstream')
}

function parseReply(value: unknown): ReaderResult | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
  const reply = value as OpenAIReply
  if (!Array.isArray(reply.choices)) return undefined
  const choice = reply.choices[0] as { finish_reason?: unknown; message?: unknown } | undefined
  if (!choice || typeof choice.message !== 'object' || choice.message === null) return undefined
  const message = choice.message as { content?: unknown; refusal?: unknown }
  if (
    typeof message.refusal === 'string' ||
    choice.finish_reason === 'length' ||
    choice.finish_reason === 'content_filter'
  ) {
    console.error('ai-import: no report (unreadable)')
    throw new ReaderFailure('unreadable')
  }
  if (typeof message.content !== 'string') return undefined
  let structured: unknown
  try {
    structured = JSON.parse(message.content)
  } catch {
    return undefined
  }
  const rows = rowsFromStructuredOutput(structured)
  if (!rows) return undefined
  return {
    rows,
    usage: {
      inputTokens: tokenCount(reply.usage?.prompt_tokens),
      outputTokens: tokenCount(reply.usage?.completion_tokens),
    },
  }
}

function endpoint(baseUrl: string): string {
  const normalized = baseUrl.trim().replace(/\/+$/, '')
  return `${normalized}/chat/completions`
}

export function createOpenAICompatibleReader({
  apiKey,
  baseUrl,
  model,
  fetcher = fetch,
}: {
  apiKey: string
  baseUrl: string
  model: string
  fetcher?: typeof fetch
}): ShelfieReader {
  const url = endpoint(baseUrl)
  return {
    async readItems(input) {
      let usage = { inputTokens: 0, outputTokens: 0 }
      const attempts = input.kind === 'screenshot' ? 2 : 1
      for (let attempt = 0; attempt < attempts; attempt += 1) {
        let response: Response
        try {
          response = await fetcher(url, {
            method: 'POST',
            headers: {
              authorization: `Bearer ${apiKey}`,
              'content-type': 'application/json',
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
          typeof (body as OpenAIReply).usage === 'object'
        ) {
          const currentUsage = (body as OpenAIReply).usage
          usage = {
            inputTokens: usage.inputTokens + tokenCount(currentUsage?.prompt_tokens),
            outputTokens: usage.outputTokens + tokenCount(currentUsage?.completion_tokens),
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
