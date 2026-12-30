import { expect, test, type Page } from '@playwright/test'
import * as os from 'node:os'
import * as path from 'node:path'
import * as fs from 'node:fs'
import { Etusivu } from './pages/Etusivu'
import { MuokkaaMateriaalia } from './pages/MuokkaaMateriaalia'
import type { TaytaOpts } from './pages/UusiOppimateriaali'
import { OVER_LIMIT_BYTES, createSparsePdf, expectFileTooLargeError } from './helpers/bigFile'

// Precondition: goto has run so the nav link is reachable.
const luoMateriaali = async (page: Page, prefix?: string, opts: TaytaOpts = {}) => {
  const omatMateriaalit = await Etusivu(page).header.clickOmatMateriaalit()
  const uusiMateriaali = await omatMateriaalit.luoUusiMateriaali()
  const nimi = uusiMateriaali.randomMateriaaliNimi(prefix)
  const materiaali = await uusiMateriaali.taytaJaTallennaUusiMateriaali(nimi, opts)
  return { nimi, materiaali }
}

// Returns the listing page object so the caller can chain into edit, etc.
const tarkastaMateriaalitLoytyy = async (page: Page, ...nimet: string[]) => {
  const omatMateriaalit = await Etusivu(page).header.clickOmatMateriaalit()
  await expect(omatMateriaalit.locators.julkaistutMateriaalitHeading).toBeVisible()
  for (const nimi of nimet) {
    await omatMateriaalit.expectToFindMateriaali(nimi)
  }
  return omatMateriaalit
}

type Lomake = {
  nimi: string
  kuvaus: string
  asiasana: string
  kohderyhma: string
  kayttotarkoitus: string
  koulutusaste: string
  ominaisuus: string
  opiskeluaika: string
  julkaisija: string
  esitietovaatimus: string
  ikaMin: string
  ikaMax: string
  lisenssi: string
  hyodynnetty: { author: string; url: string; name: string }
}

const ngSelect = (page: Page, id: string) =>
  page.locator(`ng-select#${id}, ng-select:has(input#${id})`).first()

const kaikkiKentat = (): { lomake: Omit<Lomake, 'nimi'>; opts: TaytaOpts } => {
  const lomake = {
    kuvaus: 'Kuvaus joka säilyy',
    asiasana: 'PDF',
    kohderyhma: 'Huoltaja',
    kayttotarkoitus: 'Interaktiivinen materiaali',
    koulutusaste: 'korkeakoulutus',
    ominaisuus: 'tekstitys',
    opiskeluaika: '1h 30 min',
    julkaisija: 'otava',
    esitietovaatimus: 'matikka',
    ikaMin: '18',
    ikaMax: '20',
    lisenssi: 'CC BY 4.0',
    hyodynnetty: { author: 'Hyödyntäjä, Hanna', url: 'https://www.example.com/', name: 'esimerkki' }
  }
  const opts: TaytaOpts = {
    perustiedot: {
      kohderyhma: lomake.kohderyhma,
      kayttotarkoitus: lomake.kayttotarkoitus,
      kuvaus: lomake.kuvaus
    },
    koulutustiedot: { koulutusasteet: [lomake.koulutusaste] },
    tarkemmatTiedot: {
      ominaisuudet: [lomake.ominaisuus],
      opiskeluaika: lomake.opiskeluaika,
      julkaisija: lomake.julkaisija,
      esitietovaatimus: lomake.esitietovaatimus,
      ikaMin: lomake.ikaMin,
      ikaMax: lomake.ikaMax
    },
    hyodynnetytMateriaalit: lomake.hyodynnetty
  }
  return { lomake, opts }
}

const avaaMuokkaus = async (page: Page, id: number) => {
  const omat = await Etusivu(page).header.clickOmatMateriaalit()
  return (await omat.startToEditMateriaaliNumero(id)).form
}

// From the material page, which the save lands on.
const muokkaaMateriaalisivulta = async (page: Page) => {
  await page.getByRole('link', { name: 'Muokkaa' }).click()
  await expect(page.getByRole('heading', { name: 'Oppimateriaalin muokkaus' })).toBeVisible()
  return MuokkaaMateriaalia(page).form
}

const klikkaaSeuraava = (page: Page) => page.getByRole('button', { name: 'Seuraava' }).click()

// Walks the wizard with Next and checks every tab shows the given values, ending on preview.
const tarkastaValilehdet = async (page: Page, odotettu: Lomake) => {
  await expect(page.getByRole('textbox', { name: 'Oppimateriaalin nimi*' })).toHaveValue(
    odotettu.nimi
  )
  await klikkaaSeuraava(page)
  await page.waitForURL(/\/2$/)
  await expect(page.getByRole('textbox', { name: 'Kuvaus' })).toHaveValue(odotettu.kuvaus)
  await expect(ngSelect(page, 'keywords')).toContainText(odotettu.asiasana)
  await expect(ngSelect(page, 'educationalRoles')).toContainText(odotettu.kohderyhma)
  await expect(ngSelect(page, 'educationalUses')).toContainText(odotettu.kayttotarkoitus)
  await klikkaaSeuraava(page)
  await expect(ngSelect(page, 'educationalLevels')).toContainText(odotettu.koulutusaste)
  await klikkaaSeuraava(page)
  await expect(ngSelect(page, 'accessibilityFeatures')).toContainText(odotettu.ominaisuus)
  await expect(page.getByRole('textbox', { name: 'Opiskeluaika' })).toHaveValue(
    odotettu.opiskeluaika
  )
  await expect(ngSelect(page, 'publisher')).toContainText(odotettu.julkaisija)
  await expect(ngSelect(page, 'prerequisites')).toContainText(odotettu.esitietovaatimus)
  await expect(page.getByRole('textbox', { name: 'Kohderyhmän ikä (min)' })).toHaveValue(
    odotettu.ikaMin
  )
  await expect(page.getByRole('textbox', { name: 'Kohderyhmän ikä (max)' })).toHaveValue(
    odotettu.ikaMax
  )
  await klikkaaSeuraava(page)
  await expect(page.getByRole('radio', { name: odotettu.lisenssi, exact: true })).toBeChecked()
  await klikkaaSeuraava(page)
  await expect(page.locator('ng-select#authorExt-0')).toContainText(odotettu.hyodynnetty.author)
  await expect(page.locator('#url-0')).toHaveValue(odotettu.hyodynnetty.url)
  await expect(page.locator('#name-0')).toHaveValue(odotettu.hyodynnetty.name)
  await klikkaaSeuraava(page)
  await page.waitForURL(/\/7$/)
}

