import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it } from 'vitest'
import { App } from './App'

afterEach(cleanup)

const LOADED = { timeout: 10_000 }

function reachSummary() {
  return screen.findByTestId('reach-summary', undefined, LOADED)
}

it('works without WebGL: reach, sample customer and site selection', async () => {
  const user = userEvent.setup()
  render(<App />)

  expect(screen.getByRole('status').textContent).toContain('needs WebGL2')
  expect((await reachSummary()).textContent).toContain('9,086,915 people')

  await user.click(screen.getByRole('button', { name: 'Load sample customer' }))
  const placement = within(screen.getByTestId('placement'))
  expect(placement.getByText('Memphis')).toBeTruthy()
  expect(placement.getByText('Indianapolis')).toBeTruthy()

  // two selections in a row settle on the last one
  await user.click(screen.getByRole('button', { name: 'All US' }))
  await user.click(screen.getByRole('button', { name: 'Clear' }))
  await waitFor(() => expect(screen.getByTestId('reach-summary').textContent).toMatch(/^0 people/), LOADED)
})
