import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { test } from './market-reach.steps'

const { When, Then } = createBdd(test)

When('I click {string}', async ({ page }, name: string) => {
  await page.getByRole('button', { name, exact: true }).click()
})

When('I tick the site {string}', async ({ page }, name: string) => {
  await page.getByRole('checkbox', { name, exact: true }).check()
})

Then('{int} sites are selected', async ({ page }, count: number) => {
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(count)
})

Then('the reach summary starts with {string}', async ({ page }, text: string) => {
  await expect(page.getByTestId('reach-summary')).toHaveText(new RegExp(`^${text.replace(/[()]/g, '\\$&')}`))
})