const tallenna = async (page: Page, nimi: string) => {
  await page.getByText('Vakuutan että').click()
  await page.getByRole('button', { name: 'Tallenna' }).click()
  await expect(page.getByRole('heading', { name: nimi })).toBeVisible()
}

test('käyttäjä voi lisätä ja muokata oppimateriaalia', async ({ page }) => {
  const bigPdf = path.join(os.tmpdir(), `aoe-big-edit-${process.pid}.pdf`)
  createSparsePdf(bigPdf, OVER_LIMIT_BYTES)
  try {
    const { lomake, opts } = kaikkiKentat()
    await Etusivu(page).goto()
    const { nimi: materiaaliNimi, materiaali } = await luoMateriaali(page, undefined, opts)
    const materiaaliNumero = await materiaali.getMateriaaliNumero()
    const omatMateriaalit = await tarkastaMateriaalitLoytyy(page, materiaaliNimi)

    const muutettu: Lomake = {
      ...lomake,
      nimi: `${materiaaliNimi}_muutettu`,
      kuvaus: 'Muutettu kuvaus',
      opiskeluaika: '2h',
      lisenssi: 'CC BY-SA 4.0',
      hyodynnetty: { ...lomake.hyodynnetty, name: 'muutettu lähde' }
    }
    const muokkaaMateriaalia = await omatMateriaalit.startToEditMateriaaliNumero(materiaaliNumero)

    // Editing opens on the files step: a brand-new file slot must reject an over-5GB file.
    await page.getByRole('button', { name: 'Lisää tiedosto' }).click()
    const uusiTiedosto = page.locator('input[type="file"]').last()
    await uusiTiedosto.setInputFiles(bigPdf)
    await expectFileTooLargeError(page)
    await expect(uusiTiedosto).toHaveValue('')
    // Drop the now-empty slot so it can't block navigation to save.
    await page.getByRole('button', { name: 'Poista' }).last().click()

    // One change on every tab.
    const muokkausForm = muokkaaMateriaalia.form
    await muokkausForm.oppimateriaalinNimi(muutettu.nimi)
    const perustiedot = await muokkausForm.seuraava()
    await perustiedot.taytaKuvaus(muutettu.kuvaus)
    const koulutustiedot = await perustiedot.seuraava()
    await koulutustiedot.valitseKoulutusasteet('varhaiskasvatus')
    const tarkemmatTiedot = await koulutustiedot.seuraava()
    await tarkemmatTiedot.asetaOpiskeluaika(muutettu.opiskeluaika)
    const lisenssitiedot = await tarkemmatTiedot.seuraava()
    await lisenssitiedot.valitseLisenssi(muutettu.lisenssi)
    const hyodynnetyt = await lisenssitiedot.seuraava()
    await page.locator('#name-0').fill(muutettu.hyodynnetty.name)
    const muokattu = await (await hyodynnetyt.seuraava()).tallenna(muutettu.nimi)

    await Etusivu(page).header.sv.click()
    await muokattu.expectHeading(muutettu.nimi)
    await Etusivu(page).header.fi.click()

    await avaaMuokkaus(page, materiaaliNumero)
    await tarkastaValilehdet(page, muutettu)
    await page.getByRole('link', { name: 'Koulutustiedot' }).click()
    await expect(ngSelect(page, 'educationalLevels')).toContainText('varhaiskasvatus')
  } finally {
    fs.rmSync(bigPdf, { force: true })
  }
})

test('epäonnistunut tallennus näyttää virheen eikä tyhjennä esikatselua', async ({ page }) => {
  await Etusivu(page).goto()
  const { nimi: materialName, materiaali } = await luoMateriaali(page, 'Tallennusvirhe')
  const materialId = await materiaali.getMateriaaliNumero()

  const listing = await tarkastaMateriaalitLoytyy(page, materialName)
  const editForm = (await listing.startToEditMateriaaliNumero(materialId)).form
  const perustiedot = await editForm.seuraava()
  const koulutustiedot = await perustiedot.seuraava()
  const tarkemmatTiedot = await koulutustiedot.seuraava()
  const lisenssitiedot = await tarkemmatTiedot.seuraava()
  const hyodynnetytMateriaalit = await lisenssitiedot.seuraava()
  const preview = await hyodynnetytMateriaalit.seuraava()

  // Force the metadata save to fail, so the failure path is exercised without depending on
  // whichever backend error happens to be reachable.
  await page.route(`**/api/v1/material/${materialId}`, async (route) => {
    if (route.request().method() !== 'PUT') {
      return route.fallback()
    }
    await route.fulfill({
      status: 400,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'forced failure' })
    })
  })

  await preview.submitExpectingFailure()
  await preview.expectSaveError()

  // Building the request body used to delete fields straight off the shared wizard state. The
  // preview only reads that state in ngOnInit, so the damage shows on re-entry — which is what
  // the user hits when they step back to fix something and retry.
  const previewAgain = await (await preview.edellinen()).seuraava()
  await previewAgain.expectFilesStillListed()

  await page.unroute(`**/api/v1/material/${materialId}`)
  const { materiaali: uusi } = await luoMateriaali(page, 'Tallennusvirheen jälkeen')
  expect(await uusi.getMateriaaliNumero()).not.toBe(materialId)
})

