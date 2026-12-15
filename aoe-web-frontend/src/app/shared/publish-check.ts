import { z } from 'zod'
import { ignored2019Subjects, ignoredSubjects } from '../constants/ignored-subjects'

const filled = z.string().min(1)
const text = z.union([z.object({ fi: filled }), z.object({ sv: filled }), z.object({ en: filled })])
const items = z.array(z.unknown()).nonempty()
const subjectsExcept = (ignored: string[]) =>
  z
    .array(z.object({ key: z.coerce.string() }))
    .nonempty()
    .refine((subjects) => !subjects.some((subject) => ignored.includes(subject.key)))

const passes = (schema: z.ZodType, value: unknown): boolean => schema.safeParse(value).success
const requiredIf = (required: boolean, schema: z.ZodType): z.ZodType =>
  required ? schema : z.unknown().optional()

type PublishCheckInput = Partial<
  Record<
    | 'name'
    | 'description'
    | 'files'
    | 'pendingFiles'
    | 'authors'
    | 'keywords'
    | 'learningResourceTypes'
    | 'educationalLevels'
    | 'license'
    | 'basicStudySubjects'
    | 'basicStudyObjectives'
    | 'basicStudyContents'
    | 'upperSecondarySchoolSubjectsNew'
    | 'upperSecondarySchoolModulesNew'
    | 'upperSecondarySchoolObjectivesNew'
    | 'upperSecondarySchoolContentsNew',
    unknown
  >
>

export type PublishCheck = {
  ok: boolean
  invalid: Partial<Record<keyof PublishCheckInput, true>>
  basicEduRequired: boolean
  upperSecondaryRequired: boolean
}

export const publishCheck = (
  material: PublishCheckInput,
  { newForm, legacyUpperSecondary }: { newForm: boolean; legacyUpperSecondary: boolean }
): PublishCheck => {
  const basicEduRequired = passes(subjectsExcept(ignoredSubjects), material.basicStudySubjects)
  const upperSecondaryRequired = legacyUpperSecondary
    ? passes(items, material.upperSecondarySchoolSubjectsNew) &&
      passes(items, material.upperSecondarySchoolModulesNew)
    : passes(subjectsExcept(ignored2019Subjects), material.upperSecondarySchoolSubjectsNew)
  const result = z
    .object({
      name: text,
      description: requiredIf(newForm, text),
      files: items,
      pendingFiles: z.undefined().optional(),
      // Flag off only needs an author row, as before; the old form leaves an empty name as null.
      authors: newForm ? z.array(z.object({ author: filled.optional() })).nonempty() : items,
      keywords: items,
      learningResourceTypes: items,
      educationalLevels: items,
      license: filled,
      basicStudyObjectives: requiredIf(basicEduRequired, items),
      basicStudyContents: requiredIf(basicEduRequired, items),
      upperSecondarySchoolModulesNew: requiredIf(
        upperSecondaryRequired && !legacyUpperSecondary,
        items
      ),
      upperSecondarySchoolObjectivesNew: requiredIf(upperSecondaryRequired, items),
      upperSecondarySchoolContentsNew: requiredIf(upperSecondaryRequired, items)
    })
    .safeParse(material)
  return {
    ok: result.success,
    invalid: Object.fromEntries((result.error?.issues ?? []).map((issue) => [issue.path[0], true])),
    basicEduRequired,
    upperSecondaryRequired
  }
}
