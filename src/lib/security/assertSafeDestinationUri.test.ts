/**
 * @jest-environment node
 */
import { assertSafeDestinationUri } from './assertSafeDestinationUri'
import {
  DestinationNotPermittedError,
  UnsafeDestinationUriError,
} from './destinationUriGuard'
import { setRulesReaderForTests } from './destinationAllowlist'

jest.mock('dns', () => {
  const resolve4 = jest.fn()
  const resolve6 = jest.fn()
  class Resolver {
    setServers = jest.fn()
    resolve4 = resolve4
    resolve6 = resolve6
  }
  return {
    promises: { Resolver },
    __resolve4: resolve4,
    __resolve6: resolve6,
  }
})

const dnsMock = require('dns')

// The destination allowlist (IGDD-4087) runs inside the guard. These suites
// test the other rules, so the fake store allows every host they expect to pass.
const ALLOWLIST_PREFIX = '/example/console/test'
let allowlistStore: Record<string, string> = {}
const allowlistReads: string[][] = []
beforeAll(() => {
  process.env.CONFIG_PARAMETER_PREFIX = ALLOWLIST_PREFIX
  setRulesReaderForTests(async (names) => {
    allowlistReads.push(names)
    const values: Record<string, string> = {}
    for (const name of names) {
      const key = name.slice(ALLOWLIST_PREFIX.length + 1)
      if (key in allowlistStore) values[name] = allowlistStore[key]
    }
    return values
  })
})
beforeEach(() => {
  allowlistStore = { 'url-rule/global': GLOBAL_RULES }
  allowlistReads.length = 0
})
afterAll(() => {
  setRulesReaderForTests()
  delete process.env.CONFIG_PARAMETER_PREFIX
})
const GLOBAL_RULES = '*.gov,izgateway.org'

const DEST_TYPE_ID = 1

beforeEach(() => {
  jest.clearAllMocks()
  process.env.IZG_STATUS_ENDPOINT_URL = JSON.stringify([
    { typeId: DEST_TYPE_ID, desc: 'dev', url: 'https://dev.izgateway.org/' },
  ])
  dnsMock.__resolve4.mockResolvedValue(['93.184.216.34'])
  dnsMock.__resolve6.mockResolvedValue([])
})

const expectRejected = async (destUri: string) => {
  await expect(
    assertSafeDestinationUri(destUri, DEST_TYPE_ID)
  ).rejects.toBeInstanceOf(UnsafeDestinationUriError)
}

describe('assertSafeDestinationUri', () => {
  it.each([
    '//other.example.com/dev/service',
    '\\\\other.example.com\\dev',
    '/dev\\..\\admin',
  ])('rejects the host-naming relative URI %s', async (destUri) => {
    await expectRejected(destUri)
  })

  it('rejects a hostname under a non-approved TLD', async () => {
    // The exact case reported from the dev environment.
    await expectRejected('https://pcahill.co.uk/dev/IISService_test')
  })

  it('rejects http', async () => {
    await expectRejected('http://dev.izgateway.org/dev/IISService')
  })

  it('rejects a single-slash scheme that URL would normalise', async () => {
    await expectRejected('https:/pcahill.co.uk/dev/IISService_test')
  })

  it('rejects a query string', async () => {
    await expectRejected('https://dev.izgateway.org/dev/IISService?a=1')
  })

  it('rejects embedded credentials', async () => {
    await expectRejected('https://user:pass@dev.izgateway.org/dev/IISService')
  })

  it('rejects a host resolving to a private address', async () => {
    dnsMock.__resolve4.mockResolvedValue(['10.0.0.5'])
    await expectRejected('https://dev.izgateway.org/dev/IISService')
  })

  it('accepts an approved absolute URL', async () => {
    await expect(
      assertSafeDestinationUri(
        'https://dev.izgateway.org/dev/IISService',
        DEST_TYPE_ID
      )
    ).resolves.toEqual({})
  })

  it('accepts a relative path by resolving it against the hub host', async () => {
    await expect(
      assertSafeDestinationUri('/dev/IISService', DEST_TYPE_ID)
    ).resolves.toEqual({})
    expect(dnsMock.__resolve4).toHaveBeenCalledWith('dev.izgateway.org')
  })
})

