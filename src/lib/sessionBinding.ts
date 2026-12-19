/**
 * Browser side of DPoP session binding (IGDD-4081, review of PR #832).
 *
 * The Node check rejects every API call from a session with no bound key, so a
 * failed binding is no longer something the app can carry on past: every page
 * would load and then fail each request with a 401 and an alerting
 * `InvalidSession` event. This module reports why binding failed, so `_app.tsx`
 * can stop and tell the user, instead of installing the fetch interceptor over
 * an unbound session.
 *
 * The browser APIs are passed in, so the logic can be tested without IndexedDB
 * or WebCrypto.
 */

export type BindFailure =
  /** The key pair could not be loaded, created or stored (no IndexedDB, WebCrypto or Web Locks). */
  | 'key_unavailable'
  /** The session is already bound to a different key (409). */
  | 'key_conflict'
  /** The session has expired or is not readable (401). */
  | 'session_ended'
  /** bind-session answered another error, for example a cookie too large to re-issue (500). */
  | 'bind_failed'
  /** bind-session could not be reached at all. */
  | 'bind_unreachable'

export type BindResult =
  | { ok: true; privateKey: CryptoKey }
  | { ok: false; reason: BindFailure }

export interface BindDeps {
  /** Loads the tab's key pair or creates and stores one (serialized across tabs by the caller). */
  resolveKeyPair: () => Promise<{ privateKey: CryptoKey; publicKeyJwk: JsonWebKey }>
  /** The real `window.fetch`: the DPoP interceptor is not installed yet. */
  fetch: typeof fetch
}

/** Map the bind-session status to a failure, or `null` for success. */
export function classifyBindStatus(status: number): BindFailure | null {
  if (status >= 200 && status < 300) return null
  if (status === 409) return 'key_conflict'
  if (status === 401) return 'session_ended'
  return 'bind_failed'
}

/** Resolve the key pair and bind its public half to the session. Never throws. */
export async function bindBrowserKey(deps: BindDeps): Promise<BindResult> {
  let keyPair: { privateKey: CryptoKey; publicKeyJwk: JsonWebKey }
  try {
    keyPair = await deps.resolveKeyPair()
  } catch {
    return { ok: false, reason: 'key_unavailable' }
  }

  // Call fetch as a plain function, never as `deps.fetch(...)`: the browser's
  // `window.fetch` throws "Illegal invocation" when its `this` is not the
  // window, which made every binding fail as unreachable.
  const { fetch: fetchFn } = deps
  let response: Response
  try {
    response = await fetchFn('/api/auth/bind-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ publicKey: keyPair.publicKeyJwk }),
    })
  } catch {
    return { ok: false, reason: 'bind_unreachable' }
  }

  const failure = classifyBindStatus(response.status)
  return failure ? { ok: false, reason: failure } : { ok: true, privateKey: keyPair.privateKey }
}
