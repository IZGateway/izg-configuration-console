/**
 * @jest-environment node
 */
const mockWarn = jest.fn()
jest.mock('../../../logger', () => ({
  __esModule: true,
  default: {
    info: jest.fn(),
    warn: (...args: unknown[]) => mockWarn(...args),
    error: jest.fn(),
    debug: jest.fn(),
  },
}))

import {
  checkDestinationAllowlist,
  hostMatchesPattern,
  logAllowlistViolation,
  notPermittedMessage,
  RulesReader,
  setRulesReaderForTests,
  warnIfAllowlistUnconfigured,
} from './destinationAllowlist'

const PREFIX = '/example/console/test'

/** A fake store. Keys are relative to the prefix, as in the design. */
let store: Record<string, string>
let readCalls: string[][]
const fakeReader: RulesReader = async (names) => {
  readCalls.push(names)
  const values: Record<string, string> = {}
  for (const name of names) {
    const key = name.slice(PREFIX.length + 1)
    if (key in store) {
      values[name] = store[key]
    }
  }
  return values
}

beforeEach(() => {
  jest.clearAllMocks()
  process.env.CONFIG_PARAMETER_PREFIX = PREFIX
  store = {}
  readCalls = []
  setRulesReaderForTests(fakeReader)
})

afterAll(() => {
  setRulesReaderForTests()
  delete process.env.CONFIG_PARAMETER_PREFIX
})

const check = (url: string, destId?: string, extra = {}) =>
  checkDestinationAllowlist({ url: new URL(url), destId, ...extra })

describe('hostname pattern matching', () => {
  it.each(['service.example.gov', 'a.b.example.gov'])(
    '*.gov matches %s',
    (host) => {
      expect(hostMatchesPattern(host, '*.gov')).toBe(true)
    }
  )

  it('*.state.??.us matches across several labels', () => {
    expect(hostMatchesPattern('hie.dept.state.xx.us', '*.state.??.us')).toBe(
      true
    )
  })

  it.each([
    'service.gov.example.com',
    'examplegov',
    'gov',
    'service.state.xxx.us',
    'service.state.x1.us',
    'service.state.xx.us.example.com',
  ])('lookalike %s does not match the global patterns', (host) => {
    expect(hostMatchesPattern(host, '*.gov')).toBe(false)
    expect(hostMatchesPattern(host, '*.state.??.us')).toBe(false)
  })

  it('ignores case and a trailing dot', () => {
    expect(hostMatchesPattern('Service.Example.GOV.', '*.gov')).toBe(true)
  })

  it('a bare domain covers subdomains only at a label boundary', () => {
    expect(hostMatchesPattern('example.org', 'example.org')).toBe(true)
    expect(hostMatchesPattern('www.example.org', 'example.org')).toBe(true)
    expect(hostMatchesPattern('badexample.org', 'example.org')).toBe(false)
    expect(hostMatchesPattern('example.org.evil.test', 'example.org')).toBe(
      false
    )
  })

  it('rejects a non-ASCII host', () => {
    expect(hostMatchesPattern('exämple.gov', '*.gov')).toBe(false)
  })
})

describe('global allowlist', () => {
  beforeEach(() => {
    store['url-rule/global'] = '*.gov,*.state.??.us'
  })

  it('allows an unpinned destination on an allowed domain', async () => {
    expect(await check('https://service.example.gov/x', 'd1')).toEqual({
      allowed: true,
    })
  })

  it('refuses an unpinned destination on a host that is not listed', async () => {
    expect(await check('https://capture.example.com/x', 'd1')).toMatchObject({
      allowed: false,
      reason: 'not_allowed',
    })
  })

  it('refuses when the global list is empty and there is no pin', async () => {
    store['url-rule/global'] = ''
    expect(await check('https://service.example.gov/x', 'd1')).toMatchObject({
      allowed: false,
    })
  })

  it('refuses when the store holds no rules at all', async () => {
    store = {}
    expect(await check('https://service.example.gov/x', 'd1')).toMatchObject({
      allowed: false,
      reason: 'not_allowed',
    })
  })

  it('accepts *.gov as the one single-label pattern', async () => {
    store['url-rule/global'] = '*.gov'
    expect((await check('https://a.example.gov/x')).allowed).toBe(true)
  })

  it.each(['*.com', 'org', 'example..org'])(
    'treats the global entry %s as malformed',
    async (entry) => {
      store['url-rule/global'] = entry
      expect(await check('https://a.example.gov/x')).toMatchObject({
        allowed: false,
        reason: 'rules_malformed',
      })
    }
  )
})

