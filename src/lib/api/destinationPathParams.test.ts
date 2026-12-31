/**
 * @jest-environment node
 *
 * IGDD-4120: validation of `{destTypeId}/{destId}` path parameters. The slug
 * values are what a handler receives after Next.js has decoded each segment,
 * so `..%2F..%2Frest%2Fheaders` in the URL arrives as `../../rest/headers`.
 */
export {}

const mockWarn = jest.fn()
jest.mock('../../../logger', () => ({
  __esModule: true,
  default: {
    warn: (...args: unknown[]) => mockWarn(...args),
    info: jest.fn(),
    error: jest.fn(),
  },
}))

const mockFetchDestination = jest.fn()
jest.mock('../db/DbClientFactory', () => ({
  __esModule: true,
  default: {
    getDbClient: jest.fn().mockResolvedValue({
      fetchDestination: (...args: unknown[]) => mockFetchDestination(...args),
    }),
  },
}))

import {
  checkDestinationSlug,
  validateDestinationPathParams,
  resolveDestinationFromPath,
  PATH_PARAM_REJECTED_EVENT,
} from './destinationPathParams'

const buildRes = () => {
  const res: any = {
    status: jest.fn(() => res),
    json: jest.fn(() => res),
  }
  return res
}

describe('checkDestinationSlug', () => {
  it.each([
    [['1', 'md']],
    [['5', 'dev']],
    [['2', 'wi_test']],
    [['5', 'dex-dev']],
    [['1', 'A'.repeat(64)]],
  ])('accepts %j', (slug) => {
    expect(checkDestinationSlug(slug)).toEqual({
      ok: true,
      params: { destTypeId: Number(slug[0]), destId: slug[1] },
    })
  })

  // Values from the December 2026 incident, decoded as Next.js delivers them,
  // plus each character the acceptance criteria name.
  it.each([
    '../../rest/headers',
    '../maint/test',
    '..%2F..%2Frest%2Fheaders',
    '%2e%2e',
    '..',
    '..;',
    '..%3b',
    'md/../x',
    'md\\x',
    'md?x=1',
    'md#frag',
    'md%00',
    'md.c',
    'md x',
    '',
    'A'.repeat(65),
  ])('refuses destId %j', (destId) => {
    expect(checkDestinationSlug(['1', destId])).toEqual({
      ok: false,
      reason: 'invalid destId',
    })
  })

  it.each(['0', '7', '-1', '1.0', ' 1', '0x1', 'abc', '', '01x', '999'])(
    'refuses destTypeId %j',
    (destTypeId) => {
      expect(checkDestinationSlug([destTypeId, 'md'])).toEqual({
        ok: false,
        reason: 'invalid destTypeId',
      })
    }
  )

  it.each([[undefined], ['1'], [['1']], [['1', 'md', 'extra']], [[1, 'md']]])(
    'refuses a slug that is not exactly two string segments: %j',
    (slug) => {
      expect(checkDestinationSlug(slug).ok).toBe(false)
    }
  )
})

describe('validateDestinationPathParams', () => {
  beforeEach(() => jest.clearAllMocks())

  it('answers 400 and logs a length-limited WARN for a rejected value', () => {
    const res = buildRes()
    const req: any = { query: { slug: ['1', '../' + 'x'.repeat(500)] } }

    expect(validateDestinationPathParams(req, res, 'test/route')).toBeNull()

    expect(res.status).toHaveBeenCalledWith(400)
    expect(mockWarn).toHaveBeenCalledTimes(1)
    const [message, meta] = mockWarn.mock.calls[0]
    expect(message).toBe(PATH_PARAM_REJECTED_EVENT)
    expect(meta.route).toBe('test/route')
    expect(meta.rejectedValue.length).toBeLessThan(140)
  })

  it('returns the parameters and sends nothing for a valid slug', () => {
    const res = buildRes()
    const req: any = { query: { slug: ['5', 'dev'] } }

    expect(validateDestinationPathParams(req, res, 'test/route')).toEqual({
      destTypeId: 5,
      destId: 'dev',
    })
    expect(res.status).not.toHaveBeenCalled()
    expect(mockWarn).not.toHaveBeenCalled()
  })
})

describe('resolveDestinationFromPath', () => {
  beforeEach(() => jest.clearAllMocks())

  it('answers 404 when no destination has the key', async () => {
    mockFetchDestination.mockResolvedValue(null)
    const res = buildRes()
    const req: any = { query: { slug: ['1', 'nosuch'] } }

    expect(await resolveDestinationFromPath(req, res, 'r')).toBeNull()
    expect(mockFetchDestination).toHaveBeenCalledWith('nosuch', 1)
    expect(res.status).toHaveBeenCalledWith(404)
  })

  it('does not read the table for an invalid slug', async () => {
    const res = buildRes()
    const req: any = { query: { slug: ['1', '../x'] } }

    expect(await resolveDestinationFromPath(req, res, 'r')).toBeNull()
    expect(mockFetchDestination).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(400)
  })

  it('returns the stored destination when it exists', async () => {
    const destination = { destId: 'md' }
    mockFetchDestination.mockResolvedValue(destination)
    const res = buildRes()
    const req: any = { query: { slug: ['1', 'md'] } }

    expect(await resolveDestinationFromPath(req, res, 'r')).toEqual({
      destTypeId: 1,
      destId: 'md',
      destination,
    })
    expect(res.status).not.toHaveBeenCalled()
  })
})