describe('destination allowlist in the guard (IGDD-4087)', () => {
  const NOT_PERMITTED = (url: string) =>
    `This URL (${url}) is not permitted. Contact IZ Gateway support for approval.`

  it('refuses an unlisted host with the support text, before any DNS lookup', async () => {
    const attempt = assertSafeDestinationUri(
      'https://capture.example.com/dev/IISService',
      DEST_TYPE_ID,
      { destId: 'd1', operation: 'validate' }
    )
    await expect(attempt).rejects.toBeInstanceOf(DestinationNotPermittedError)
    await expect(attempt).rejects.toThrow(
      NOT_PERMITTED('https://capture.example.com/dev/IISService')
    )
    expect(dnsMock.__resolve4).not.toHaveBeenCalled()
  })

  it('a syntactic failure wins over the allowlist', async () => {
    const attempt = assertSafeDestinationUri(
      'http://capture.example.com/x',
      DEST_TYPE_ID
    )
    await expect(attempt).rejects.toThrow('must begin with "https://"')
    expect(allowlistReads).toHaveLength(0)
  })

  it('the refusal text names no rule, pin, path list or store', async () => {
    allowlistStore['url-rule/pin/d1'] = 'program.example.org'
    allowlistStore['url-rule/hub'] = 'hub.example.org'
    const error = await assertSafeDestinationUri(
      'https://capture.example.com/x',
      DEST_TYPE_ID,
      { destId: 'd1' }
    ).catch((e) => e)
    for (const secret of [
      '*.gov',
      'izgateway.org',
      'program.example.org',
      'hub.example.org',
      '/dev*',
      'url-rule',
      'example/console',
    ]) {
      expect(error.message).not.toContain(secret)
    }
  })

  it('refuses with the generic message when the store cannot be read', async () => {
    setRulesReaderForTests(async () => {
      throw new Error('throttled')
    })
    try {
      const error = await assertSafeDestinationUri(
        'https://service.example.gov/x',
        DEST_TYPE_ID
      ).catch((e) => e)
      expect(error).toBeInstanceOf(UnsafeDestinationUriError)
      expect(error).not.toBeInstanceOf(DestinationNotPermittedError)
      expect(error.message).not.toContain('is not permitted')
    } finally {
      // restore the suite's fake store
      setRulesReaderForTests(async (names) => {
        allowlistReads.push(names)
        const values: Record<string, string> = {}
        for (const name of names) {
          const key = name.slice(ALLOWLIST_PREFIX.length + 1)
          if (key in allowlistStore) values[name] = allowlistStore[key]
        }
        return values
      })
    }
  })

  it('refuses a relative path off the path list, and traversal', async () => {
    await expect(
      assertSafeDestinationUri('/admin/service', DEST_TYPE_ID)
    ).rejects.toBeInstanceOf(DestinationNotPermittedError)
    await expect(
      assertSafeDestinationUri('/dev/../admin', DEST_TYPE_ID)
    ).rejects.toBeInstanceOf(DestinationNotPermittedError)
  })

  describe('draft save (skipAllowlist)', () => {
    it('returns the refusal text as a warning instead of throwing', async () => {
      await expect(
        assertSafeDestinationUri(
          'https://capture.example.com/x',
          DEST_TYPE_ID,
          {
            destId: 'd1',
            skipAllowlist: true,
          }
        )
      ).resolves.toEqual({
        warning: NOT_PERMITTED('https://capture.example.com/x'),
      })
    })

    it('still refuses an http URL', async () => {
      await expectRejected('http://capture.example.com/x')
      await expect(
        assertSafeDestinationUri('http://capture.example.com/x', DEST_TYPE_ID, {
          skipAllowlist: true,
        })
      ).rejects.toBeInstanceOf(UnsafeDestinationUriError)
    })

    it('still refuses a listed host that resolves to a private address', async () => {
      dnsMock.__resolve4.mockResolvedValue(['10.0.0.5'])
      await expect(
        assertSafeDestinationUri(
          'https://service.example.gov/x',
          DEST_TYPE_ID,
          {
            skipAllowlist: true,
          }
        )
      ).rejects.toThrow('reserved or private address')
    })
  })

  describe('fixtures', () => {
    beforeEach(() => {
      allowlistStore['url-rule/pin/f1'] = 'exact:localhost'
      allowlistStore['url-rule/pin/f2'] = 'exact:192.0.2.0'
    })

    it('passes a pinned loopback fixture without the TLD or public-address rules', async () => {
      await expect(
        assertSafeDestinationUri(
          'https://localhost/dev/service',
          DEST_TYPE_ID,
          { destId: 'f1' }
        )
      ).resolves.toEqual({ fixtureLiteral: true })
      expect(dnsMock.__resolve4).not.toHaveBeenCalled()
    })

    it('refuses loopback for a destination without the pin, draft or not', async () => {
      await expectRejected('https://localhost/dev/service')
      await expect(
        assertSafeDestinationUri(
          'https://localhost/dev/service',
          DEST_TYPE_ID,
          {
            destId: 'd1',
            skipAllowlist: true,
          }
        )
      ).rejects.toThrow('not an approved destination hostname')
    })

    it('refuses a pinned loopback fixture on a path off the list', async () => {
      await expect(
        assertSafeDestinationUri(
          'https://localhost:3000/api/session',
          DEST_TYPE_ID,
          { destId: 'f1' }
        )
      ).rejects.toBeInstanceOf(UnsafeDestinationUriError)
    })

    it('passes the pinned unreachable address fixture', async () => {
      await expect(
        assertSafeDestinationUri(
          'https://192.0.2.0/dev/service',
          DEST_TYPE_ID,
          {
            destId: 'f2',
          }
        )
      ).resolves.toEqual({ fixtureLiteral: true })
    })

    it('allows a host under .invalid without the store', async () => {
      await expect(
        assertSafeDestinationUri('https://service.invalid/x', DEST_TYPE_ID)
      ).resolves.toEqual({})
      expect(allowlistReads).toHaveLength(0)
    })
  })
})
