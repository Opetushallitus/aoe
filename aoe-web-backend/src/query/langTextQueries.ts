import type { LocalizedText } from '@controllers/educationalMaterialMetadataSchema'

import type { ITask } from 'pg-promise'
import type pg from 'pg-promise/typescript/pg-subset'

type Tx = ITask<pg.IClient> & pg.IClient

export const storedLanguages = (text: LocalizedText): ('fi' | 'sv' | 'en')[] =>
  (['fi', 'sv', 'en'] as const).filter((language) => text[language])

export const insertEducationalMaterialName = async (
  t: Tx,
  emid: number | string,
  name: LocalizedText
): Promise<void> => {
  const languages = storedLanguages(name)
  await t.none(
    'DELETE FROM materialname WHERE educationalmaterialid = $1 AND language <> ALL($2::lang[])',
    [emid, languages]
  )
  for (const language of languages) {
    await t.none(
      `INSERT INTO materialname (materialname, language, slug, educationalmaterialid)
       VALUES ($1, $2, '', $3)
       ON CONFLICT (language, educationalmaterialid)
       DO UPDATE SET materialname = EXCLUDED.materialname, slug = EXCLUDED.slug`,
      [name[language] || '', language, emid]
    )
  }
}

export const upsertMaterialDescription = async (
  t: Tx,
  emid: string,
  description: LocalizedText
): Promise<void> => {
  const languages = storedLanguages(description)
  await t.none(
    'DELETE FROM materialdescription WHERE educationalmaterialid = $1 AND language <> ALL($2::lang[])',
    [emid, languages]
  )
  for (const language of languages) {
    await t.none(
      `INSERT INTO materialdescription (description, language, educationalmaterialid)
       VALUES ($1, $2, $3)
       ON CONFLICT (language, educationalmaterialid)
       DO UPDATE SET description = EXCLUDED.description`,
      [description[language] || '', language, emid]
    )
  }
}
