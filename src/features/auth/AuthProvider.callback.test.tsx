import { cleanup, render, screen } from '@testing-library/react'
import { HashRouter, Route, Routes } from 'react-router'
import { afterEach, expect, test, vi } from 'vitest'
import { AuthProvider } from './AuthProvider'
import { browserAuth } from './browserAuth'
import { HomePage } from './HomePage'

vi.mock('./browserAuth', () => ({
  browserAuth: {
    restoreSession: vi.fn(),
    getFetchHandler: () => null,
    onSessionEnded: () => () => {},
  },
}))

function open(fragment: string) {
  window.history.replaceState(null, '', '/PaperTrail/' + fragment)
  render(<AuthProvider><HashRouter><Routes>
    <Route index element={<HomePage />} />
    <Route path="publications" element={<h1>My publications</h1>} />
    <Route path="*" element={<h1>Page not found</h1>} />
  </Routes></HashRouter></AuthProvider>)
}

afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/')
})

test('lands on the signed-in home page after the SDK consumes the fragment', async () => {
  vi.mocked(browserAuth.restoreSession).mockImplementationOnce(async () => {
    await Promise.resolve()
    expect(window.location.hash).toBe('#state=test&code=test')
    window.history.replaceState(null, '', window.location.pathname)
    return { did: 'did:example:reader', handle: 'reader.test' }
  })
  open('#state=test&code=test')
  expect(screen.getByRole('status').textContent).toBe('Completing sign-in…')
  expect(await screen.findByText('reader.test')).toBeTruthy()
  expect(screen.queryByText('Page not found')).toBeNull()
})

test('a callback error before SDK cleanup shows the sign-in form on Home', async () => {
  vi.mocked(browserAuth.restoreSession).mockRejectedValueOnce(new Error('Client unavailable'))
  open('#error=access_denied&state=test')
  expect(await screen.findByRole('alert')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy()
  expect(window.location.hash).toBe('')
})

test('a normal publication route renders while the session restores', () => {
  vi.mocked(browserAuth.restoreSession).mockImplementationOnce(() => new Promise(() => {}))
  open('#/publications?code=test&state=test')
  expect(screen.getByRole('heading', { name: 'My publications' })).toBeTruthy()
})