describe('per-destination pins', () => {
  beforeEach(() => {
    store['url-rule/global'] = '*.gov'
  })

  it('allows a pinned destination on its pinned domain', async () => {
    store['url-rule/pin/d1'] = 'example.org'
    expect((await check('https://www.example.org/x', 'd1')).allowed).toBe(true)
  })

  it('refuses a pinned destination moved to a globally allowed domain', async () => {
    store['url-rule/pin/d1'] = 'example.org'
    expect((await check('https://service.example.gov/x', 'd1')).allowed).toBe(
      false
    )
  })

  it('pins a shared-cloud host by full hostname', async () => {
    store['url-rule/pin/d2'] = 'exact:app1.shared.example'
    expect((await check('https://app1.shared.example/x', 'd2')).allowed).toBe(
      true
    )
    expect((await check('https://app2.shared.example/x', 'd2')).allowed).toBe(
      false
    )
  })

  it('accepts a pin with two domains', async () => {
    store['url-rule/pin/d3'] = 'example.org,example-test.org'
    expect((await check('https://www.example-test.org/x', 'd3')).allowed).toBe(
      true
    )
    expect((await check('https://www.other.org/x', 'd3')).allowed).toBe(false)
  })

  it.each(['org', 'exact:', 'example.org,', '*.example.org'])(
    'treats the pin %s as malformed and names the key and entry',
    async (pin) => {
      store['url-rule/pin/d4'] = pin
      const decision = await check('https://www.example.org/x', 'd4')
      expect(decision).toMatchObject({
        allowed: false,
        reason: 'rules_malformed',
      })
      expect((decision as { detail: string }).detail).toContain(
        'url-rule/pin/d4'
      )
    }
  )

  it('a malformed pin affects only its own destination', async () => {
    store['url-rule/pin/d4'] = 'org'
    expect((await check('https://a.example.gov/x', 'd5')).allowed).toBe(true)
  })
})

describe('rules store', () => {
  it('applies a rule change to the next check without a restart', async () => {
    store['url-rule/global'] = '*.gov'
    expect((await check('https://www.example.org/x', 'd1')).allowed).toBe(false)
    store['url-rule/pin/d1'] = 'example.org'
    expect((await check('https://www.example.org/x', 'd1')).allowed).toBe(true)
  })

  it('reads the four keys in one call, under the prefix', async () => {
    await check('https://www.example.org/x', 'd1')
    expect(readCalls).toEqual([
      [
        `${PREFIX}/url-rule/global`,
        `${PREFIX}/url-rule/hub`,
        `${PREFIX}/url-rule/paths`,
        `${PREFIX}/url-rule/pin/d1`,
      ],
    ])
  })

  it.each(['../d1', 'd1/x', 'a'.repeat(65), 'd 1'])(
    'makes no pin lookup for the destination ID %s',
    async (destId) => {
      store['url-rule/global'] = '*.gov'
      await check('https://a.example.gov/x', destId)
      expect(readCalls[0]).toHaveLength(3)
      expect(readCalls[0].some((name) => name.includes('/pin/'))).toBe(false)
    }
  )

  it('refuses when the prefix is not set', async () => {
    delete process.env.CONFIG_PARAMETER_PREFIX
    expect(await check('https://a.example.gov/x')).toMatchObject({
      allowed: false,
      reason: 'rules_unavailable',
    })
    expect(readCalls).toHaveLength(0)
  })

  it('refuses when the store cannot be read', async () => {
    setRulesReaderForTests(async () => {
      throw Object.assign(new Error('denied'), {
        name: 'AccessDeniedException',
      })
    })
    expect(await check('https://a.example.gov/x')).toMatchObject({
      allowed: false,
      reason: 'rules_unavailable',
    })
  })

  it('the production reader sends only GetParameters', async () => {
    jest.resetModules()
    const sent: unknown[] = []
    jest.doMock(
      '@aws-sdk/client-ssm',
      () => ({
        SSMClient: class {
          send = async (command: unknown) => {
            sent.push(command)
            return {
              Parameters: [
                { Name: `${PREFIX}/url-rule/global`, Value: '*.gov' },
              ],
            }
          }
        },
        GetParametersCommand: class {
          constructor(readonly input: unknown) {}
          readonly kind = 'GetParameters'
        },
      }),
      { virtual: true }
    )
    const fresh = await import('./destinationAllowlist')
    const decision = await fresh.checkDestinationAllowlist({
      url: new URL('https://a.example.gov/x'),
    })
    expect(decision.allowed).toBe(true)
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ kind: 'GetParameters' })
    jest.dontMock('@aws-sdk/client-ssm')
  })
})

describe('relative Hub paths', () => {
  it.each(['/dev/service', '/rest/fixture'])(
    'allows %s on the default path list without a domain check',
    async (path) => {
      expect(
        (
          await check(`https://hub.example.org${path}`, 'd1', {
            relative: true,
            rawUri: path,
          })
        ).allowed
      ).toBe(true)
    }
  )

  it('refuses a path off the list', async () => {
    expect(
      (
        await check('https://hub.example.org/admin/service', 'd1', {
          relative: true,
          rawUri: '/admin/service',
        })
      ).allowed
    ).toBe(false)
  })

  it.each([
    '/dev/../admin',
    '/dev/x/../y',
    '/dev/%2e%2e/admin',
    '/dev/%2Fadmin',
  ])('refuses the traversal %s', async (raw) => {
    const url = new URL(`https://hub.example.org${raw}`)
    expect(
      (await checkDestinationAllowlist({ url, relative: true, rawUri: raw }))
        .allowed
    ).toBe(false)
  })

  it('uses the stored path list when there is one', async () => {
    store['url-rule/paths'] = '/fixture/*'
    expect(
      (
        await check('https://hub.example.org/dev/service', 'd1', {
          relative: true,
          rawUri: '/dev/service',
        })
      ).allowed
    ).toBe(false)
    expect(
      (
        await check('https://hub.example.org/fixture/a', 'd1', {
          relative: true,
          rawUri: '/fixture/a',
        })
      ).allowed
    ).toBe(true)
  })
})

