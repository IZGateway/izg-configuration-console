/* eslint-disable @typescript-eslint/no-var-requires */
import { SessionProvider, useSession } from 'next-auth/react'
import { useEffect, useRef, useState } from 'react'
import { buildDpopProof } from '../lib/dpop'
import { storeKeyPair, loadKeyPair, clearSessionKeys } from '../lib/sessionKeys'
import { CacheProvider } from '@emotion/react'
import { ThemeProvider, CssBaseline, createTheme } from '@mui/material'
import Layout, { type PageWithFooter } from '../components/Layout'
import '@fontsource/ubuntu/300.css'
import '@fontsource/ubuntu/400.css'
import '@fontsource/ubuntu/500.css'
import '@fontsource/ubuntu/700.css'
import createEmotionCache from '../utility/createEmotionCache'
import blueThemeOptions from '../styles/theme/blueThemeOptions'
import { AppProvider } from '../contexts/app'
import { SWRConfig } from 'swr'
import fetch from '../lib/fetch'
import GoogleAnalytics from '../components/GoogleAnalytics'
import React from 'react'
import NavigationLoader from '../components/NavigationLoader'
import PageLoading from '../components/Loader/PageLoading'
import SessionBindingFailed from '../components/SessionBindingFailed'
import { bindBrowserKey, type BindFailure } from '../lib/sessionBinding'

if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  const ReactDOM = require('react-dom')
  const axe = require('@axe-core/react')
  axe(React, ReactDOM, 1000)
}

const clientSideEmotionCache = createEmotionCache()
const blueTheme = createTheme(blueThemeOptions)

const MyApp = (props) => {
  const {
    Component,
    emotionCache = clientSideEmotionCache,
    pageProps: { session, ...pageProps },
  } = props

  // A page opts in to the footer with a static `showFooter`. Its access-denied
  // render does not get one, because that is not the page itself.
  const showFooter =
    Boolean((Component as PageWithFooter).showFooter) && !pageProps.accessDenied

  // Auth sits inside the emotion cache and theme so its full-screen loader is
  // styled through the same cache that _document extracts, with blueTheme.
  return (
    <SessionProvider session={session}>
      <CacheProvider value={emotionCache}>
        <ThemeProvider theme={blueTheme}>
          <CssBaseline />
          <Auth>
            <Layout showFooter={showFooter}>
              <AppProvider>
                <SWRConfig value={{ fetcher: fetch }}>
                  <GoogleAnalytics />
                  <NavigationLoader />
                  <Component {...pageProps} />
                </SWRConfig>
              </AppProvider>
            </Layout>
          </Auth>
        </ThemeProvider>
      </CacheProvider>
    </SessionProvider>
  )
}

/**
 * Auth wraps every page and enforces DPoP session binding for all authenticated
 * requests. It runs once per browser tab session — Next.js Pages Router keeps
 * this component mounted across client-side navigation, so initialization does
 * not repeat when the user moves between pages.
 *
 * DPoP overview — RFC 9449:
 *   https://www.rfc-editor.org/rfc/rfc9449
 * Web Cryptography API — crypto.subtle:
 *   https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto
 */
