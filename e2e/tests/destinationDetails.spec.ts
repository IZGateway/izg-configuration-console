/**
 * Destination Details page (IGDD-4136).
 *
 * A PM picks an IIS destination and sees its technical values: Destination ID,
 * SOAP Facility ID, MSH-5, MSH-6 and MSH-11. Which roles may open the page is
 * covered per role by the RBAC matrix (e2e/rbac, row destinationdetails.view);
 * this spec checks the page itself, plus that a denied role is turned away.
 *
 * Accounts (.env.test). A test skips with a reason if its account is unset:
 *   OKTA_USERNAME / OKTA_PASSWORD
 *     IZG Operations. Holds `canViewDestinationDetails`.
 *   OKTA_NONADMIN_USERNAME / OKTA_NONADMIN_PASSWORD
 *     Jurisdiction Operations. Does not hold it.
 */
import { expect, test } from '@playwright/test'
import { loginToOkta } from '../helpers/oktaLogin'

const DENIAL_TEXT = 'You do not have access to this page.'

test('Selecting a destination shows its technical values', async ({ page }) => {
  test.skip(
    !process.env.OKTA_USERNAME || !process.env.OKTA_PASSWORD,
    'OKTA_USERNAME / OKTA_PASSWORD are not set'
  )

  await loginToOkta(page, process.env.OKTA_USERNAME, process.env.OKTA_PASSWORD)
  await page.waitForLoadState('networkidle')

  await expect(
    page.locator('#navigation a[href="/destinationdetails"]')
  ).toBeVisible()
  await page.goto('/destinationdetails', { waitUntil: 'networkidle' })
  await expect(page.getByText(DENIAL_TEXT)).toHaveCount(0)

  // The Search tab shows nothing until a destination is chosen.
  await page.getByTestId('tab-search').click()
  await expect(page.getByTestId('destination-values')).toHaveCount(0)

  const select = page.locator('#destination-select')
  await select.click()
  const options = page.getByRole('option')
  await expect(options.first()).toBeVisible()
  expect(await options.count()).toBeGreaterThan(1)

  // The option label is "<destId> (<TYPE>)".
  const label = (await options.first().innerText()).trim()
  const destId = label.replace(/\s*\(.*\)$/, '')
  await options.first().click()

  await expect(page.getByTestId('destination-values')).toBeVisible()
  await expect(page.getByTestId('dest-id')).toHaveText(destId)
  for (const id of ['soap-facility-id', 'msh-5', 'msh-6', 'msh-11']) {
    await expect(page.getByTestId(id)).toBeVisible()
  }

  // Closing the details clears the selection.
  await page.getByTestId('close-details').click()
  await expect(page.getByTestId('destination-values')).toHaveCount(0)
})

test('The All destinations tab shows every value with no clicks and filters', async ({
  page,
}) => {
  test.skip(
    !process.env.OKTA_USERNAME || !process.env.OKTA_PASSWORD,
    'OKTA_USERNAME / OKTA_PASSWORD are not set'
  )

  await loginToOkta(page, process.env.OKTA_USERNAME, process.env.OKTA_PASSWORD)
  await page.goto('/destinationdetails', { waitUntil: 'networkidle' })

  // Opens on the cards: every destination's values are visible already.
  const cards = page.locator('[data-testid^="card-"]')
  await expect(cards.first()).toBeVisible()
  const total = await cards.count()
  expect(total).toBeGreaterThan(1)
  for (const label of ['SOAP Facility ID', 'MSH-5', 'MSH-6', 'MSH-11']) {
    await expect(cards.first()).toContainText(label)
  }

  // Typing filters the cards.
  const destId = (
    await cards.first().locator('[data-testid^="c-dest-id-"]').innerText()
  ).trim()
  const filter = page.getByTestId('destination-filter').locator('input')
  await filter.fill(destId)
  await expect(cards.first()).toContainText(destId)
  expect(await cards.count()).toBeLessThanOrEqual(total)

  await filter.fill('zzz-no-match')
  await expect(page.getByText('No matching destinations')).toBeVisible()
})

test('A favorited destination shows as a shortcut that survives a reload', async ({
  page,
}) => {
  test.skip(
    !process.env.OKTA_USERNAME || !process.env.OKTA_PASSWORD,
    'OKTA_USERNAME / OKTA_PASSWORD are not set'
  )

  await loginToOkta(page, process.env.OKTA_USERNAME, process.env.OKTA_PASSWORD)
  await page.goto('/destinationdetails', { waitUntil: 'networkidle' })
  // Favorites are a cookie per user, destinationDetails.favorites.<userId>.
  const context = page.context()
  await context.clearCookies({ name: /^destinationDetails\.favorites\./ })
  expect(
    (await context.cookies()).filter((c) =>
      c.name.startsWith('destinationDetails.favorites.')
    )
  ).toHaveLength(0)
  await page.reload({ waitUntil: 'networkidle' })

  await page.getByTestId('tab-search').click()
  await expect(page.getByTestId('favorites')).toHaveCount(0)

  await page.locator('#destination-select').click()
  await page.getByRole('option').first().click()
  const destId = await page.getByTestId('dest-id').innerText()

  await page.getByTestId('favorite-toggle').click()
  await expect(page.getByTestId('favorites')).toContainText(destId)

  await page.reload({ waitUntil: 'networkidle' })
  await page.getByTestId('tab-search').click()
  const shortcut = page.getByTestId('favorites').getByRole('button')
  await expect(shortcut).toHaveCount(1)
  await shortcut.click()
  await expect(page.getByTestId('dest-id')).toHaveText(destId)

  // Unfavoriting removes the shortcut.
  await page.getByTestId('favorite-toggle').click()
  await expect(page.getByTestId('favorites')).toHaveCount(0)
})

test('A role without access sees no link and the denial screen', async ({
  page,
}) => {
  test.skip(
    !process.env.OKTA_NONADMIN_USERNAME || !process.env.OKTA_NONADMIN_PASSWORD,
    'OKTA_NONADMIN_USERNAME / OKTA_NONADMIN_PASSWORD are not set'
  )

  await loginToOkta(
    page,
    process.env.OKTA_NONADMIN_USERNAME,
    process.env.OKTA_NONADMIN_PASSWORD,
    null
  )
  await page.waitForLoadState('networkidle')

  await expect(
    page.locator('#navigation a[href="/destinationdetails"]')
  ).toHaveCount(0)

  await page.goto('/destinationdetails')
  await expect(page.getByText(DENIAL_TEXT)).toBeVisible()
  await expect(page.getByTestId('destination-values')).toHaveCount(0)
})