test('lataamaton tiedosto estää tallennuksen ja sen voi ladata tiedostovälilehdellä', async ({
  page
}) => {
  test.setTimeout(3 * 60 * 1000)
  await Etusivu(page).goto()
  const omatMateriaalit = await Etusivu(page).header.clickOmatMateriaalit()
  const uusiMateriaali = await omatMateriaalit.luoUusiMateriaali()
  const nimi = uusiMateriaali.randomMateriaaliNimi('Lataamaton')
  const esikatselu = await uusiMateriaali.taytaUusiMateriaali(nimi)

  const tiedostot = await esikatselu.siirryTiedostoValilehdelle()
  await tiedostot.lisaaUusiTiedostoRivi('test-image.png')
  const esikatseluIlmanLatausta = await tiedostot.siirryEsikatseluValilehdelle()

  const tiedostotTaas = await esikatseluIlmanLatausta.palaaLataamattomiinTiedostoihin()
  await tiedostotTaas.seuraava()
  const materiaali = await (await tiedostotTaas.siirryEsikatseluValilehdelle()).tallenna(nimi)
  await materiaali.expectTiedosto('test-image.png')
})

test('tiedostovaiheen toistuva lähetys ei jätä tiedostoa ilman id:tä', async ({ page }) => {
  test.setTimeout(3 * 60 * 1000)

  await Etusivu(page).goto()
  const { nimi: materialName, materiaali } = await luoMateriaali(page, 'Kaksoislähetys')
  const materialId = await materiaali.getMateriaaliNumero()

  const listing = await tarkastaMateriaalitLoytyy(page, materialName)
  const editForm = (await listing.startToEditMateriaaliNumero(materialId)).form

  // Hold every upload open so a second "Seuraava" lands while the first batch is still in
  // flight. That is the production incident (AOE-122 follow-up): each pending file was
  // uploaded twice, the completed-upload counter hit its target on the duplicates, and the
  // step advanced while two rows had never been given their material id.
  const uploads: string[] = []
  await page.route('**/material/file/*/upload', async (route) => {
    uploads.push(route.request().url())
    await new Promise((resolve) => setTimeout(resolve, 3000))
    await route.continue()
  })

  const savedBodies: { fileDetails?: { id: unknown }[]; materials?: { materialId: unknown }[] }[] =
    []
  page.on('request', (request) => {
    if (request.method() === 'PUT' && /\/material\/\d+$/.test(request.url())) {
      savedBodies.push(request.postDataJSON())
    }
  })

  await editForm.lisaaUusiTiedostoRivi('aoe_test_file.pdf')
  await editForm.lisaaUusiTiedostoRivi('test-image.png')

  const seuraava = page.getByRole('button', { name: 'Seuraava' })
  await seuraava.click()
  await seuraava.click()
  await page.waitForURL(/\/2$/, { timeout: 120_000 })

  // One upload per added file. Uploading a file twice creates a second orphaned material
  // row, and it is the racing responses that strand a row without an id.
  expect(uploads).toHaveLength(2)

  // tallenna() only resolves once the material page renders, so reaching it is the
  // assertion that the save went through.
  const preview = await editForm.siirryEsikatseluun()
  await preview.tallenna(materialName)

  // A row without an id reaches Postgres as the string "null" against a bigint column and
  // aborts the whole update, so the save can only ever fail. It must never be sent.
  expect(savedBodies).toHaveLength(1)
  const [savedBody] = savedBodies
  expect(savedBody.fileDetails?.map((file) => file.id)).not.toContain(null)
  expect(savedBody.materials?.map((material) => material.materialId)).not.toContain(null)
})

test('tiedostovaiheen osittain epäonnistuneen latauksen voi yrittää uudelleen', async ({
  page
}) => {
  test.setTimeout(3 * 60 * 1000)

  await Etusivu(page).goto()
  const { nimi: materialName, materiaali } = await luoMateriaali(page, 'Latauksen uudelleenyritys')
  const materialId = await materiaali.getMateriaaliNumero()

  const listing = await tarkastaMateriaalitLoytyy(page, materialName)
  const editForm = (await listing.startToEditMateriaaliNumero(materialId)).form

  let uploadAttempts = 0
  await page.route('**/material/file/*/upload', async (route) => {
    uploadAttempts += 1
    if (uploadAttempts === 2) {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'forced upload failure' })
      })
      return
    }
    await route.continue()
  })

  await editForm.lisaaUusiTiedostoRivi('aoe_test_file.pdf')
  await editForm.lisaaUusiTiedostoRivi('test-image.png')

  const seuraava = page.getByRole('button', { name: 'Seuraava' })
  await seuraava.click()
  await expect(page.getByText('Osa latauksista keskeytyi tai epäonnistui')).toBeVisible({
    timeout: 120_000
  })

  await seuraava.click()
  await page.waitForURL(/\/2$/, { timeout: 120_000 })
  expect(uploadAttempts).toBe(3)
})

