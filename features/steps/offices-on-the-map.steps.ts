import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'
import { test } from './market-reach.steps'

const { When, Then } = createBdd(test)

/**
 * Pixels from the map's centre to central Nebraska at the opening view, more
 * than 70 px from every data center metro marker. The opening view is centred
 * at a fixed zoom, so the offset lands on the same place at any map size.
 */
const EMPTY_SPOT_FROM_CENTRE = { x: -75, y: -75 }

async function clickEmptySpot(page: Page) {
  const map = page.locator('[data-map-ready="true"]')
  await expect(map).toBeAttached({ timeout: 15_000 })
  const box = await map.boundingBox()
  if (!box) throw new Error('The map has no bounding box')
  await page.mouse.click(
    box.x + box.width / 2 + EMPTY_SPOT_FROM_CENTRE.x,
    box.y + box.height / 2 + EMPTY_SPOT_FROM_CENTRE.y,
  )
}

When('I click an empty spot on the map', async ({ page }) => {
  await clickEmptySpot(page)
})

When('I click that spot again', async ({ page }) => {
  await clickEmptySpot(page)
})

Then('no placement is recommended', async ({ page }) => {
  await expect(page.getByTestId('placement')).toHaveCount(0)
})
