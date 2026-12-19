/**
 * @jest-environment node
 */
jest.unmock('./oktaSessionCheck')
import { callOktaUserinfo } from './oktaUserinfo'
import {
  clearSignInRecordsForTest,
  createSignInRecord,
  matchSignInRecord,
  recheckSignInRecord,
  recheckDue,
  recheckIntervalMs,
} from './oktaSessionCheck'

const respond = (status: number, body: unknown = { sub: 'u1' }) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }) as unknown as Response

const fetchMock = jest.fn()
const realFetch = global.fetch
const ENV = ['OKTA_VERIFY_TIMEOUT_MS', 'OKTA_VERIFY_RETRIES', 'OKTA_VERIFY_RETRY_DELAY_MS']

beforeEach(() => {
  fetchMock.mockReset()
  global.fetch = fetchMock as unknown as typeof fetch
  ENV.forEach((n) => delete process.env[n])
  process.env.OKTA_VERIFY_RETRY_DELAY_MS = '1'
  process.env.NEXT_PUBLIC_OKTA_ISSUER = 'https://okta.example.test'
  clearSignInRecordsForTest()
})
afterAll(() => {
  global.fetch = realFetch
})

describe('callOktaUserinfo', () => {
  it('returns the body on 200 and sends the token only as a bearer header', async () => {
    fetchMock.mockResolvedValue(respond(200, { sub: 'u1', groups: ['a'] }))
    const result = await callOktaUserinfo('tok-secret')
    expect(result).toEqual({ kind: 'ok', data: { sub: 'u1', groups: ['a'] } })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://okta.example.test/oauth2/v1/userinfo')
    expect(init.headers.Authorization).toBe('Bearer tok-secret')
  })

  it.each([401, 403])('treats %i as invalid and does not retry', async (status) => {
    fetchMock.mockResolvedValue(respond(status))
    expect(await callOktaUserinfo('t')).toEqual({ kind: 'invalid', status })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it.each([500, 502, 503, 429])('treats %i as unreachable and retries twice', async (status) => {
    fetchMock.mockResolvedValue(respond(status))
    const result = await callOktaUserinfo('t')
    expect(result).toMatchObject({ kind: 'unreachable', status })
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('treats a network error as unreachable and retries', async () => {
    fetchMock.mockRejectedValue(new Error('ECONNRESET'))
    expect(await callOktaUserinfo('t')).toEqual({
      kind: 'unreachable',
      reason: 'network_error',
    })
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('treats a timeout as unreachable', async () => {
    process.env.OKTA_VERIFY_TIMEOUT_MS = '20'
    process.env.OKTA_VERIFY_RETRIES = '1'
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => {
            const e = new Error('aborted')
            e.name = 'AbortError'
            reject(e)
          })
        })
    )
    const started = Date.now()
    expect(await callOktaUserinfo('t')).toEqual({ kind: 'unreachable', reason: 'timeout' })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(Date.now() - started).toBeLessThan(1000)
  })

  it('succeeds when a retry gets a good answer', async () => {
    fetchMock.mockResolvedValueOnce(respond(503)).mockResolvedValueOnce(respond(200))
    expect((await callOktaUserinfo('t')).kind).toBe('ok')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('honours OKTA_VERIFY_RETRIES=0', async () => {
    process.env.OKTA_VERIFY_RETRIES = '0'
    fetchMock.mockResolvedValue(respond(503))
    await callOktaUserinfo('t')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it.each([[{}], [null], [{ sub: '' }], [{ sub: 5 }]])(
    'treats a 200 that names no user (%j) as unreachable',
    async (body) => {
      fetchMock.mockResolvedValue(respond(200, body))
      expect(await callOktaUserinfo('t')).toMatchObject({
        kind: 'unreachable',
        reason: 'no_subject',
      })
      expect(fetchMock).toHaveBeenCalledTimes(3)
    }
  )

  it('treats an unreadable 200 body as unreachable', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => {
        throw new Error('bad json')
      },
    })
    expect(await callOktaUserinfo('t')).toMatchObject({
      kind: 'unreachable',
      reason: 'unreadable_response',
    })
  })
})

describe('recheckSignInRecord', () => {
  const t0 = 1_000_000
  const make = () =>
    createSignInRecord(
      { sessionId: 's1', sub: 'u1', oktaJti: 'j', authTime: 1, accessToken: 'tok' },
      t0
    )

  it('does not call Okta before the interval has passed', async () => {
    const record = make()
    const result = await recheckSignInRecord(record, t0 + recheckIntervalMs() - 1)
    expect(result).toEqual({ status: 'verified', calledOkta: false })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(recheckDue(record, t0 + recheckIntervalMs() - 1)).toBe(false)
  })

  it('calls Okta once the interval has passed and updates the verification time', async () => {
    const record = make()
    fetchMock.mockResolvedValue(respond(200, { sub: 'u1' }))
    const result = await recheckSignInRecord(record, t0 + recheckIntervalMs())
    expect(result).toEqual({ status: 'verified', calledOkta: true })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(record.lastVerifiedAt).toBeGreaterThan(t0)
  })

  it.each([401, 403])('deletes the record when Okta answers %i', async (status) => {
    const record = make()
    fetchMock.mockResolvedValue(respond(status))
    const result = await recheckSignInRecord(record, t0 + recheckIntervalMs())
    expect(result).toEqual({ status: 'invalid', httpStatus: status })
    const match = matchSignInRecord({ sessionId: 's1', sub: 'u1', oktaJti: 'j', authTime: 1 }, t0 + 1)
    expect(match).toEqual({ ok: false, reason: 'no_sign_in_record' })
  })

  it('deletes the record when Okta returns a different user', async () => {
    const record = make()
    fetchMock.mockResolvedValue(respond(200, { sub: 'someone-else' }))
    const result = await recheckSignInRecord(record, t0 + recheckIntervalMs())
    expect(result.status).toBe('invalid')
    expect(
      matchSignInRecord({ sessionId: 's1', sub: 'u1', oktaJti: 'j', authTime: 1 }, t0 + 1).ok
    ).toBe(false)
  })

  it('keeps the record when Okta is unreachable, and tries again next time', async () => {
    const record = make()
    fetchMock.mockResolvedValue(respond(503))
    const result = await recheckSignInRecord(record, t0 + recheckIntervalMs())
    expect(result).toMatchObject({ status: 'unreachable' })
    expect(
      matchSignInRecord({ sessionId: 's1', sub: 'u1', oktaJti: 'j', authTime: 1 }, t0 + 1).ok
    ).toBe(true)
    expect(recheckDue(record, t0 + recheckIntervalMs())).toBe(true)
  })

  it('shares one call between concurrent requests for the same session', async () => {
    const record = make()
    fetchMock.mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve(respond(200)), 20))
    )
    const due = t0 + recheckIntervalMs()
    const results = await Promise.all([
      recheckSignInRecord(record, due),
      recheckSignInRecord(record, due),
      recheckSignInRecord(record, due),
    ])
    expect(fetchMock).toHaveBeenCalledTimes(1)
    results.forEach((r) => expect(r.status).toBe('verified'))
  })
})