test('käyttäjä voi lisätä oppimateriaaleja eri koulutusasteille', async ({ page }) => {
  const TwoMinutesInMs = 2 * 60 * 1000
  test.setTimeout(TwoMinutesInMs)

  await Etusivu(page).goto()
  const materiaalienNimet: string[] = []

  const lisaaMateriaali = async (nimiOsa: string, opts: TaytaOpts) => {
    const { nimi } = await luoMateriaali(page, `Materiaali ${nimiOsa}`, opts)
    materiaalienNimet.push(nimi)
  }

  await test.step(`lisää oppimateriaali koulutusasteelle perusopetus`, async () => {
    await lisaaMateriaali('perusopetus', {
      koulutustiedot: { koulutusasteet: ['perusopetuksen vuosiluokat 1-2'] }
    })
  })
  await test.step(`lisää oppimateriaali koulutusasteelle varhaiskasvatus ja esiopetus`, async () => {
    await lisaaMateriaali('varhaiskasvatus ja esiopetus', {
      koulutustiedot: { koulutusasteet: ['varhaiskasvatus', 'esiopetus'] }
    })
  })
  await test.step(`lisää oppimateriaali koulutusasteelle lukiokoulutus ja ammatillinen koulutus`, async () => {
    await lisaaMateriaali('lukiokoulutus ja ammatillinen koulutus', {
      koulutustiedot: {
        koulutusasteet: ['lukiokoulutus', 'ammatillinen koulutus'],
        ammatillinenTutkinnonOsa: 'Huippuosaajana toimiminen'
      }
    })
  })
  await test.step(`lisää oppimateriaali koulutusasteelle TUVA`, async () => {
    await lisaaMateriaali('TUVA', {
      koulutustiedot: {
        koulutusasteet: ['tutkintoon valmentava koulutus, TUVA'],
        tuvaOppiaine: 'Perustaitojen vahvistaminen'
      }
    })
  })
  await test.step(`lisää oppimateriaali koulutusasteelle korkeakoulutus`, async () => {
    // Fields not tied to a level (kohderyhmä, kuvaus, saavutettavuus, hyödynnetyt, …) are
    // exercised by the "kaikki kentät" test; here we keep only the korkeakoulutus-specific
    // bits: the separate organisaatio row and tieteenala.
    await lisaaMateriaali('korkeakoulutus', {
      perustiedot: { organisaatio: 'Opetushallitus' },
      koulutustiedot: { koulutusasteet: ['korkeakoulutus'], tieteenala: 'Metsätiede' }
    })
  })
  await test.step(`lisää oppimateriaali koulutusasteelle taiteen perusopetus`, async () => {
    await lisaaMateriaali('taiteen perusopetus', {
      koulutustiedot: { koulutusasteet: ['taiteen perusopetus'] }
    })
  })

  await test.step(`tarkasta materiaalien löytyminen`, async () => {
    await tarkastaMateriaalitLoytyy(page, ...materiaalienNimet)
  })
})

test('käyttäjä voi lisätä oppimateriaaleja eri kielillä', async ({ page }) => {
  const TwoMinutesInMs = 2 * 60 * 1000
  test.setTimeout(TwoMinutesInMs)

  await Etusivu(page).goto()
  const materiaalienNimet: string[] = []

  await test.step('lisää oppimateriaali kolmella kielellä ja tarkasta kielivalitsin', async () => {
    const { nimi } = await luoMateriaali(page, 'Kielivalitsin', {
      tiedostot: [{ kieli: 'suomi' }, { kieli: 'englanti' }, { kieli: 'ruotsi' }]
    })
    materiaalienNimet.push(nimi)

    await expect(page.getByRole('heading', { name: 'Valitse kieli:' })).toBeVisible()
    const kielivalitsin = page.getByRole('tablist', { name: 'Valitse kieli:' })
    for (const kieli of ['fi', 'en', 'sv']) {
      await expect(kielivalitsin.locator(`#langSelector-${kieli}`)).toBeVisible()
    }
  })

  // More than three languages switches the button group to a dropdown.
  await test.step('lisää oppimateriaali neljällä kielellä ja tarkasta kielivalikko', async () => {
    const { nimi } = await luoMateriaali(page, 'Kielivalikko', {
      tiedostot: [
        { kieli: 'inarinsaame' },
        { kieli: 'viro' },
        { kieli: 'ruotsi' },
        { kieli: 'suomi' }
      ]
    })
    materiaalienNimet.push(nimi)

    await page.locator('#selectLanguage').click()
    await expect(page.locator('.dropdown-menu [id^="langSelector-"]')).toHaveCount(4)
  })

  await test.step(`tarkasta materiaalien löytyminen`, async () => {
    await tarkastaMateriaalitLoytyy(page, ...materiaalienNimet)
  })
})

test('käyttäjä voi päivittää materiaalista kaikki linkit kerralla ja julkaista materiaalit', async ({
  page
}) => {
  await Etusivu(page).goto()
  const omatMateriaalit = await Etusivu(page).header.clickOmatMateriaalit()
  const uusiVerkkosivuMateriaali = await omatMateriaalit.luoUusiMateriaali()
  const materiaaliNimi = uusiVerkkosivuMateriaali.randomMateriaaliNimi()
  const materiaali = await uusiVerkkosivuMateriaali.taytaJaTallennaUusiVerkkosivuMateriaali(
    materiaaliNimi,
    'https://example.com'
  )

  const materiaaliNumero = await materiaali.getMateriaaliNumero()
  const listaus = await tarkastaMateriaalitLoytyy(page, materiaaliNimi)

  const muokkaaMateriaalia = await listaus.startToEditMateriaaliNumero(materiaaliNumero)
  const muokkausForm = muokkaaMateriaalia.form
  await muokkausForm.muokkaaVerkkoSivu('https://example.org')
  const esikatseluJaTallennut = await muokkausForm.siirryEsikatseluun()
  await esikatseluJaTallennut.tallenna(materiaaliNimi)
})

