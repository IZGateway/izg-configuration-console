/**
 * @jest-environment node
 */
import { resolveNextAuthDebug } from './nextAuthDebug'

const env = (vars: Record<string, string>) => vars as NodeJS.ProcessEnv

describe('resolveNextAuthDebug (IGDD-4142)', () => {
  describe('production build', () => {
    it('ignores NEXTAUTH_DEBUG=true without the override', () => {
      expect(
        resolveNextAuthDebug(
          env({ NODE_ENV: 'production', NEXTAUTH_DEBUG: 'true' })
        )
      ).toEqual({ debug: false, suppressed: true })
    })

    it('enables debug when NEXTAUTH_DEBUG and the override are both true', () => {
      expect(
        resolveNextAuthDebug(
          env({
            NODE_ENV: 'production',
            NEXTAUTH_DEBUG: 'true',
            NEXTAUTH_DEBUG_ALLOW_IN_PRODUCTION: 'true',
          })
        )
      ).toEqual({ debug: true, suppressed: false })
    })

    it('stays off when only the override is set', () => {
      expect(
        resolveNextAuthDebug(
          env({
            NODE_ENV: 'production',
            NEXTAUTH_DEBUG_ALLOW_IN_PRODUCTION: 'true',
          })
        )
      ).toEqual({ debug: false, suppressed: false })
    })

    it.each(['TRUE', '1', 'yes', ''])(
      'treats override value %p as not set',
      (value) => {
        expect(
          resolveNextAuthDebug(
            env({
              NODE_ENV: 'production',
              NEXTAUTH_DEBUG: 'true',
              NEXTAUTH_DEBUG_ALLOW_IN_PRODUCTION: value,
            })
          ).debug
        ).toBe(false)
      }
    )
  })

  describe.each(['staging', 'Development', 'PRODUCTION', '', undefined])(
    'non-local NODE_ENV=%p (fails closed)',
    (nodeEnv) => {
      const base = nodeEnv === undefined ? {} : { NODE_ENV: nodeEnv }

      it('ignores NEXTAUTH_DEBUG=true without the override', () => {
        expect(
          resolveNextAuthDebug(env({ ...base, NEXTAUTH_DEBUG: 'true' }))
        ).toEqual({ debug: false, suppressed: true })
      })

      it('enables debug with the override', () => {
        expect(
          resolveNextAuthDebug(
            env({
              ...base,
              NEXTAUTH_DEBUG: 'true',
              NEXTAUTH_DEBUG_ALLOW_IN_PRODUCTION: 'true',
            })
          )
        ).toEqual({ debug: true, suppressed: false })
      })
    }
  )

  describe.each(['development', 'test'])('NODE_ENV=%p', (nodeEnv) => {
    const base = { NODE_ENV: nodeEnv }

    it('enables debug when NEXTAUTH_DEBUG=true', () => {
      expect(
        resolveNextAuthDebug(env({ ...base, NEXTAUTH_DEBUG: 'true' }))
      ).toEqual({ debug: true, suppressed: false })
    })

    it.each([undefined, 'false', 'TRUE', '1'])(
      'leaves debug off when NEXTAUTH_DEBUG=%p',
      (value) => {
        const vars =
          value === undefined ? base : { ...base, NEXTAUTH_DEBUG: value }
        expect(resolveNextAuthDebug(env(vars))).toEqual({
          debug: false,
          suppressed: false,
        })
      }
    )
  })
})
