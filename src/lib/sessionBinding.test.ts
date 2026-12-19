/**
 * @jest-environment node
 */
import { bindBrowserKey, classifyBindStatus } from './sessionBinding'

const privateKey = { type: 'private' } as unknown as CryptoKey
const publicKeyJwk: JsonWebKey = { kty: 'EC', crv: 'P-256', x: 'x', y: 'y' }
const keyPair = async () => ({ privateKey, publicKeyJwk })
const answering = (status: number) =>
  jest.fn().mockResolvedValue({ status } as Response) as unknown as jest.Mock & typeof fetch

describe('classifyBindStatus (review of PR #832)', () => {
  it.each([200, 204])('treats %i as success', (status) => {
    expect(classifyBindStatus(status)).toBeNull()
  })
  it.each([
    [409, 'key_conflict'],
    [401, 'session_ended'],
    [500, 'bind_failed'],
    [400, 'bind_failed'],
    [405, 'bind_failed'],
  ])('maps %i to %s', (status, reason) => {
    expect(classifyBindStatus(status)).toBe(reason)
  })
})

describe('bindBrowserKey', () => {
  it('posts the public key and returns the private key on success', async () => {
    const fetch = answering(200)
    const result = await bindBrowserKey({ resolveKeyPair: keyPair, fetch })
    expect(result).toEqual({ ok: true, privateKey })
    expect(fetch).toHaveBeenCalledWith('/api/auth/bind-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ publicKey: publicKeyJwk }),
    })
  })

  it.each([
    [409, 'key_conflict'],
    [401, 'session_ended'],
    [500, 'bind_failed'],
  ])('reports a %i answer instead of ignoring it', async (status, reason) => {
    const result = await bindBrowserKey({ resolveKeyPair: keyPair, fetch: answering(status) })
    expect(result).toEqual({ ok: false, reason })
  })

  it('calls fetch without a receiver, as the browser requires', async () => {
    // window.fetch throws "Illegal invocation" unless `this` is the window (or
    // undefined). Calling it as deps.fetch(...) made every binding fail as
    // unreachable in a real browser; jest.fn() alone does not notice.
    const browserLikeFetch = jest.fn(function (this: unknown) {
      if (this !== undefined && this !== globalThis) {
        return Promise.reject(new TypeError("Failed to execute 'fetch' on 'Window': Illegal invocation"))
      }
      return Promise.resolve({ status: 200 } as Response)
    }) as unknown as typeof fetch
    const result = await bindBrowserKey({ resolveKeyPair: keyPair, fetch: browserLikeFetch })
    expect(result).toEqual({ ok: true, privateKey })
  })

  it('reports an unreachable server', async () => {
    const fetch = jest.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    const result = await bindBrowserKey({ resolveKeyPair: keyPair, fetch })
    expect(result).toEqual({ ok: false, reason: 'bind_unreachable' })
  })

  it('reports a browser that cannot provide a key, without calling the server', async () => {
    const fetch = answering(200)
    const result = await bindBrowserKey({
      resolveKeyPair: () => Promise.reject(new Error('IndexedDB is not available')),
      fetch,
    })
    expect(result).toEqual({ ok: false, reason: 'key_unavailable' })
    expect(fetch).not.toHaveBeenCalled()
  })
})
