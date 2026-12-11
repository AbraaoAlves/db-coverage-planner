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

async function emptySpot(page: Page) {
  const map = page.locator('[data-map-ready="true"]')
  await expect(map).toBeAttached({ timeout: 15_000 })
  const box = await map.boundingBox()
  if (!box) throw new Error('The map has no bounding box')
  return {
    x: box.x + box.width / 2 + EMPTY_SPOT_FROM_CENTRE.x,
    y: box.y + box.height / 2 + EMPTY_SPOT_FROM_CENTRE.y,
  }
}

async function clickEmptySpot(page: Page) {
  const { x, y } = await emptySpot(page)
  await page.mouse.click(x, y)
}

When('I click an empty spot on the map', async ({ page }) => {
  await clickEmptySpot(page)
})

When('I click that spot again', async ({ page }) => {
  await clickEmptySpot(page)
})

When('I hover that spot', async ({ page }) => {
  const { x, y } = await emptySpot(page)
  await page.mouse.move(x, y)
})

Then('a tooltip names {string} and shows its latency in ms', async ({ page }, name: string) => {
  const tooltip = page.getByRole('tooltip')
  await expect(tooltip).toContainText(name)
  await expect(tooltip).toContainText('ms')
})

Then('no placement is recommended', async ({ page }) => {
  await expect(page.getByTestId('placement')).toHaveCount(0)
})
