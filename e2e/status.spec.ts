import { expect, test } from '@playwright/test'
import { E2E_TOKEN } from '../playwright.config.ts'
import { startTarget } from '../tests/target.ts'

test('add a service, watch it fail, see the incident and the recovery', async ({ page }, info) => {
  const target = await startTarget()
  const name = `Demo ${info.project.name} ${Date.now()}`

  await page.goto('/')
  await page.getByText('Manage services').click()
  await page.getByLabel('Admin token').fill(E2E_TOKEN)
  await page.getByLabel('Name').fill(name)
  await page.getByLabel('URL').fill(target.url)
  await page.getByRole('button', { name: 'Add service' }).click()

  const service = page.getByRole('region', { name: 'Services' }).getByRole('listitem').filter({ hasText: name })
  const incident = page.getByRole('region', { name: 'Incidents' }).getByRole('listitem').filter({ hasText: name })
  const history = service.getByRole('img')
  const check = page.getByRole('button', { name: `Check ${name} now` })
  await expect(service).toContainText('Pending')

  await check.click()
  await expect(history).toHaveAccessibleName('Last 1 checks, 0 failed')

  target.status = 500
  for (let failed = 1; failed <= 3; failed++) {
    await check.click()
    await expect(history).toHaveAccessibleName(`Last ${failed + 1} checks, ${failed} failed`)
  }
  await expect(service).toContainText('Down')
  await expect(incident).toContainText('HTTP 500')
  await expect(incident).toContainText('Open')

  target.status = 200
  await check.click()
  await expect(incident).toContainText('Resolved')

  page.on('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: `Remove ${name}` }).click()
  await expect(service).toHaveCount(0)
  target.close()
})

test('a wrong token is refused with a clear message', async ({ page }) => {
  await page.goto('/')
  await page.getByText('Manage services').click()
  await page.getByLabel('Admin token').fill('wrong')
  await page.getByLabel('Name').fill('Nope')
  await page.getByLabel('URL').fill('https://example.com')
  await page.getByRole('button', { name: 'Add service' }).click()
  await expect(page.getByText('A valid admin token is required')).toBeVisible()
})

test('says so when the server cannot be reached', async ({ page }) => {
  await page.route('**/api/status', (route) => route.abort())
  await page.goto('/')
  await expect(page.getByRole('alert')).toContainText('Can’t reach the server')
})
