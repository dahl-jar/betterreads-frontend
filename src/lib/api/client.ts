import { z } from 'zod'

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8080'

const REQUEST_ID_HEADER = 'X-Request-Id'

const DEFAULT_REQUEST_TIMEOUT_MS = 10_000

const RETRY_BACKOFF_MS = [150, 400] as const

const MAX_ATTEMPTS = RETRY_BACKOFF_MS.length + 1

const IDEMPOTENT_METHODS = new Set(['GET', 'PUT', 'DELETE'])

const RETRYABLE_STATUSES = new Set([502, 503, 504])

const pageMetaSchema = z.object({
  total: z.number(),
  offset: z.number(),
  limit: z.number(),
})

type PageMeta = z.infer<typeof pageMetaSchema>

type Page<T> = {
  data: T
  meta: PageMeta
}

type Envelope = {
  data: unknown
  meta?: unknown
}

const envelopeSchema = z.record(z.string(), z.unknown())

function parseEnvelope(value: unknown): Envelope {
  const envelope = envelopeSchema.parse(value)
  if (!Object.hasOwn(envelope, 'data')) {
    throw new Error('API response is missing data')
  }

  if (envelope.meta === undefined) {
    return { data: envelope.data }
  }

  return { data: envelope.data, meta: envelope.meta }
}

export class ApiError extends Error {
  readonly status: number
  readonly requestId: string | undefined

  constructor(status: number, requestId: string | undefined, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.requestId = requestId
  }
}

type RequestOptions = {
  signal?: AbortSignal
  retry?: boolean
  refresh?: boolean
}

type RefreshHandler = () => Promise<void>

let sessionVersion = 0

export function readSessionVersion(): number {
  return sessionVersion
}

export function advanceSessionVersion(): void {
  sessionVersion += 1
}

let refreshHandler: RefreshHandler | undefined

export function setRefreshHandler(handler: RefreshHandler | undefined): void {
  refreshHandler = handler
}

function buildHeaders(method: string): Headers {
  const headers = new Headers({ Accept: 'application/json' })
  if (method !== 'GET') {
    headers.set('Content-Type', 'application/json')
  }
  return headers
}

let inFlightRefresh: Promise<void> | undefined

function shareRefresh(handler: RefreshHandler): Promise<void> {
  if (inFlightRefresh === undefined) {
    inFlightRefresh = handler().finally(() => {
      inFlightRefresh = undefined
    })
  }
  return inFlightRefresh
}

type TimedRequestOptions = {
  requestOptions: RequestOptions
  cleanup: () => void
}

function addDefaultTimeout(options: RequestOptions): TimedRequestOptions {
  const controller = new AbortController()
  const callerSignal = options.signal
  const abortFromCaller = () => controller.abort(callerSignal?.reason)
  const timeout = setTimeout(() => controller.abort(), DEFAULT_REQUEST_TIMEOUT_MS)

  if (callerSignal?.aborted) {
    abortFromCaller()
  } else {
    callerSignal?.addEventListener('abort', abortFromCaller, { once: true })
  }

  return {
    requestOptions: { ...options, signal: controller.signal },
    cleanup: () => {
      clearTimeout(timeout)
      callerSignal?.removeEventListener('abort', abortFromCaller)
    },
  }
}

type SuccessBody = 'envelope' | 'ignore'

async function refreshForSession(version: number): Promise<boolean> {
  const handler = refreshHandler
  if (!handler || version !== readSessionVersion()) {
    return false
  }
  try {
    await shareRefresh(handler)
  } catch (error: unknown) {
    if (version === readSessionVersion()) {
      throw error
    }
    return false
  }
  return true
}

async function request(
  path: string,
  method: string,
  options: RequestOptions,
  body?: unknown,
  successBody: SuccessBody = 'envelope',
): Promise<Envelope> {
  const serializedBody = body === undefined ? undefined : JSON.stringify(body)
  const { requestOptions, cleanup } = addDefaultTimeout(options)

  try {
    const version = readSessionVersion()
    const send = () => sendWithRetry(path, method, requestOptions, serializedBody, version)
    let response = await send()
    if (
      response.status === 401 &&
      options.refresh !== false &&
      (await refreshForSession(version)) &&
      version === readSessionVersion()
    ) {
      response = await send()
    }

    if (!response.ok) {
      throw await toApiError(path, response)
    }

    if (response.status === 204 || successBody === 'ignore') {
      return { data: undefined }
    }
    return parseEnvelope(await response.json())
  } finally {
    cleanup()
  }
}

