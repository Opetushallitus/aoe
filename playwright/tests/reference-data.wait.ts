import { type APIRequestContext, expect, test } from '@playwright/test'
import { firstKeys, hasReferenceData } from './helpers/referenceData'

const REFERENCE_DATA_TIMEOUT_MS = 8 * 60_000
const REFERENCE_DATA_POLL_MS = 5_000
const REFERENCE_DATA_REQUEST_TIMEOUT_MS = 30_000

const fetchFinnish = async (request: APIRequestContext, path: string): Promise<unknown> => {
  try {
    const response = await request.get(`/ref/api/v1/${path}/fi`, {
      timeout: REFERENCE_DATA_REQUEST_TIMEOUT_MS
    })

    if (!response.ok()) {
      return []
    }

    return await response.json()
  } catch {
    return []
  }
}

const hasFinnishFintoKeywords = async (request: APIRequestContext): Promise<boolean> => {
  const keywords = await fetchFinnish(request, 'asiasanat')
  return hasReferenceData(keywords)
}

const getSettersWithMissingData = async (request: APIRequestContext): Promise<string[]> => {
  const upperSecondarySubjects = await fetchFinnish(request, 'lukio-oppiaineet')
  const upperSecondaryModules = await fetchFinnish(
    request,
    `lukio-moduulit/${firstKeys(upperSecondarySubjects)}`
  )
  const upperSecondaryObjectives = await fetchFinnish(
    request,
    `lukio-tavoitteet/${firstKeys(upperSecondaryModules)}`
  )
  const vocationalCommonUnits = await fetchFinnish(request, 'ammattikoulu-yto-aineet')
  const basicEducationSubjects = await fetchFinnish(request, 'oppiaineet')
  const preparatoryEducationSubjects = await fetchFinnish(request, 'tuva-oppiaineet')

  const missing = Object.entries({
    setLukionTavoitteetSisallot: upperSecondaryObjectives,
    setAmmattikoulunYTOaineet: vocationalCommonUnits,
    setPerusopetuksenOppiaineet: basicEducationSubjects,
    setTuvaOppiaineetTavoitteet: preparatoryEducationSubjects
  })
    .filter(([, stored]) => !hasReferenceData(stored))
    .map(([setter]) => setter)

  if (missing.length > 0) {
    return missing
  }

  // Later imports can succeed even if Finto fails. Check the large vocabulary last.
  if (await hasFinnishFintoKeywords(request)) {
    return []
  }

  return ['setAsiasanat']
}

test('backend has finished the reference data update', async ({ request }) => {
  test.setTimeout(REFERENCE_DATA_TIMEOUT_MS + 60_000)

  await expect
    .poll(() => getSettersWithMissingData(request), {
      message: 'These reference data setters have not stored any Finnish data yet',
      intervals: [REFERENCE_DATA_POLL_MS],
      timeout: REFERENCE_DATA_TIMEOUT_MS
    })
    .toEqual([])
})
