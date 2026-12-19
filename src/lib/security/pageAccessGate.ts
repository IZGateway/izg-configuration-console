import type { GetServerSideProps, GetServerSidePropsContext } from 'next'
import { withRequestContext } from '../requestContext'
import type { Context } from '../Context'
import { subjectOf } from './authzsubject'
import { logAccessDenied } from './accessDeniedAudit'
import { decideCapability, entryCapabilityOf } from './accessregistry'
import type { GatedRoute } from './accessregistry'
import {
  logInvalidSession,
  logOktaUnreachable,
  requestFacts,
} from './invalidSessionAudit'

/**
 * Enforcer 1 of 2: the server-side page gate (IGDD-3472).
 *
 * The other is `enforceRouteAuthz` in the API middleware. Neither contains
 * policy — both call the same untouched `can()`. This one exists so that
 * gating a page is one line at the page, and so a denial renders a message
 * rather than redirecting.
 *
 * ## Why `getServerSideProps` and not `src/middleware.ts`
 *
 * A client-side navigation fetches `/_next/data/<buildId>/<page>.json`, not
 * `/<page>`. A middleware gate would have to normalize that path or in-app
 * navigation silently bypasses it, whereas `getServerSideProps` runs for both
 * automatically. Middleware would also put `/api/auth/*` and sign-in inside the
 * blast radius of a single regex.
 */

/** Added to every gated page's props. Optional, so the allowed case is `{}`. */
export type AccessDeniedProp = { accessDenied?: boolean }

/**
 * Added to every gated page's props (IGDD-4081). Set when Okta could not be
 * reached to verify the session; the page renders `VerificationFailed` in place.
 */
export type VerificationFailedProp = { verificationFailed?: boolean }

/**
 * Gate a page on the entry capability for `page`, then delegate to `handler`.
 *
 * The capability is read through `entryCapabilityOf(page)` — `PAGE_ENTRY[page]`,
 * or the `ROUTE_ENTRY` row for a route that shares another page's block — the
 * same function the navigation-visibility predicate reads, so the link and the
 * gate cannot resolve to different flags.
 *
 * Denial renders in place — `{ props: { accessDenied: true } }`, never a
 * redirect. A redirect hides the fact that access was denied and makes the
 * outcome indistinguishable from a broken link. The page component is
 * responsible for branching on the prop and rendering `<AccessDenied/>`; the
 * coverage test asserts that every file referencing `withPageAccess` also
 * references `AccessDenied`, because gating a page and handling the denial are
 * separate acts.
 *
 * An unauthenticated request is **not** a denial: it redirects to sign-in and
 * writes no audit event. Logging it would fire on every expired session, which
 * is the noise the header warning in `accessDeniedAudit.ts` exists to prevent.
 */
export function withPageAccess<
  P extends GatedRoute,
  T extends Record<string, unknown> = Record<string, never>
>(
  page: P,
  handler?: (
    context: GetServerSidePropsContext,
    requestContext: Context
  ) => ReturnType<GetServerSideProps<T & AccessDeniedProp & VerificationFailedProp>>
): GetServerSideProps<T & AccessDeniedProp & VerificationFailedProp> {
  const entry = entryCapabilityOf(page)

  // Wrap withRequestContext rather than sitting beside it, so the gate, the
  // denial event and the handler all run inside `asyncRequestContext` and the
  // event inherits the sessionUser block (userId, email, sessionId, jti) from
  // the existing ALS logger injector.
  return withRequestContext<T & AccessDeniedProp & VerificationFailedProp>(
    async (context, requestContext) => {
      // The Okta origin check ran in `buildRequestContext` (IGDD-4081). A session
      // that failed it comes back as no session, so it redirects below, exactly
      // like an expired one; the event is the difference.
      const verification = requestContext.verification
      if (verification?.status === 'invalid') {
        logInvalidSession(
          requestFacts(context.req as never, 'page', context.resolvedUrl),
          verification
        )
      }
      if (verification?.status === 'unreachable') {
        logOktaUnreachable(
          requestFacts(context.req as never, 'page', context.resolvedUrl),
          verification
        )
        return {
          props: { verificationFailed: true } as T &
            AccessDeniedProp &
            VerificationFailedProp,
        }
      }
      const session = requestContext.session
      if (!session?.user) {
        return { redirect: { destination: '/api/auth/signin', permanent: false } }
      }

      const subject = subjectOf(session)

      // These pages carry no jurisdiction in their URL, so they are authorized
      // on the capability alone; the tenancy guard is what keeps that safe when
      // the capability's data path applies no jurisdiction filter.
      //
      // The guard is evaluated **per role**, inside `decideCapability`. Asking
      // `can(...)` and `hasGlobalTenancy(subject)` as two separate questions
      // would let a scoped role holding a guarded capability borrow reach from
      // an unrelated global role — reintroducing the exact leak the guard
      // exists to prevent. Caught in review on PR #700.
      //
      // The tenancy predicate is `decideCapability`'s own default, not an
      // argument: both enforcers and the nav predicate call it the same way, so
      // there is one decision here rather than three spellings of one.
      const allowed = decideCapability(subject, entry)

      if (!allowed) {
        logAccessDenied({
          reason: 'insufficient role for page access',
          deniedAt: 'page',
          page,
          permission: `${entry.page}.${String(entry.capability)}`,
          // resolvedUrl, not req.url: on a client-side transition Next fetches
          // the /_next/data/... path, so req.url would record that while the
          // browser shows the page URL the user actually asked for.
          url: context.resolvedUrl,
          method: context.req.method,
          user: requestContext.user,
          roles: subject.roles,
        })
        // An intersection with an optional key, never a union: a union breaks
        // InferGetServerSidePropsType destructuring in the page component.
        return { props: { accessDenied: true } as T & AccessDeniedProp & VerificationFailedProp }
      }

      if (!handler) return { props: {} as T & AccessDeniedProp & VerificationFailedProp }
      return handler(context, requestContext)
    }
  )
}
