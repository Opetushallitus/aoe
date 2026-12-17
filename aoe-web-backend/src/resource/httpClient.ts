import { setTimeout as delay } from 'node:timers/promises'
import * as log from '@util/winstonLogger'
import { z } from 'zod'

class HttpResponseError extends Error {
  readonly status: number

  constructor(url: string, response: Response) {
    super(
      `Error getting data from ${url}: responded with HTTP ${response.status} ${response.statusText}`
    )
    this.status = response.status
  }
}

const isRetryable = (error: unknown): boolean => {
  if (error instanceof HttpResponseError) {
    return error.status === 408 || error.status === 429 || error.status >= 500
  }

  return error instanceof TypeError || (error instanceof Error && error.name === 'TimeoutError')
}

// Each attempt must start a fresh request and consume its body, which can also time out.
export const withHttpRetries = <T>(
  url: string,
  operation: (url: string) => Promise<T>,
  maxRetries = 3
): Promise<T> => {
  const attempt = async (retries: number): Promise<T> => {
    try {
      return await operation(url)
    } catch (error) {
      if (retries >= maxRetries || !isRetryable(error)) {
        throw error
      }

      const waitMs = 5000 * 2 ** retries + Math.floor(Math.random() * 1000)
      log.warn(`Retrying ${url} (${retries + 1}/${maxRetries}) in ${waitMs} ms`, error)
      await delay(waitMs)
      return attempt(retries + 1)
    }
  }

  return attempt(0)
}

const request = async (
  url: string,
  accept: string,
  headers: Record<string, string>
): Promise<Response> => {
  const response = await fetch(url, {
    headers: { Accept: accept, ...headers },
    signal: AbortSignal.timeout(60_000)
  })

  if (!response.ok) {
    // Release the connection: an unread body keeps its socket checked out until GC.
    await response.body?.cancel()
    throw new HttpResponseError(url, response)
  }

  return response
}

export const fetchJson = async <T>(
  url: string,
  schema: z.ZodType<T>,
  headers: Record<string, string> = {}
): Promise<T> => {
  const response = await request(url, 'application/json', headers)
  const data: unknown = await response.json()
  const parsed = schema.safeParse(data)

  if (!parsed.success) {
    throw new Error(`Unusable data from ${url}: ${z.prettifyError(parsed.error)}`)
  }

  return parsed.data
}

export const fetchStream = async (
  url: string,
  accept: string,
  headers: Record<string, string> = {}
): Promise<ReadableStream<Uint8Array>> => {
  const response = await request(url, accept, headers)

  if (!response.body) {
    throw new Error(`Error getting data from ${url}: responded without a body`)
  }

  return response.body
}
