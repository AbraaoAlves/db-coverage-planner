import AxeBuilder from '@axe-core/playwright'
import { expect } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { test } from './market-reach.steps'

const { Then } = createBdd(test)

/** Only the app's own panel: the map's controls belong to MapLibre. */
Then('the control panel has no accessibility violations', async ({ page }) => {
  // axe cannot judge the contrast of content scrolled out of view, and skips it without failing
  await page.setViewportSize({ width: 1280, height: 1800 })
  const { violations } = await new AxeBuilder({ page }).include('.panel').analyze()
  const found = violations.map(({ id, help, nodes }) => ({ id, help, elements: nodes.map((node) => node.html) }))
  expect(found).toEqual([])
})
