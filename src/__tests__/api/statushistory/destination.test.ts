/**
 * @jest-environment node
 *
 * IGDD-4120: the status history proxy route puts the destination ID into a Hub
 * URL that is sent with the console's client certificate. In the December 2026
 * incident, `..%2F..%2Frest%2Fheaders` as the ID made the Hub receive
 * `/rest/headers`. These tests use the incident values, as Next.js delivers
 * them after decoding the path segment.
 *
 * Under `src/__tests__/` because a `.test.ts` inside `src/pages/` becomes a
 * route. The middleware is a passthrough here; route authorization is covered
 * in `api-middleware-helper.test.ts`.
 */
export {}

jest.mock('../../../lib/api/api-middleware-helper', () => ({
  __esModule: true,
  default: () => (handler: unknown) => handler,
}))

jest.mock('fs', () => ({
  ...jest.requireActual('fs'),
  readFileSync: jest.fn(() => 'pem'),
}))

const mockGet = jest.fn()
jest.mock('axios', () => ({
  __esModule: true,
  default: {
    get: (...args: unknown[]) => mockGet(...args),
    isAxiosError: () => false,
  },
}))

const mockFetchDestination = jest.fn()
jest.mock('../../../lib/db/DbClientFactory', () => ({
  __esModule: true,
  default: {
    getDbClient: jest.fn().mockResolvedValue({
      fetchDestination: (...args: unknown[]) => mockFetchDestination(...args),
    }),
  },
}))

const HUB_URL = 'https://hub.example/rest/statushistory'

const buildReqRes = (slug: string[]) => {
  const req = {
    method: 'GET',
    url: `/api/statushistory/${slug.join('/')}`,
    query: { slug },
  } as never
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code
      return this
    },
    json(payload: unknown) {
      this.body = payload
      return this
    },
    setHeader: jest.fn(),
  }
  return { req, res }
}

const loadHandler = () =>
  require('../../../pages/api/statushistory/[...slug]').default

const history = async (slug: string[]) => {
  const { req, res } = buildReqRes(slug)
  await loadHandler()(req, res)
  return res
}

describe('GET /api/statushistory/{destTypeId}/{destId}', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockGet.mockResolvedValue({ data: [{ status: 'Connected' }] })
    mockFetchDestination.mockResolvedValue({ destId: 'md' })
    process.env.IZG_ENDPOINT_CRT_PATH = '/tmp/cert.pem'
    process.env.IZG_ENDPOINT_KEY_PATH = '/tmp/key.pem'
    process.env.IZG_STATUS_ENDPOINT_URL = JSON.stringify([
      { typeId: 1, desc: 'prod', url: HUB_URL },
    ])
  })

  it('calls the status history path of the named destination', async () => {
    const res = await history(['1', 'md'])

    expect(res.statusCode).toBe(200)
    expect(res.body).toEqual([{ status: 'Connected' }])
    expect(mockGet).toHaveBeenCalledTimes(1)
    expect(mockGet.mock.calls[0][0]).toBe(`${HUB_URL}/md`)
    expect(mockFetchDestination).toHaveBeenCalledWith('md', 1)
  })

  it.each([
    '../../rest/headers',
    '../../rest/data/Destination',
    '../../rest/status/md',
    '..%2F..%2Frest%2Fheaders',
    '%2e%2e',
    '..;',
    '..%3b',
    'md?x=1',
    'md#x',
    'md/x',
    'md\\x',
  ])('answers 400 for %j and makes no Hub call', async (destId) => {
    const res = await history(['1', destId])

    expect(res.statusCode).toBe(400)
    expect(mockGet).not.toHaveBeenCalled()
    expect(mockFetchDestination).not.toHaveBeenCalled()
  })

  it('answers 400 for an unknown or malformed destination type', async () => {
    for (const destTypeId of ['0', '99', '1.0', 'x']) {
      const res = await history([destTypeId, 'md'])
      expect(res.statusCode).toBe(400)
    }
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('answers 404 for a destination that does not exist, with no Hub call', async () => {
    mockFetchDestination.mockResolvedValue(null)

    const res = await history(['1', 'nosuch'])

    expect(res.statusCode).toBe(404)
    expect(mockGet).not.toHaveBeenCalled()
  })
})
