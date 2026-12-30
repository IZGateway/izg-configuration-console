import NextAuth from 'next-auth'
import OktaProvider from 'next-auth/providers/okta'
import { randomUUID } from 'crypto'
import logger from '../../../../logger'
import {
  getGroupsFromClaims,
  getGroupsFromJwt,
  mergeGroups,
  rolesFromGroups,
} from '../../../lib/security/rolemapping'
import { isApiKeyManagementEnabled } from '../../../lib/security/apiKeyAuthz'
import {
  createSignInRecord,
  newSignInNonce,
  deleteSignInRecord,
  refreshSignInRecord,
} from '../../../lib/security/oktaSessionCheck'
import {
  callOktaUserinfo,
  userinfoEndpoint,
} from '../../../lib/security/oktaUserinfo'
import { resolveNextAuthDebug } from '../../../lib/security/nextAuthDebug'

const userInfoEndpoint = userinfoEndpoint()
// IGDD-4142: anything other than NODE_ENV development/test ignores
// NEXTAUTH_DEBUG=true unless NEXTAUTH_DEBUG_ALLOW_IN_PRODUCTION=true is also
// set. Debug mode logs auth cookie values and OAuth callback details.
const nextAuthDebug = resolveNextAuthDebug()
if (nextAuthDebug.suppressed) {
  logger.warn(
    `NEXTAUTH_DEBUG=true ignored outside development/test (NODE_ENV=${
      process.env.NODE_ENV ?? 'unset'
    }); set NEXTAUTH_DEBUG_ALLOW_IN_PRODUCTION=true to override`
  )
}
export const authOptions = {
  debug: nextAuthDebug.debug,
  providers: [
    OktaProvider({
      clientId: process.env.OKTA_CLIENT_ID,
      clientSecret: process.env.OKTA_CLIENT_SECRET,
      issuer: process.env.NEXT_PUBLIC_OKTA_ISSUER,
      idToken: true,
      authorization: { params: { scope: 'openid email profile groups' } },
    }),
  ],
  session: {
    maxAge: 30 * 60, // 30 mins
    jwt: true,
  },
  callbacks: {
    async session({ session, token, user }) {
      if (token) {
        session.user.id = token.id
        // ALL held roles, not the first match. Recomputed from token.groups on
        // every call, so a JWT issued before this change still resolves
        // correctly and no in-flight session needs migrating.
        //
        // `session.user.role` (singular) is deliberately NOT set. Nothing
        // displays it and the audit context does not capture it, so keeping it
        // would only preserve a footgun: any reader still using it would compile
        // and silently apply single-role logic.
        session.user.roles = rolesFromGroups(token.groups)
        session.user.jurisdictions = token.jurisdictions
        // Read at request time (not build time) so the feature-wide API Key
        // Management kill switch can be flipped via env var without a
        // redeploy — the nav link (menuItems.tsx) needs it client-side, and
        // this session payload is the existing vehicle for that (same as
        // roles/jurisdictions above).
        session.apiKeyManagementEnabled = isApiKeyManagementEnabled()
      }
      return session
    },
    async jwt({ token, user, account, profile, isNewUser, idToken }) {
      if (account) {
        token.idToken = idToken
        token.id_token = account.id_token
        token.provider = account.provider
        token.sub = account.providerAccountId
        token.id = profile.id

        // Generate an opaque, CC-owned session identifier (stable for the life
        // of this login session) and capture the Okta login timestamp + token
        // id for the audit-log identity (IGDD-2223). Decoding is best-effort:
        // a failure here must never break sign-in.
        token.sessionId = randomUUID()
        try {
          const idTokenJwt = account.id_token
          if (idTokenJwt) {
            const payload = JSON.parse(
              Buffer.from(idTokenJwt.split('.')[1], 'base64url').toString('utf8')
            )
            token.authTime = payload.auth_time
            token.oktaJti = payload.jti
          }
        } catch (error) {
          logger.warn('Failed to decode id_token for audit fields', {
            errorMessage: error instanceof Error ? error.message : String(error),
          })
        }

        // Fetch userinfo before resolving roles: it supplies `jurisdictions`
        // (tenancy) and is also one of the four group sources merged below.
        //
        // This call is also the sign-in's confirmation from Okta (IGDD-4081): if
        // it cannot confirm the user, sign-in fails here, before any session
        // identifier is issued or any sign-in record is created. It used to log
        // the failure and carry on with no jurisdictions.
        // Timeout and retry rules are in oktaUserinfo.ts.
        const userinfoResult = await callOktaUserinfo(account.access_token)
        if (userinfoResult.kind !== 'ok') {
          logger.error('Failed to fetch user info from Okta', {
            outcome: userinfoResult.kind,
            statusCode:
              userinfoResult.kind === 'invalid'
                ? userinfoResult.status
                : userinfoResult.status ?? null,
            reason: userinfoResult.kind === 'unreachable' ? userinfoResult.reason : null,
            endpoint: userinfoEndpoint,
            userId: profile.id,
            operation: 'jwt_callback',
          })
          throw new Error(
            'Sign-in refused: Okta userinfo could not confirm the user'
          )
        }
        const userInfo: unknown = userinfoResult.data
        // The answer must be about the user who just signed in. Otherwise its
        // groups and jurisdictions would be applied to this session.
        if ((userInfo as { sub?: string }).sub !== token.sub) {
          logger.error('Sign-in refused: Okta userinfo is for a different user', {
            endpoint: userInfoEndpoint,
            userId: profile.id,
            operation: 'jwt_callback',
          })
          throw new Error(
            'Sign-in refused: Okta userinfo could not confirm the user'
          )
        }
        const data = userInfo as { jurisdictions?: string[] }
        // Default to [] (not undefined) when Okta's userinfo response omits
        // the claim, so a jurisdiction-scoped role with no jurisdictions set
        // fails closed (empty reach) instead of crashing downstream `.join`/
        // `.map` calls that assume an array (e.g. fetchEndpointStatus.ts).
        token.jurisdictions =
          data?.jurisdictions?.map((j) => j.toLowerCase()) ?? []

        // Okta can be configured to place the groups claim in any of these, and
        // which one it lands in is tenant configuration CC does not control.
        // Reading only `profile.groups` made a restrictive ID-token groups-claim
        // filter a single point of failure whose symptom — no role — is
        // indistinguishable from the group not existing. Union of all four, so a
        // group present in any one of them counts. Never subtractive.
        token.groups = mergeGroups(
          getGroupsFromClaims(profile),
          getGroupsFromJwt(account.id_token),
          getGroupsFromJwt(account.access_token),
          getGroupsFromClaims(userInfo)
        )

        // Okta has authenticated the user and userinfo has confirmed them: remember
        // that on the server, in memory only, so a later request can be checked
        // against it (IGDD-4081). The nonce goes only into the encrypted cookie;
        // the record keeps its hash. Never add it to a log line (Decision 15).
        token.signInNonce = newSignInNonce()
        createSignInRecord({
          sessionId: token.sessionId,
          sub: token.sub,
          oktaJti: token.oktaJti,
          authTime: token.authTime,
          signInNonce: token.signInNonce,
        })

        // Emit a once-per-login authorization snapshot. Okta group membership
        // is mutable, so this captures point-in-time authorization tied to the
        // sessionId; ordinary log lines carry sessionUser but not groups (IGDD-2223).
        // Logs the FULL role set: with a union model, recording one role would
        // make "which role authorized this action?" unanswerable afterwards.
        logger.info('Session established', {
          sessionUser: {
            name: profile.name ?? token.name,
            userId: token.sub,
            email: profile.email ?? token.email,
            sessionId: token.sessionId,
            jti: token.oktaJti,
            authTime: token.authTime,
          },
          groups: token.groups,
          roles: rolesFromGroups(token.groups),
        })
      } else if (typeof token?.sessionId === 'string') {
        // Every later call comes from next-auth re-issuing the cookie with a new
        // expiry (`/api/auth/session`, `getServerSession`). Slide the sign-in
        // record with it, so the record does not expire before the cookie
        // (review of PR #832). Only a fully matching cookie refreshes it.
        refreshSignInRecord({
          sessionId: token.sessionId,
          sub: token.sub,
          oktaJti: token.oktaJti,
          authTime: token.authTime,
          signInNonce: token.signInNonce,
        })
      }
      return token
    },
  },
  events: {
    // Sign-out ends the server's record of the sign-in, so a copy of the cookie
    // stops working at once instead of at the idle expiry (IGDD-4081).
    async signOut({ token }) {
      deleteSignInRecord(token?.sessionId)
    },
  },
}
export default NextAuth(authOptions)
