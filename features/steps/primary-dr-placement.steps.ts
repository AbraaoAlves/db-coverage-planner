import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { test } from './market-reach.steps'

const { Then } = createBdd(test)

Then('{int} offices are listed', async ({ page }, count: number) => {
  const offices = page.getByTestId('offices')
  await expect(offices).toHaveAttribute('data-office-count', String(count))
  await expect(offices.getByRole('row').filter({ has: page.getByRole('cell') })).toHaveCount(count)
})

Then('a primary and a different DR site are recommended', async ({ page }) => {
  const placement = page.getByTestId('placement')
  await expect(placement).toHaveAttribute('data-primary', /\S/)
  await expect(placement).toHaveAttribute('data-dr', /\S/)
  const primary = await placement.getAttribute('data-primary')
  const dr = await placement.getAttribute('data-dr')
  expect(dr).not.toBe(primary)
})

Then(
  'the primary is {string} and the DR site {string}, {int} miles apart',
  async ({ page }, primary: string, dr: string, miles: number) => {
    const placement = page.getByTestId('placement')
    await expect(placement).toHaveAttribute('data-primary', primary)
    await expect(placement).toHaveAttribute('data-dr', dr)
    await expect(placement).toHaveAttribute('data-dr-miles', String(miles))
  },
)