describe('fixture destinations', () => {
  beforeEach(() => {
    store['url-rule/global'] = '*.gov'
    store['url-rule/pin/f1'] = 'exact:localhost'
    store['url-rule/pin/f2'] = 'exact:192.0.2.0'
    store['url-rule/pin/f3'] = 'hub'
    store['url-rule/hub'] = 'hub.example.org'
  })

  it('allows the pinned loopback fixture on port 443, flagged as a fixture literal', async () => {
    expect(await check('https://localhost/dev/service', 'f1')).toEqual({
      allowed: true,
      fixtureLiteral: true,
    })
    expect(await check('https://localhost:443/dev/service', 'f1')).toEqual({
      allowed: true,
      fixtureLiteral: true,
    })
  })

  it.each(['3000', '8080', '12345'])(
    'refuses the loopback fixture on port %s when the pin names no port',
    async (port) => {
      expect(
        (await check(`https://localhost:${port}/dev/service`, 'f1')).allowed
      ).toBe(false)
    }
  )

  it('allows only the port a loopback pin names', async () => {
    store['url-rule/pin/f1'] = 'exact:localhost:8443'
    expect(await check('https://localhost:8443/dev/service', 'f1')).toEqual({
      allowed: true,
      fixtureLiteral: true,
    })
    expect((await check('https://localhost/dev/service', 'f1')).allowed).toBe(
      false
    )
  })

  it.each(['exact:localhost:0', 'exact:localhost:70000'])(
    'treats the pin %s as malformed',
    async (pin) => {
      store['url-rule/pin/f1'] = pin
      expect(await check('https://localhost/dev/service', 'f1')).toMatchObject({
        allowed: false,
        reason: 'rules_malformed',
      })
    }
  )

  it('refuses loopback on a destination without the pin', async () => {
    expect((await check('https://localhost/dev/service', 'd1')).allowed).toBe(
      false
    )
  })

  it('refuses a loopback path off the list', async () => {
    expect(
      (await check('https://localhost:3000/api/session', 'f1')).allowed
    ).toBe(false)
  })

  it('allows the unreachable fixture address', async () => {
    expect(await check('https://192.0.2.0/dev/service', 'f2')).toEqual({
      allowed: true,
      fixtureLiteral: true,
    })
  })

  it("allows a hub fixture on this environment's Hub host", async () => {
    expect(await check('https://hub.example.org/dev/service', 'f3')).toEqual({
      allowed: true,
    })
  })

  it("refuses a hub fixture on another environment's Hub host", async () => {
    expect(
      (await check('https://other-hub.example.org/dev/service', 'f3')).allowed
    ).toBe(false)
  })

  it('refuses a hub fixture when the Hub hostname is not set', async () => {
    delete store['url-rule/hub']
    expect(
      (await check('https://hub.example.org/dev/service', 'f3')).allowed
    ).toBe(false)
  })

  it('allows a host under .invalid without reading the store', async () => {
    setRulesReaderForTests(async () => {
      throw new Error('store down')
    })
    expect((await check('https://service.invalid', 'd1')).allowed).toBe(true)
  })
})

describe('messages and logging', () => {
  it('names the scheme, host, port and path only', () => {
    expect(
      notPermittedMessage(new URL('https://www.example.org:8443/dev/x#frag'))
    ).toBe(
      'This URL (https://www.example.org:8443/dev/x) is not permitted. Contact IZ Gateway support for approval.'
    )
  })

  it('logs the event with the agreed fields and no URL', () => {
    logAllowlistViolation({
      destId: 'd1',
      hostname: 'capture.example.com',
      userId: 'user@example.com',
      operation: 'connection_test',
      reason: 'not_allowed',
      detail: 'host matches no global pattern',
    })
    const [, fields] = mockWarn.mock.calls[0]
    expect(fields).toMatchObject({
      event: 'DestinationAllowlistViolation',
      destId: 'd1',
      hostname: 'capture.example.com',
      operation: 'connection_test',
      reason: 'not_allowed',
      userId: 'user@example.com',
    })
    expect(JSON.stringify(fields)).not.toContain('https://')
  })

  it('warns at startup when the prefix is not set', () => {
    delete process.env.CONFIG_PARAMETER_PREFIX
    warnIfAllowlistUnconfigured()
    expect(mockWarn).toHaveBeenCalledWith(
      expect.stringContaining('CONFIG_PARAMETER_PREFIX is not set'),
      expect.objectContaining({ event: 'DestinationAllowlistUnconfigured' })
    )
  })

  it('does not warn at startup when the prefix is set', () => {
    warnIfAllowlistUnconfigured()
    expect(mockWarn).not.toHaveBeenCalled()
  })
})