function Auth({ children }) {
  const { status } = useSession({ required: true })

  // Guards against running DPoP initialization more than once per mount.
  // useRef is used rather than useState because changing the ref must not
  // trigger a re-render, and because the ref value persists across the
  // double-mount cycle that React 18 Strict Mode introduces in development.
  // The cleanup function resets the flag so that a genuine remount (e.g.
  // after error recovery) re-initializes correctly.
  const dpopInitialized = useRef(false)

  // Children are not rendered until DPoP initialization has settled. Child
  // effects run before the parent's, so without this gate a page's SWR fetches
  // fire on mount — before the interceptor exists — and go out with no proof.
  // A session cookie that was already bound on an earlier page load makes the
  // middleware enforce DPoP on those requests, so they are redirected to the
  // sign-in page and the fetcher receives HTML instead of JSON. This was the
  // intermittent "Unexpected token '<'" failure: it only reproduced when the
  // first data request lost the race against bind-session.
  const [dpopReady, setDpopReady] = useState(false)

  // Set when binding fails. The Node check rejects every API call from an
  // unbound session (IGDD-4081), so the app is not rendered over one: the user
  // gets an explanation and a way out instead of a page whose every request
  // fails with a 401 and raises a security alert (review of PR #832).
  const [bindFailure, setBindFailure] = useState<BindFailure | null>(null)

  useEffect(() => {
    // Only initialize when the user is authenticated and we have not already done so.
    if (status !== 'authenticated' || dpopInitialized.current) return
    dpopInitialized.current = true

    // Capture the real window.fetch before replacing it, so the interceptor
    // can delegate to the original and the cleanup can restore it.
    const originalFetch = window.fetch

    // Set by the cleanup function. A remount (Strict Mode's second cycle, Fast
    // Refresh, error recovery) restores the original fetch and resets the guard,
    // so an in-flight init from the previous cycle must not install its now-stale
    // interceptor on top of the new one — its private key may no longer be the
    // one bound to the session, which would fail every subsequent proof.
    let cancelled = false

    ;(async () => {
      try {
        // Resolve the ECDSA key pair, serialized across tabs via Web Locks.
        // Without a lock, two tabs opening simultaneously could both see an
        // empty IndexedDB, generate different key pairs, and race to overwrite
        // each other's boundPublicKey in the session — leaving the first tab
        // with an unbound key whose proofs the middleware rejects.
        //
        // The lock ensures only one tab runs the load-or-generate block at a
        // time. The second tab to acquire the lock re-checks IndexedDB and
        // finds the first tab's key, so both tabs end up using the same pair.
        //
        // Web Locks API — MDN:
        //   https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API
        const resolveKeyPair = async (): Promise<{
          privateKey: CryptoKey
          publicKeyJwk: JsonWebKey
        }> => {
          // Re-check IndexedDB inside the lock — a concurrent tab may have
          // stored a key pair between this tab's initial check and lock acquire.
          const existing = await loadKeyPair()
          if (existing) return existing

          // Generate a non-exportable ECDSA P-256 key pair.
          // extractable=false (the second argument) is enforced by the browser's
          // cryptographic subsystem — the raw private key bytes can never be read
          // out by JavaScript, CDP, or any other software path.
          const keyPair = await crypto.subtle.generateKey(
            { name: 'ECDSA', namedCurve: 'P-256' },
            false,   // extractable=false — private key material stays in crypto subsystem
            ['sign', 'verify']
          )
          // Export only the public key as JWK so it can be sent to the server.
          // The private key is never exported — it stays inside the crypto subsystem.
          const publicKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey)
          await storeKeyPair(keyPair.privateKey, publicKeyJwk)
          return { privateKey: keyPair.privateKey, publicKeyJwk }
        }

        // navigator.locks is available in all IZG-supported browsers
        // (Chrome 69+, Edge 79+, Firefox 96+, Safari 15.4+). The fallback
        // path is defensive — without locks, the rare same-instant multi-tab
        // race is not prevented, but all other scenarios are unaffected.
        // Bind the session: POST the public key JWK to the server so it can be
        // stored in the NextAuth JWT. The server will re-issue the session cookie
        // with boundPublicKey included. After this, the middleware will require a
        // valid DPoP proof on every protected request.
        // Use originalFetch directly — the interceptor is not yet installed.
        const result = await bindBrowserKey({
          resolveKeyPair: async () =>
            navigator.locks
              ? await navigator.locks.request('dpop-key-init', resolveKeyPair)
              : await resolveKeyPair(),
          fetch: originalFetch,
        })

        if (cancelled) return

        // The response is checked: a refused or failed binding leaves the
        // session unbound, and the interceptor is not installed over it.
        if (result.ok === false) {
          setBindFailure(result.reason)
          return
        }
        const { privateKey } = result

        // Install the fetch interceptor. Every outgoing request is intercepted
        // to attach a fresh DPoP proof scoped to that request's URL path and method.
        // The proof is a compact JWT signed with the session's private key.
        window.fetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
          try {
            // Resolve the request URL to extract the pathname. The proof binds
            // to the path only — query string is excluded to avoid mismatch with
            // the server's verifyDpopProof check (RFC 9449 §4.2 uses the full
            // URI, but we scope to pathname to avoid query-string drift issues
            // with Next.js rewrites).
            const request =
              typeof input !== 'string' && !(input instanceof URL)
                ? (input as Request)
                : null
            const urlObj = new URL(
              typeof input === 'string'
                ? input
                : input instanceof URL
                  ? input.href
                  : (input as Request).url,
              window.location.origin
            )
            // When called as fetch(new Request(...)), the method lives on the
            // Request rather than in init. Reading only init.method would sign
            // "GET" for a POST and the htm binding check would reject the proof.
            const method = init.method ?? request?.method ?? 'GET'

            const proof = await buildDpopProof(privateKey, urlObj.pathname, method)

            // Merge the proof into the existing headers rather than replacing
            // them, so caller-supplied headers are preserved. Two details matter:
            // object-spreading a Headers instance or a [key, value][] array
            // silently yields {}, and an init.headers we synthesize here would
            // override a Request's own headers wholesale — so seed from the
            // Request when the caller supplied no init.headers.
            const headers = new Headers(init.headers ?? request?.headers)
            headers.set('x-dpop-proof', proof)
            init = { ...init, headers }
          } catch {
            // If proof generation fails for any reason, fall through and send the
            // request without a proof rather than breaking the call entirely.
            // The middleware will reject the request if a proof is required.
          }
          return originalFetch(input, init)
        }
      } catch {
        // bindBrowserKey never throws, so this is an unexpected failure while
        // installing the interceptor. Treat it like a failed binding: an
        // unbound session cannot make API calls (IGDD-4081).
        if (!cancelled) setBindFailure('bind_failed')
      } finally {
        // Release the render gate whether init succeeded or failed: a failure
        // must not leave the app stuck on the loading state forever. If binding
        // failed, `bindFailure` is set and the failure page renders instead of
        // the app, so no request goes out from the unbound session.
        if (!cancelled) setDpopReady(true)
      }
    })()

    return () => {
      cancelled = true
      // Re-gate children so a re-initialization cannot overlap with page
      // requests that would be sent while no interceptor is installed.
      setDpopReady(false)
      setBindFailure(null)
      // Reset the guard so a genuine remount (Strict Mode second cycle, error
      // recovery) can re-initialize DPoP from scratch.
      dpopInitialized.current = false
      // Restore the original fetch so the interceptor is not left installed
      // after the component unmounts.
      window.fetch = originalFetch
      // Remove the key pair from IndexedDB on unmount (tab close, logout).
      clearSessionKeys().catch(() => undefined)
    }
  }, [status])

  // `status === 'authenticated'` is required in the second condition: when the
  // user is unauthenticated the init effect never runs, so dpopReady stays false
  // and gating on it alone would block the sign-in redirect behind a loader.
  if (status === 'loading' || (status === 'authenticated' && !dpopReady)) {
    return <PageLoading fullScreen />
  }
  if (status === 'authenticated' && bindFailure) {
    return <SessionBindingFailed reason={bindFailure} />
  }
  return children
}

export default MyApp
