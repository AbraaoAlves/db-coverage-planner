import { expect, type Page } from '@playwright/test'
import { createBdd, test as base } from 'playwright-bdd'

type Reach = { populationBefore: number }

/** A blank basemap, so scenarios do not depend on the public tile host. */
const BLANK_MAP_STYLE = {
  version: 8,
  sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#f2f3f0' } }],
}

export const test = base.extend<{ reach: Reach }>({
  // against a deployed site (BASE_URL) the real tiles are part of what is tested
  context: async ({ context }, use) => {
    if (!process.env.BASE_URL) {
      await context.route('https://tiles.openfreemap.org/**', (route) => route.fulfill({ json: BLANK_MAP_STYLE }))
    }
    await use(context)
  },
  reach: async ({}, use) => {
    await use({ populationBefore: 0 })
  },
})

const { Given, When, Then } = createBdd(test)

async function coveredPopulation(page: Page): Promise<number> {
  const value = await page.getByTestId('reach-summary').getAttribute('data-population')
  return Number(value)
}

Given('I open the planner', async ({ page }) => {
  await page.goto('./')
  await expect(page.locator('[data-ready="true"]')).toBeAttached({ timeout: 15_000 })
})

Then('the only selected site is {string}', async ({ page }, name: string) => {
  const checked = page.getByRole('checkbox', { checked: true })
  await expect(checked).toHaveCount(1)
  await expect(checked).toHaveAccessibleName(name)
})

Then('the reach summary reads {string}', async ({ page }, text: string) => {
  await expect(page.getByTestId('reach-summary')).toHaveText(text)
})

Then('the reach is caveated with {string}', async ({ page }, text: string) => {
  await expect(page.getByText(text, { exact: true })).toBeVisible()
})

Given('I note the covered population', async ({ page, reach }) => {
  reach.populationBefore = await coveredPopulation(page)
  expect(reach.populationBefore).toBeGreaterThan(0)
})

When('I widen the radius by one step', async ({ page }) => {
  const slider = page.getByRole('slider', { name: 'Radius (miles)' })
  await slider.focus()
  await slider.press('ArrowRight')
})

Then('the covered population is greater than before', async ({ page, reach }) => {
  await expect.poll(() => coveredPopulation(page)).toBeGreaterThan(reach.populationBefore)
})
