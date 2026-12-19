import * as React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { signOut } from 'next-auth/react'
import SessionBindingFailed from './SessionBindingFailed'
import type { BindFailure } from '../lib/sessionBinding'

jest.mock('next-auth/react', () => ({ signOut: jest.fn() }))

describe('SessionBindingFailed (review of PR #832)', () => {
  beforeEach(() => jest.clearAllMocks())

  it.each<[BindFailure, RegExp]>([
    ['key_conflict', /different security key/],
    ['session_ended', /session has ended/],
    ['bind_unreachable', /could not be reached/],
    ['bind_failed', /could not secure your session\./],
    ['key_unavailable', /could not create or store the security key/],
  ])('explains %s', (reason, detail) => {
    render(<SessionBindingFailed reason={reason} />)
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(detail)
  })

  it.each<BindFailure>(['key_conflict', 'session_ended', 'bind_unreachable'])(
    'offers signing in again as the fix for %s',
    (reason) => {
      render(<SessionBindingFailed reason={reason} />)
      expect(screen.getByText(/Sign in again to start a new session/)).toBeInTheDocument()
      expect(screen.queryByText(/may not fix this/)).not.toBeInTheDocument()
    }
  )

  it.each<BindFailure>(['bind_failed', 'key_unavailable'])(
    'does not promise that signing in again fixes %s',
    (reason) => {
      render(<SessionBindingFailed reason={reason} />)
      expect(screen.queryByText(/Sign in again to start a new session/)).not.toBeInTheDocument()
      expect(screen.getByText(/may not fix this/)).toBeInTheDocument()
    }
  )

  it('tells a browser without key storage what to change', () => {
    render(<SessionBindingFailed reason="key_unavailable" />)
    expect(screen.getByText(/normal \(not private\) window/)).toBeInTheDocument()
  })

  it('signs out, so the next sign-in starts an unbound session', () => {
    render(<SessionBindingFailed reason="key_conflict" />)
    fireEvent.click(screen.getByRole('button', { name: 'Sign in again' }))
    expect(signOut).toHaveBeenCalledWith({ callbackUrl: '/' })
  })

  it('links to the help desk', () => {
    render(<SessionBindingFailed reason="bind_failed" />)
    expect(screen.getByRole('link', { name: 'Need Help' })).toHaveAttribute(
      'href',
      expect.stringContaining('support.izgateway.org')
    )
  })
})
