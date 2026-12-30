import { expect, type Page } from '@playwright/test'
import { Materiaali } from './Materiaali'

export const HakuTulokset = (page: Page) => {
  const filter = (name: string) => {
    const section = page.locator('.filter').filter({
      has: page.getByRole('heading', { name, exact: true })
    })

    const toggle = section.getByRole('button', { name, exact: true })
    const values = section.locator('.form-check-label')
    const naytaKaikki = section.getByRole('button', { name: 'Näytä kaikki' })

    return {
      header: section.getByRole('heading', { name, exact: true }),
      toggle,
      open: async () => {
        await toggle.click()
        await expect(values.first()).toBeVisible()
        if (await naytaKaikki.isVisible()) {
          await naytaKaikki.click()
        }
      },
      values
    }
  }

  const expectToFindMateriaali = async (materiaaliNimi: string, timeout = 30000) => {
    await expect(
      page.locator('article.search-result h2 a', { hasText: materiaaliNimi })
    ).toBeVisible({ timeout })
  }

  const clickMateriaali = async (materiaaliNimi: string) => {
    await page.locator('article.search-result h2 a', { hasText: materiaaliNimi }).click()
    return Materiaali(page)
  }

  const expectNoResults = async () => {
    await expect(page.getByText('Hakusi ei tällä kertaa tuottanut tulosta')).toBeVisible()
  }

  return {
    filter,
    expectToFindMateriaali,
    expectNoResults,
    clickMateriaali
  }
}
