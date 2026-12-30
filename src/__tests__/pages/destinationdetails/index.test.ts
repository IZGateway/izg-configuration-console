/**
 * @jest-environment node
 */

// IGDD-4136: the Destination Details page gate and its props. The props reach
// the browser, so the test asserts that only the five displayed values are
// sent, and that a role without the capability gets no destination data.

const mockGetServerSession = jest.fn()
const mockFetchLoggedInUsersDestinations = jest.fn()

jest.mock('next-auth', () => ({
  __esModule: true,
  getServerSession: (...args: unknown[]) => mockGetServerSession(...args),
}))

jest.mock('next-auth/jwt', () => ({
  __esModule: true,
  getToken: jest.fn().mockResolvedValue(null),
}))

jest.mock('../../../pages/api/auth/[...nextauth]', () => ({ authOptions: {} }))

jest.mock('../../../lib/db/DbClientFactory', () => ({
  __esModule: true,
  default: {
    getDbClient: jest.fn().mockResolvedValue({
      fetchLoggedInUsersDestinations: (...args: unknown[]) =>
        mockFetchLoggedInUsersDestinations(...args),
    }),
  },
}))

jest.mock('../../../../logger', () => ({
  __esModule: true,
  default: {
    info: jest.fn(),
    debug: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}))

import { getServerSideProps } from '../../../pages/destinationdetails/index'

const context = () =>
  ({
    req: { headers: {}, socket: {}, method: 'GET' },
    res: {},
    resolvedUrl: '/destinationdetails',
  } as unknown as Parameters<typeof getServerSideProps>[0])

const signIn = (roles: string[], jurisdictions: string[] = []) =>
  mockGetServerSession.mockResolvedValue({
    user: { email: 'u@example.com', roles, jurisdictions },
  })

const destination = (destId: string, typeId: number, type: string) => ({
  destId,
  destinationType: { typeId, type },
  destUri: 'https://iis.example.test/soap',
  username: 'secret-user',
  password: 'secret-pass',
  facilityId: `FAC-${destId}`,
  MSH3: 'x',
  MSH5: `MSH5-${destId}`,
  MSH6: `MSH6-${destId}`,
  MSH11: 'T',
})

describe('destinationdetails getServerSideProps', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockFetchLoggedInUsersDestinations.mockResolvedValue([
      destination('tx', 2, 'TEST'),
      destination('az', 1, 'PRODUCTION'),
    ])
  })

  it.each(['IZG Program', 'IZG Operations', 'IZG Support', 'IZG Security'])(
    'lets %s in, with global reach',
    async (role) => {
      signIn([role])
      const result: any = await getServerSideProps(context())

      expect(result.props.accessDenied).toBeFalsy()
      expect(mockFetchLoggedInUsersDestinations).toHaveBeenCalledWith(true, [])
    }
  )

  it.each([
    'Jurisdiction Operations',
    'Jurisdiction Support',
    'Jurisdiction Security',
    'Sender Operations',
  ])('denies %s in place and reads no destinations', async (role) => {
    signIn([role], ['az'])
    const result: any = await getServerSideProps(context())

    expect(result.props.accessDenied).toBe(true)
    expect(result.redirect).toBeUndefined()
    expect(mockFetchLoggedInUsersDestinations).not.toHaveBeenCalled()
  })

  it('sends only the five displayed values, sorted by destination id', async () => {
    signIn(['IZG Program'])
    const result: any = await getServerSideProps(context())

    expect(result.props.destinations).toEqual([
      {
        destId: 'az',
        destTypeId: 1,
        destType: 'PRODUCTION',
        facilityId: 'FAC-az',
        MSH5: 'MSH5-az',
        MSH6: 'MSH6-az',
        MSH11: 'T',
      },
      expect.objectContaining({ destId: 'tx' }),
    ])
    expect(JSON.stringify(result.props)).not.toMatch(/secret|iis\.example/)
  })

  it('redirects an unauthenticated request to sign-in', async () => {
    mockGetServerSession.mockResolvedValue(null)
    const result: any = await getServerSideProps(context())

    expect(result.redirect.destination).toBe('/api/auth/signin')
  })
})
