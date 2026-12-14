import { removeInvalidXMLCharacters } from '@util/invalidXMLCharValidator'
import { z } from 'zod'

// Interpolated into a bigint column: a missing id must fail here, not abort the update.
const materialRowId = z
  .union([z.number().int().positive(), z.string().regex(/^\d+$/)])
  .transform((value) => String(value))
// Koodisto keys are numeric in some vocabularies and "P1"-style in others.
const koodistoKey = z.union([z.number(), z.string().min(1)]).transform((value) => String(value))
export const localizedText = z.object({
  fi: z.string().nullish(),
  sv: z.string().nullish(),
  en: z.string().nullish()
})
// Descriptions go to the OAI-PMH XML feed.
const xmlText = z
  .string()
  .nullish()
  .transform((text) => text && removeInvalidXMLCharacters(text, true))
const xmlSafeLocalizedText = z.object({ fi: xmlText, sv: xmlText, en: xmlText })
const keyValue = z.object({ key: z.string(), value: z.string() })
const keyValueList = z
  .array(keyValue)
  .nullish()
  .transform((list) => list ?? [])
// GET returns numbers, the form's text input sends strings.
const ageValue = z.preprocess(
  (value) => (value === '' ? null : value),
  z.coerce.number().int().min(0).max(999).nullish()
)

// Body of PUT /material/:edumaterialid.
export const educationalMaterialMetadataSchema = z.object({
  name: localizedText.nullish(),
  description: xmlSafeLocalizedText.nullish(),
  keywords: keyValueList,
  educationalRoles: keyValueList,
  educationalUses: keyValueList,
  learningResourceTypes: keyValueList,
  educationalLevels: keyValueList,
  accessibilityFeatures: keyValueList,
  accessibilityHazards: keyValueList,
  publisher: keyValueList,
  authors: z
    .array(
      z.object({
        author: z.string().nullish(),
        organization: keyValue.nullish()
      })
    )
    .nullish(),
  alignmentObjects: z
    .array(
      z.object({
        key: koodistoKey,
        source: z.string(),
        alignmentType: z.string(),
        targetName: z.string(),
        educationalFramework: z.string().nullish(),
        targetUrl: z.string().nullish()
      })
    )
    .nullish(),
  isBasedOn: z
    .object({
      externals: z
        .array(
          z.object({
            author: z.array(z.string()).default([]),
            url: z.string().nullish(),
            name: z.string().nullish()
          })
        )
        .default([])
    })
    .nullish(),
  suitsAllEarlyChildhoodSubjects: z.boolean().nullish(),
  suitsAllPrePrimarySubjects: z.boolean().nullish(),
  suitsAllBasicStudySubjects: z.boolean().nullish(),
  suitsAllUpperSecondarySubjects: z.boolean().nullish(),
  suitsAllUpperSecondarySubjectsNew: z.boolean().nullish(),
  suitsAllVocationalDegrees: z.boolean().nullish(),
  suitsAllSelfMotivatedSubjects: z.boolean().nullish(),
  suitsAllBranches: z.boolean().nullish(),
  typicalAgeRange: z
    .object({
      typicalAgeRangeMin: ageValue,
      typicalAgeRangeMax: ageValue
    })
    .nullish(),
  timeRequired: z.string().nullish(),
  expires: z.string().nullish(),
  license: z.string().nullish(),
  isVersioned: z.boolean().nullish(),
  materials: z
    .array(
      z.object({
        materialId: materialRowId,
        priority: z.number().nullish(),
        attachments: z.array(materialRowId).nullish()
      })
    )
    .nullish(),
  fileDetails: z
    .array(
      z.object({
        id: materialRowId,
        displayName: localizedText.nullish(),
        language: z.string().nullish(),
        link: z.string().nullish()
      })
    )
    .nullish(),
  attachmentDetails: z
    .array(
      z.object({
        id: z.string(),
        kind: z.string().nullish(),
        default: z.boolean().nullish(),
        label: z.string().nullish(),
        lang: z.string().nullish()
      })
    )
    .nullish()
})

export type LocalizedText = z.infer<typeof localizedText>
export type EducationalMaterialMetadata = z.infer<typeof educationalMaterialMetadataSchema>
