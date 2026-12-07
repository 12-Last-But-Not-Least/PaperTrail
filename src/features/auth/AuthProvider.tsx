import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { browserAuth } from './browserAuth'
import { InvalidHandleError, type FetchHandler, type Identity } from './session'

type AuthOperation = 'restore' | 'sign-in' | 'sign-out'

interface AuthContextValue {
  identity: Identity | null
  pending: AuthOperation | null
  error: string | null
  /** Authorized requests to the signed-in account's PDS, or `null` when signed out. */
  fetchHandler: FetchHandler | null
  signIn(handle: string): Promise<void>
  signOut(): Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function hasCallbackFragment() {
  const hash = window.location.hash
  if (!hash || hash.startsWith('#/')) return false
  const params = new URLSearchParams(hash.slice(1))
  return params.has('state') && (params.has('code') || params.has('error'))
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [identity, setIdentity] = useState<Identity | null>(null)
  const [pending, setPending] = useState<AuthOperation | null>('restore')
  const [error, setError] = useState<string | null>(null)
  const fetchHandler = useMemo(() => (identity ? browserAuth.getFetchHandler() : null), [identity])

  useEffect(() => {
    let mounted = true
    const unsubscribe = browserAuth.onSessionEnded(() => setIdentity(null))

    void browserAuth.restoreSession().then(
      (restored) => { if (mounted) setIdentity(restored) },
      () => {
        if (!mounted) return
        // Client setup can fail before the SDK removes the callback fragment.
        if (hasCallbackFragment()) {
          window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
        }
        setError('Could not complete sign-in or restore your session. Try signing in again.')
      },
    ).finally(() => {
      if (mounted) setPending(null)
    })

    return () => {
      mounted = false
      unsubscribe()
    }
  }, [])

  async function signIn(handle: string) {
    if (pending || identity) return
    setPending('sign-in')
    setError(null)
    try {
      await browserAuth.signIn(handle)
    } catch (error) {
      setError(error instanceof InvalidHandleError
        ? error.message
        : 'Could not sign in. Check your handle and try again.')
    } finally {
      setPending(null)
    }
  }

  async function signOut() {
    if (pending || !identity) return
    setPending('sign-out')
    setError(null)
    try {
      await browserAuth.signOut()
    } catch {
      setError('Signed out of PaperTrail. Your provider could not confirm that access was revoked.')
    } finally {
      setPending(null)
    }
  }

  // Let the SDK consume the OAuth fragment before HashRouter reads an initial route.
  if (pending === 'restore' && hasCallbackFragment()) {
    return <main><p role="status">Completing sign-in…</p></main>
  }

  return (
    <AuthContext.Provider value={{ identity, pending, error, fetchHandler, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth must be used within AuthProvider')
  return auth
}
