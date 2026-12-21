import { expect, type Page } from '@playwright/test'
import { createBdd, test as base } from 'playwright-bdd'

type Reach = { populationBefore: number }

/** A blank basemap, so scenarios do not depend on the public tile host. */
const BLANK_MAP_STYLE = {
  version: 8,
  sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#f2f3f0' } }],
}

/**
 * Skips the two layers of 84,414 tract dots. Software WebGL takes over a second
 * to draw each, and their queued frames hold up the next scenario in the same
 * browser, even after the page closes. No scenario reads pixels; the smoke run draws everything.
 */
function skipTractDots() {
  const MOST_MARKERS = 1000
  const gl = WebGL2RenderingContext.prototype
  const { drawArraysInstanced, drawElementsInstanced } = gl
  gl.drawArraysInstanced = function (...args) {
    if (args[3] <= MOST_MARKERS) drawArraysInstanced.apply(this, args)
  }
  gl.drawElementsInstanced = function (...args) {
    if (args[4] <= MOST_MARKERS) drawElementsInstanced.apply(this, args)
  }
}

export const test = base.extend<{ reach: Reach }>({
  // against a deployed site (BASE_URL) the real tiles and dots are part of what is tested
  context: async ({ context }, use) => {
    if (!process.env.BASE_URL) {
      await context.route('https://tiles.openfreemap.org/**', (route) => route.fulfill({ json: BLANK_MAP_STYLE }))
      await context.addInitScript(skipTractDots)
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

Given('the population data is missing', async ({ context }) => {
  await context.route('**/data/tracts.bin', (route) => route.fulfill({ status: 404 }))
})

When('I open the planner without its data', async ({ page }) => {
  await page.goto('./')
})

Then('an alert reads {string}', async ({ page }, text: string) => {
  await expect(page.getByRole('alert')).toContainText(text)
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