test('käyttäjä voi luoda materiaalin melkein kaikki kentät täytettynä ja koskematon muokkaus säilyttää ne', async ({
  page
}) => {
  test.setTimeout(2 * 60 * 1000)
  const { lomake, opts } = kaikkiKentat()
  await Etusivu(page).goto()
  const { nimi, materiaali } = await luoMateriaali(page, 'Kaikki kentät', {
    ...opts,
    tiedostot: [{ kieliversiot: { en: 'blank eng', sv: 'blank sv' } }],
    perustiedot: { ...opts.perustiedot, tekijanOrganisaatio: '3D Group Oy', kansikuva: true },
    tarkemmatTiedot: { ...opts.tarkemmatTiedot, esteet: ['välähtely'] }
  })

  // Verify the user-uploaded thumbnail is shown (served from the backend API, not a default).
  await expect(page.locator('img[alt="Oppimateriaalin kansikuva"][src*="/api/"]')).toBeVisible()
  await materiaali.expectTargetAgeRange(lomake.ikaMin, lomake.ikaMax)
  const id = await materiaali.getMateriaaliNumero()
  const odotettu = { ...lomake, nimi }

  await avaaMuokkaus(page, id)
  await tarkastaValilehdet(page, odotettu)
  await tallenna(page, nimi)

  const form = await avaaMuokkaus(page, id)
  await tarkastaValilehdet(page, odotettu)

  // The Swedish UI shows the Swedish name.
  const ruotsiksi = `${nimi} ruotsiksi`
  await page.getByRole('link', { name: 'Tiedostot' }).click()
  await form.lisaaNimenKieliversiot('', ruotsiksi)
  await (await form.siirryEsikatseluun()).tallenna(nimi)
  await Etusivu(page).header.sv.click()
  await expect(page.getByRole('heading', { name: ruotsiksi, exact: true })).toBeVisible()
  await Etusivu(page).header.fi.click()

  // A cleared language falls back to Finnish and stays empty instead of getting a copy.
  const tyhjennys = await muokkaaMateriaalisivulta(page)
  await tyhjennys.lisaaNimenKieliversiot('', '')
  await tyhjennys.lisaaTiedostonKieliversiot('blank eng', '')
  await (await tyhjennys.siirryEsikatseluun()).tallenna(nimi)
  await Etusivu(page).header.sv.click()
  await expect(page.getByRole('heading', { name: nimi, exact: true })).toBeVisible()
  await Etusivu(page).header.fi.click()

  await muokkaaMateriaalisivulta(page)
  const kieliversiot = page.getByRole('button', { name: 'Kieliversiot', exact: true })
  await kieliversiot.nth(0).click()
  await expect(page.getByRole('textbox', { name: 'Oppimateriaalin nimi (ruotsiksi)' })).toHaveValue(
    ''
  )
  await page.getByRole('button', { name: 'Peruuta' }).click()
  await kieliversiot.nth(1).click()
  await expect(
    page.getByRole('textbox', { name: 'Tiedoston esitysnimi (englanniksi)' })
  ).toHaveValue('blank eng')
  await expect(page.getByRole('textbox', { name: 'Tiedoston esitysnimi (ruotsiksi)' })).toHaveValue(
    ''
  )
})

test('välilehdeltä toiselle siirtyminen säilyttää syötetyt tiedot', async ({ page }) => {
  await Etusivu(page).goto()
  const omat = await Etusivu(page).header.clickOmatMateriaalit()
  const uusi = await omat.luoUusiMateriaali()
  await uusi.form.oppimateriaalinNimi(uusi.randomMateriaaliNimi('Edestakaisin'))
  await uusi.form.lisaaTiedosto()
  const perustiedot = await uusi.form.seuraava()
  await perustiedot.taytaKuvaus('Kuvaus joka kulkee mukana')
  const koulutustiedot = await perustiedot.seuraava()
  await koulutustiedot.valitseKoulutusasteet('korkeakoulutus')

  const takaisinPerustietoihin = await koulutustiedot.edellinen()
  const tiedostot = await takaisinPerustietoihin.edellinen()
  await tiedostot.seuraava()
  await expect(page.getByRole('textbox', { name: 'Kuvaus' })).toHaveValue(
    'Kuvaus joka kulkee mukana'
  )
  await klikkaaSeuraava(page)
  await expect(ngSelect(page, 'educationalLevels')).toContainText('korkeakoulutus')

  await page.getByRole('link', { name: 'Perustiedot' }).click()
  await expect(page.getByRole('textbox', { name: 'Kuvaus' })).toHaveValue(
    'Kuvaus joka kulkee mukana'
  )
  await page.getByRole('link', { name: 'Esikatselu ja tallennus' }).click()
  await expect(page.getByText('Kuvaus joka kulkee mukana')).toBeVisible()
  await expect(page.getByText('korkeakoulutus')).toBeVisible()
})

test('luonnissa välilehden nimi tallentaa tiedostot kuten Seuraava ja avaa välilehden', async ({
  page
}) => {
  await Etusivu(page).goto()
  const omat = await Etusivu(page).header.clickOmatMateriaalit()
  const uusi = await omat.luoUusiMateriaali()
  const koulutustiedot = page.getByRole('link', { name: 'Koulutustiedot' })
  await koulutustiedot.click()
  await expect(page.getByText('Lisää vähintään yksi tiedosto tai linkki')).toBeVisible()
  await expect(page).toHaveURL(/\/lisaa-oppimateriaali\/1$/)

  const nimi = uusi.randomMateriaaliNimi('Välilehti luonnissa')
  await uusi.form.oppimateriaalinNimi(nimi)
  await uusi.form.lisaaTiedosto()
  await koulutustiedot.click()
  await page.waitForURL(/\/muokkaa-oppimateriaalia\/\d+\/3$/)

  await page.getByRole('link', { name: 'Tiedostot' }).click()
  await expect(page.getByRole('textbox', { name: 'Oppimateriaalin nimi*' })).toHaveValue(nimi)
  await expect(page.getByRole('textbox', { name: 'Tiedosto*' })).toHaveValue('blank.pdf')
})

