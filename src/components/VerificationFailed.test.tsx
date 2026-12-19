import { render, screen } from '@testing-library/react'
import { HELP_DESK_URL } from '../lib/helpDesk'

// The page chrome pulls in routing and session providers that this test does not
// need; the message and the link are what is under test.
jest.mock('./Container', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
jest.mock('./AppHeader', () => ({ __esModule: true, default: () => null }))

import VerificationFailed from './VerificationFailed'

describe('VerificationFailed', () => {
  it('shows the message text', () => {
    const { container } = render(<VerificationFailed />)
    expect(container.textContent).toBe(
      "I'm sorry, we could not verify your login credentials to perform this request. If you feel you have reached this message in error, please submit a Help Desk ticket or email support@izgateway.org."
    )
  })

  it('links "Help Desk ticket" to the shared help desk URL', () => {
    render(<VerificationFailed />)
    const link = screen.getByRole('link', { name: 'Help Desk ticket' })
    expect(link).toHaveAttribute('href', HELP_DESK_URL)
    expect(link).toHaveAttribute('target', '_blank')
  })
})
