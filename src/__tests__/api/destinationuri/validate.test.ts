/**
 * @jest-environment node
 *
 * IGDD-4087: the validation endpoint applies the destination allowlist and
 * reports a refused URL with the same text as every other call site.
 */
jest.mock('next-auth', () => ({ getServerSession: jest.fn() }))
jest.mock('next-auth/jwt', () => ({ getToken: jest.fn() }))
jest.mock('../../../pages/api/auth/[...nextauth]', () => ({ authOptions: {} }))
jest.mock('../../../lib/accesshelper', () => ({
  __esModule: true,
  default: jest.fn(),
}))
jest.mock('../../../../logger', () => ({
  __esModule: true,
  default: {
    info: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
  },
}))
jest.mock('dns', () => {
  class Resolver {
    resolve4 = jest.fn().mockResolvedValue(['93.184.216.34'])
    resolve6 = jest.fn().mockResolvedValue([])
  }
  return { promises: { Resolver } }
})

import { getServerSession } from 'next-auth'
import { getToken } from 'next-auth/jwt'
import hasAccessToDestId from '../../../lib/accesshelper'
import handler from '../../../pages/api/destinationuri/validate'
import { setRulesReaderForTests } from '../../../lib/security/destinationAllowlist'

const PREFIX = '/example/console/test'

const call = async (destUri: string) => {
  const req: any = {
    method: 'POST',
    url: '/api/destinationuri/validate',
    headers: {},
    query: {},
    body: { destId: 'dest1', destTypeId: 1, destUri },
  }
  const res: any = {
    status: jest.fn(() => res),
    json: jest.fn(() => res),
    setHeader: jest.fn(),
    send: jest.fn(),
  }
  await handler(req, res)
  return res
}

beforeEach(() => {
  jest.clearAllMocks()
  process.env.CONFIG_PARAMETER_PREFIX = PREFIX
  setRulesReaderForTests(async (names) =>
    names.includes(`${PREFIX}/url-rule/global`)
      ? { [`${PREFIX}/url-rule/global`]: '*.gov' }
      : {}
  )
  ;(getServerSession as jest.Mock).mockResolvedValue({
    user: { email: 'editor@example.com', roles: ['IZG Operations'] },
  })
  ;(getToken as jest.Mock).mockResolvedValue({ sub: 'user-sub' })
  ;(hasAccessToDestId as jest.Mock).mockReturnValue(true)
})

afterAll(() => {
  setRulesReaderForTests()
  delete process.env.CONFIG_PARAMETER_PREFIX
})

describe('POST /api/destinationuri/validate destination allowlist (IGDD-4087)', () => {
  it('accepts a listed host', async () => {
    const res = await call('https://service.example.gov/soap')
    expect(res.status).toHaveBeenCalledWith(200)
  })

  it('refuses an unlisted host with the support text', async () => {
    const res = await call('https://capture.example.com/soap')
    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({
      error:
        'This URL (https://capture.example.com/soap) is not permitted. Contact IZ Gateway support for approval.',
    })
  })
})