test('virheellinen arvo säilyy välilehdeltä toiselle ja estää etenemisen ja tallennuksen', async ({
  page
}) => {
  await Etusivu(page).goto()
  const omat = await Etusivu(page).header.clickOmatMateriaalit()
  const uusi = await omat.luoUusiMateriaali()
  await uusi.form.oppimateriaalinNimi(uusi.randomMateriaaliNimi('Virheellinen arvo'))
  await uusi.form.lisaaTiedosto()
  const perustiedot = await uusi.form.seuraava()
  const liianPitka = 'x'.repeat(2001)
  await perustiedot.taytaKuvaus(liianPitka)

  await page.getByRole('link', { name: 'Koulutustiedot' }).click()
  await page.getByRole('link', { name: 'Perustiedot' }).click()
  await expect(page.getByRole('textbox', { name: 'Kuvaus' })).toHaveValue(liianPitka)
  await expect(page.getByText('Enintään 2000 merkkiä')).toBeVisible()
  const perustiedotUrl = page.url()
  await klikkaaSeuraava(page)
  await expect(page).toHaveURL(perustiedotUrl)

  await page.getByRole('link', { name: 'Esikatselu ja tallennus' }).click()
  await page.getByText('Vakuutan että').click()
  await expect(
    page.getByText('Korjaa aiempien välilehtien virheelliset kentät ennen tallennusta.')
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tallenna' })).toBeDisabled()
})

test('seuraava ilman nimeä ja tiedostoa näyttää virheet ja jättää kentät täytettäviksi', async ({
  page
}) => {
  await Etusivu(page).goto()
  const omat = await Etusivu(page).header.clickOmatMateriaalit()
  const uusi = await omat.luoUusiMateriaali()
  await klikkaaSeuraava(page)

  await expect(page.locator('#name-error')).toHaveText('Pakollinen')
  await expect(page.getByText('Lisää vähintään yksi tiedosto tai linkki')).toBeVisible()
  await uusi.form.oppimateriaalinNimi(uusi.randomMateriaaliNimi('Ei tiedostoa'))
  await uusi.form.lisaaTiedosto()
  await uusi.form.seuraava()

  const pakollinen = page.getByText('Pakollinen', { exact: true })
  // Next flags the empty required fields but still moves on; they show when the user comes back.
  for (const [tab, puuttuvia] of [
    [2, 4],
    [3, 1],
    [4, 0],
    [5, 1]
  ]) {
    await page.waitForURL(new RegExp(`/${tab}$`))
    await expect(pakollinen).toHaveCount(0)
    await klikkaaSeuraava(page)
    await page.waitForURL(new RegExp(`/${tab + 1}$`))
    await page.getByRole('button', { name: 'Edellinen' }).click()
    await expect(pakollinen).toHaveCount(puuttuvia)
    await klikkaaSeuraava(page)
  }
})

test('esikatselu näyttää puuttuvat pakolliset tiedot ja linkin niiden lisäämiseen', async ({
  page
}) => {
  await Etusivu(page).goto()
  const omat = await Etusivu(page).header.clickOmatMateriaalit()
  const uusi = await omat.luoUusiMateriaali()
  await uusi.form.oppimateriaalinNimi(uusi.randomMateriaaliNimi('Puuttuvat tiedot'))
  await uusi.form.lisaaTiedosto()
  await uusi.form.seuraava()
  await page.getByRole('link', { name: 'Esikatselu ja tallennus' }).click()

  await page.getByText('Vakuutan että').click()
  await expect(page.getByRole('button', { name: 'Tallenna' })).toBeDisabled()
  const puuttuvat = page.getByRole('link', { name: 'Lisää puuttuva tieto' })
  await expect(puuttuvat).toHaveCount(6)
  await puuttuvat.first().click()
  await expect(page.getByRole('textbox', { name: 'Kuvaus' })).toBeVisible()
})

test('keskeytys luonnin aikana poistaa luodun luonnoksen', async ({ page }) => {
  await Etusivu(page).goto()
  const omat = await Etusivu(page).header.clickOmatMateriaalit()
  const uusi = await omat.luoUusiMateriaali()
  const nimi = uusi.randomMateriaaliNimi('Keskeytetty luonti')
  await uusi.form.oppimateriaalinNimi(nimi)
  await uusi.form.lisaaTiedosto()
  await uusi.form.seuraava()
  const id = Number(page.url().split('/').at(-2))

  const poisto = page.waitForResponse(
    (r) => r.request().method() === 'DELETE' && r.url().endsWith(`/api/v1/material/${id}`)
  )
  await page.getByRole('button', { name: 'Keskeytä' }).click()
  await page.getByRole('button', { name: 'Kyllä' }).click()
  expect((await poisto).ok()).toBe(true)
  await page.waitForURL('**/omat-oppimateriaalit')
  await expect(page.getByText(nimi)).toHaveCount(0)
})

test('keskeytys muokkauksen aikana hylkää muutokset ja Ei jatkaa muokkausta', async ({ page }) => {
  const { lomake, opts } = kaikkiKentat()
  await Etusivu(page).goto()
  const { nimi, materiaali } = await luoMateriaali(page, 'Keskeytetty muokkaus', opts)
  const id = await materiaali.getMateriaaliNumero()

  const form = await avaaMuokkaus(page, id)
  await form.oppimateriaalinNimi(`${nimi} hylätty`)
  const perustiedot = await form.seuraava()
  await perustiedot.taytaKuvaus('Hylätty kuvaus')

  await page.getByRole('button', { name: 'Keskeytä' }).click()
  await page.getByRole('button', { name: 'Ei', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Kuvaus' })).toHaveValue('Hylätty kuvaus')

  await page.getByRole('button', { name: 'Keskeytä' }).click()
  await page.getByRole('button', { name: 'Kyllä' }).click()
  await page.waitForURL('**/omat-oppimateriaalit')

  await avaaMuokkaus(page, id)
  await tarkastaValilehdet(page, { ...lomake, nimi })
})

test('tallentamattomista muutoksista kysytään ennen lomakkeelta poistumista', async ({ page }) => {
  await Etusivu(page).goto()
  const { materiaali } = await luoMateriaali(page, 'Tallentamaton muutos', kaikkiKentat().opts)
  const id = await materiaali.getMateriaaliNumero()

  const form = await avaaMuokkaus(page, id)
  const perustiedot = await form.seuraava()
  await perustiedot.taytaKuvaus('Tallentamaton kuvaus')
  // The change sits on an earlier tab; the guard must still see it.
  await perustiedot.seuraava()
  const muokkausUrl = page.url()

  page.once('dialog', (dialog) => dialog.dismiss())
  await page.getByRole('link', { name: 'Omat oppimateriaalit' }).click()
  await expect(page).toHaveURL(muokkausUrl)
  await page.getByRole('link', { name: 'Perustiedot' }).click()
  await expect(page.getByRole('textbox', { name: 'Kuvaus' })).toHaveValue('Tallentamaton kuvaus')

  const kysymys = new Promise<string>((resolve) =>
    page.once('dialog', (dialog) => {
      resolve(dialog.message())
      void dialog.accept()
    })
  )
  await page.getByRole('link', { name: 'Omat oppimateriaalit' }).click()
  expect(await kysymys).toContain('Haluatko varmasti keskeyttää')
  await page.waitForURL('**/omat-oppimateriaalit')
})

test('poistetun koulutusasteen tarkenteet eivät jää lomakkeelle, esikatseluun eikä talteen', async ({
  page
}) => {
  test.setTimeout(2 * 60 * 1000)
  const { lomake, opts } = kaikkiKentat()
  await Etusivu(page).goto()
  const { nimi, materiaali } = await luoMateriaali(page, 'Poistettu koulutusaste', {
    ...opts,
    koulutustiedot: {
      koulutusasteet: ['korkeakoulutus', 'varhaiskasvatus'],
      tieteenala: 'Matematiikka'
    }
  })
  const id = await materiaali.getMateriaaliNumero()

  const form = await avaaMuokkaus(page, id)
  const perustiedot = await form.seuraava()
  const muokattavatKoulutustiedot = await perustiedot.seuraava()
  await expect(ngSelect(page, 'branchesOfScience')).toContainText('Matematiikka')
  await muokattavatKoulutustiedot.poista('educationalLevels', lomake.koulutusaste)
  await page.getByRole('link', { name: 'Esikatselu ja tallennus' }).click()
  await tallenna(page, nimi)

  const uudelleen = await avaaMuokkaus(page, id)
  const koulutustiedot = await (await uudelleen.seuraava()).seuraava()
  await koulutustiedot.valitseKoulutusasteet(lomake.koulutusaste)
  await expect(ngSelect(page, 'branchesOfScience')).not.toContainText('Matematiikka')

  const perusopetus = 'perusopetuksen vuosiluokat 1-2'
  const lukio = 'lukiokoulutus'
  const ammatillinen = 'ammatillinen koulutus'
  const oppiaine = 'Elämänkatsomustieto'
  const lukionOppiaine = 'Biologia'
  const tavoitteet = ngSelect(page, 'basicStudyObjectives')
  const opetussuunnitelmat = page.getByText('Poistettu opetussuunnitelma: ')

  await koulutustiedot.valitseKoulutusasteet(perusopetus, lukio, ammatillinen)
  await koulutustiedot.valitse('basicStudySubjects', oppiaine)
  await koulutustiedot.valitse('upperSecondarySchoolSubjectsNew', lukionOppiaine)
  await page.locator('#basicStudyFramework').fill('Poistettu opetussuunnitelma: perusopetus')
  await page.locator('#newUpperSecondarySchoolFramework').fill('Poistettu opetussuunnitelma: lukio')
  await page
    .locator('#vocationalEducationFramework')
    .fill('Poistettu opetussuunnitelma: ammatillinen')
  await page.getByRole('link', { name: 'Esikatselu ja tallennus' }).click()
  await expect(opetussuunnitelmat).toHaveCount(3)

  await page.getByRole('link', { name: 'Koulutustiedot' }).click()
  await koulutustiedot.poista('educationalLevels', perusopetus)
  await koulutustiedot.poista('educationalLevels', lukio)
  await koulutustiedot.poista('educationalLevels', ammatillinen)
  await page.getByRole('link', { name: 'Esikatselu ja tallennus' }).click()
  await expect(page.getByText('Vakuutan että')).toBeVisible()
  await expect(opetussuunnitelmat).toHaveCount(0)

  await page.getByRole('link', { name: 'Koulutustiedot' }).click()
  await koulutustiedot.valitseKoulutusasteet(perusopetus, lukio, ammatillinen)
  await expect(page.locator('#vocationalEducationFramework')).toHaveValue('')
  await expect(ngSelect(page, 'upperSecondarySchoolSubjectsNew')).not.toContainText(lukionOppiaine)
  await expect(ngSelect(page, 'basicStudySubjects')).not.toContainText(oppiaine)
  await expect(tavoitteet).toBeHidden()
  await koulutustiedot.valitse('basicStudySubjects', oppiaine)
  await expect(tavoitteet).toBeVisible()
  await expect(page.locator('#basicStudyFramework')).toHaveValue('')
})

test('poistetun oppiaineen, moduulin ja tutkinnon tarkenteet poistuvat lomakkeelta', async ({
  page
}) => {
  test.setTimeout(3 * 60 * 1000)
  const omaTavoite = 'Itse kirjoitettu tavoite'
  // Each field in the order it is filled: the choice that is removed with its parent, and the one that stays.
  const valinnat = [
    { kentta: 'basicStudySubjects', poistuva: 'Biologia', jaava: 'Elämänkatsomustieto' },
    {
      kentta: 'basicStudyObjectives',
      poistuva: 'T4 ohjata oppilasta ymmärtämään perinnöllisyyden',
      jaava: 'T5 ohjata oppilasta tuntemaan katsomusvapaus'
    },
    {
      kentta: 'basicStudyContents',
      poistuva: 'S1 Biologinen tutkimus',
      jaava: 'S2 Etiikan perusteita'
    },
    {
      kentta: 'preparatoryEducationSubjects',
      poistuva: 'Lukiokoulutuksen opinnot',
      jaava: 'Arjen taidot'
    },
    {
      kentta: 'preparatoryEducationObjectives',
      poistuva: 'saavuttaa riittävän taidon lukion opetuskielessä',
      jaava: 'kehittää kotitalousosaamistaan'
    },
    {
      kentta: 'upperSecondarySchoolSubjectsNew',
      poistuva: 'Biologia',
      jaava: 'Elämänkatsomustieto'
    },
    {
      kentta: 'upperSecondarySchoolModulesNew',
      poistuva: 'Elämä ja evoluutio',
      jaava: 'Minä ja hyvä elämä'
    },
    {
      kentta: 'upperSecondarySchoolObjectivesNew',
      poistuva: 'osaa jäsentää nykyisen eliökunnan rakenteen',
      jaava: 'ymmärtää hyvän elämän pohtimiseen'
    },
    {
      kentta: 'upperSecondarySchoolContentsNew',
      poistuva: 'luokittelun periaatteet',
      jaava: 'minuus, elämänkatsomus'
    },
    {
      kentta: 'vocationalDegrees',
      poistuva: 'Elintarvikealan perustutkinto',
      jaava: 'Ajoneuvoalan perustutkinto'
    },
    {
      kentta: 'vocationalUnits',
      poistuva: 'Elintarviketuotannossa toimiminen',
      jaava: 'Ajoneuvon huoltotyöt'
    },
    {
      kentta: 'vocationalRequirements',
      poistuva: 'määrittelee elintarvikeketjun',
      jaava: 'noudattaa työaikoja'
    }
  ]
  const ylimmat = [
    'basicStudySubjects',
    'preparatoryEducationSubjects',
    'upperSecondarySchoolSubjectsNew',
    'vocationalDegrees'
  ]
  const oppiaineetJaTutkinnot = valinnat.filter(({ kentta }) => ylimmat.includes(kentta))
  const tarkenteet = valinnat.filter(({ kentta }) => !ylimmat.includes(kentta))

  await Etusivu(page).goto()
  const { nimi, materiaali } = await luoMateriaali(page, 'Poistettu oppiaine')
  const id = await materiaali.getMateriaaliNumero()
  const form = await avaaMuokkaus(page, id)
  const koulutustiedot = await (await form.seuraava()).seuraava()
  await koulutustiedot.valitseKoulutusasteet(
    'perusopetuksen vuosiluokat 7-9',
    'tutkintoon valmentava koulutus, TUVA',
    'lukiokoulutus',
    'ammatillinen koulutus'
  )
  for (const { kentta, poistuva, jaava } of valinnat) {
    await koulutustiedot.valitse(kentta, poistuva, jaava)
  }
  await koulutustiedot.lisaaAmmatillinenTavoite(omaTavoite)
  await page.getByRole('link', { name: 'Esikatselu ja tallennus' }).click()
  await tallenna(page, nimi)

  const uudelleen = await avaaMuokkaus(page, id)
  const tallennetut = await (await uudelleen.seuraava()).seuraava()
  for (const { kentta, poistuva, jaava } of valinnat) {
    await expect(ngSelect(page, kentta)).toContainText(poistuva)
    await expect(ngSelect(page, kentta)).toContainText(jaava)
  }

  for (const { kentta, poistuva } of oppiaineetJaTutkinnot) {
    await tallennetut.poista(kentta, poistuva)
  }
  for (const { kentta, poistuva, jaava } of tarkenteet) {
    await expect(ngSelect(page, kentta)).not.toContainText(poistuva)
    await expect(ngSelect(page, kentta)).toContainText(jaava)
  }
  await expect(ngSelect(page, 'vocationalRequirements')).toContainText(omaTavoite)

  await page.locator('#basicStudyFramework').fill('Poistettu opetussuunnitelma: perusopetus')
  await page.locator('#newUpperSecondarySchoolFramework').fill('Poistettu opetussuunnitelma: lukio')
  for (const { kentta, jaava } of oppiaineetJaTutkinnot) {
    await tallennetut.poista(kentta, jaava)
  }
  for (const { kentta } of tarkenteet) {
    await expect(ngSelect(page, kentta)).toBeHidden()
  }
  await page.getByRole('link', { name: 'Esikatselu ja tallennus' }).click()
  await expect(page.getByText('Vakuutan että')).toBeVisible()
  for (const { jaava } of tarkenteet) {
    await expect(page.getByText(jaava)).toHaveCount(0)
  }
  await expect(page.getByText(omaTavoite)).toHaveCount(0)
  await expect(page.getByText('Poistettu opetussuunnitelma: ')).toHaveCount(0)
})

test('käyttäjä voi luoda kokoelman ja julkaista sen', async ({ page }) => {
  await Etusivu(page).goto()
  const { nimi, materiaali } = await luoMateriaali(page)
  const kokoelmaName = `Testikokoelma-${nimi}`
  await materiaali.lisaaKokoelmaan(kokoelmaName)
  const omatMateriaalitPage = await Etusivu(page).header.clickOmatMateriaalit()
  const kokoelmaEditPage = await omatMateriaalitPage.startToEditKokoelma(kokoelmaName)
  const kokoelmaPage = await kokoelmaEditPage.julkaiseKokoelma()
  const kokoelmatPage = await kokoelmaPage.header.clickKokoelmat()
  await expect(await kokoelmatPage.kokoelmaByName(kokoelmaName)).toContainText(
    'Kokoelma on luotu Playwright testissä.'
  )
})
