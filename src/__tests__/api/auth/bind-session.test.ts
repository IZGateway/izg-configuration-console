/**
 * @jest-environment node
 *
 * bind-session refusals are logged on the server (review of PR #832): with the
 * Node bound-key check, a refused binding locks the user out, and the browser
 * stops making the API calls that would otherwise show it.
 */
jest.mock('next-auth/jwt', () => ({ getToken: jest.fn(), encode: jest.fn() }))
jest.mock('../../../../logger', () => ({
  __esModule: true,
  default: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}))

import { getToken, encode } from 'next-auth/jwt'
import logger from '../../../../logger'
import handler from '../../../pages/api/auth/bind-session'

const key = (x: string) => ({ kty: 'EC', crv: 'P-256', x, y: 'y-value' })
const nowSec = () => Math.floor(Date.now() / 1000)
const baseToken = {
  sub: '00uABCDEFGHIJKLMNOPQ',
  sessionId: 'sess-1',
  signInNonce: 'nonce-test-value-1',
  groups: ['IZG Operations', 'IZG Support'],
  exp: nowSec() + 600,
}

const call = async (body: unknown) => {
  const res: any = {
    statusCode: 0,
    status: jest.fn((c: number) => {
      res.statusCode = c
      return res
    }),
    end: jest.fn(() => res),
    setHeader: jest.fn(),
  }
  const req: any = { method: 'POST', headers: { 'x-forwarded-proto': 'https' }, body }
  await handler(req, res)
  return res
}

beforeEach(() => jest.clearAllMocks())

it('binds an unbound session without logging a refusal', async () => {
  ;(getToken as jest.Mock).mockResolvedValue({ ...baseToken })
  ;(encode as jest.Mock).mockResolvedValue('e'.repeat(1000))
  const res = await call({ publicKey: key('browser') })
  expect(res.statusCode).toBe(200)
  expect(res.setHeader).toHaveBeenCalledWith('Set-Cookie', expect.any(String))
  expect(logger.warn).not.toHaveBeenCalled()
  expect(logger.error).not.toHaveBeenCalled()
})

it('logs a key conflict without the token or either key', async () => {
  ;(getToken as jest.Mock).mockResolvedValue({ ...baseToken, boundPublicKey: key('first') })
  const res = await call({ publicKey: key('second') })
  expect(res.statusCode).toBe(409)
  const [, meta] = (logger.warn as jest.Mock).mock.calls[0]
  expect(meta).toEqual({ eventType: 'SessionBindRefused', reason: 'key_conflict', sessionId: 'sess-1' })
  const logged = JSON.stringify((logger.warn as jest.Mock).mock.calls)
  expect(logged).not.toContain('first')
  expect(logged).not.toContain('second')
  expect(logged).not.toContain('nonce-test-value-1')
})

it('logs a cookie that would be too large, with sizes and group count only', async () => {
  ;(getToken as jest.Mock).mockResolvedValue({ ...baseToken })
  ;(encode as jest.Mock).mockResolvedValue('e'.repeat(5000))
  const res = await call({ publicKey: key('browser') })
  expect(res.statusCode).toBe(500)
  expect(res.setHeader).not.toHaveBeenCalled()
  const [, meta] = (logger.error as jest.Mock).mock.calls[0]
  expect(meta).toEqual({
    eventType: 'SessionBindRefused',
    reason: 'cookie_too_large',
    sessionId: 'sess-1',
    cookieBytes: 5000,
    limitBytes: 3800,
    groupCount: 2,
  })
  expect(JSON.stringify((logger.error as jest.Mock).mock.calls)).not.toContain('eeee')
})

it('does not log a same-key rebind or an expired session', async () => {
  ;(getToken as jest.Mock).mockResolvedValue({ ...baseToken, boundPublicKey: key('same') })
  expect((await call({ publicKey: key('same') })).statusCode).toBe(200)
  ;(getToken as jest.Mock).mockResolvedValue({ ...baseToken, exp: nowSec() - 1 })
  expect((await call({ publicKey: key('same') })).statusCode).toBe(401)
  expect(logger.warn).not.toHaveBeenCalled()
  expect(logger.error).not.toHaveBeenCalled()
})