async function toApiError(path: string, response: Response): Promise<ApiError> {
  const requestId = response.headers.get(REQUEST_ID_HEADER) ?? undefined
  const fallback = `Request to ${path} failed with ${response.status}`

  const problem = await readProblem(response)
  if (problem === undefined) {
    return new ApiError(response.status, requestId, fallback)
  }

  const message = typeof problem.detail === 'string' ? problem.detail : fallback
  return new ApiError(response.status, requestId, message)
}

const problemSchema = z.object({
  detail: z.unknown().optional(),
})

type Problem = z.infer<typeof problemSchema>

async function readProblem(response: Response): Promise<Problem | undefined> {
  const contentType = response.headers.get('Content-Type') ?? ''
  if (!contentType.includes('json')) {
    return undefined
  }

  try {
    const parsed: unknown = await response.json()
    const result = problemSchema.safeParse(parsed)
    return result.success ? result.data : undefined
  } catch {
    return undefined
  }
}

function sendOnce(
  path: string,
  method: string,
  options: RequestOptions,
  serializedBody: string | undefined,
): Promise<Response> {
  const init: RequestInit = {
    method,
    headers: buildHeaders(method),
    credentials: 'include',
  }
  if (options.signal !== undefined) {
    init.signal = options.signal
  }
  if (serializedBody !== undefined) {
    init.body = serializedBody
  }
  return fetch(`${API_BASE_URL}${path}`, init)
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const onAbort = () => {
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

async function sendWithRetry(
  path: string,
  method: string,
  options: RequestOptions,
  serializedBody: string | undefined,
  version: number,
): Promise<Response> {
  const retryable = isRetryable(method, options)
  let lastError: unknown

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    if (options.signal?.aborted) {
      throw options.signal.reason
    }
    try {
      const response = await sendOnce(path, method, options, serializedBody)
      if (!retryable || !RETRYABLE_STATUSES.has(response.status)) {
        return response
      }
      lastError = response
    } catch (error: unknown) {
      if (!retryable || options.signal?.aborted) {
        throw error
      }
      lastError = error
    }

    const backoff = RETRY_BACKOFF_MS[attempt]
    if (backoff !== undefined) {
      await sleep(backoff, options.signal)
      if (version !== readSessionVersion()) {
        break
      }
    }
  }

  return lastResponseOrThrow(lastError)
}

function isRetryable(method: string, options: RequestOptions): boolean {
  return options.retry !== false && IDEMPOTENT_METHODS.has(method)
}

function lastResponseOrThrow(lastError: unknown): Response {
  if (lastError instanceof Response) {
    return lastError
  }
  throw lastError
}

export async function apiCheck(path: string, options: RequestOptions = {}): Promise<void> {
  await request(path, 'GET', options, undefined, 'ignore')
}

export async function apiGet(path: string, options: RequestOptions = {}): Promise<unknown> {
  const envelope = await request(path, 'GET', options)
  return envelope.data
}

export async function apiGetPaged(
  path: string,
  options: RequestOptions = {},
): Promise<Page<unknown>> {
  const envelope = await request(path, 'GET', options)
  return { data: envelope.data, meta: pageMetaSchema.parse(envelope.meta) }
}

export async function apiPost(
  path: string,
  body: unknown,
  options: RequestOptions = {},
): Promise<unknown> {
  const envelope = await request(path, 'POST', options, body)
  return envelope.data
}

export async function apiPostIgnoringResponse(
  path: string,
  body: unknown,
  options: RequestOptions = {},
): Promise<void> {
  await request(path, 'POST', options, body, 'ignore')
}

export async function apiPut(
  path: string,
  body: unknown,
  options: RequestOptions = {},
): Promise<unknown> {
  const envelope = await request(path, 'PUT', options, body)
  return envelope.data
}

export async function apiDelete(
  path: string,
  options: RequestOptions = {},
  body?: unknown,
): Promise<unknown> {
  const envelope = await request(path, 'DELETE', options, body)
  return envelope.data
}
