import { NgModule } from '@angular/core'
import { CommonModule, KeyValue } from '@angular/common'
import { AbstractControl, ValidatorFn } from '@angular/forms'
import { TranslatePipe } from '@ngx-translate/core'
import { AlertModule } from 'ngx-bootstrap/alert'

import { TruncatePipe } from '../pipes/truncate.pipe'
import { SafePipe } from '../pipes/safe.pipe'
import { MaterialLanguagePipe } from '../pipes/material-language.pipe'
import { AlignmentObjectExtended, AlignmentType } from '@models/alignment-object-extended'
import { koodistoSources } from '@constants/koodisto-sources'
import { storageKeys } from '@constants/storage-keys'

@NgModule({
  imports: [AlertModule, CommonModule, TranslatePipe, TruncatePipe, SafePipe, MaterialLanguagePipe],
  exports: [CommonModule, TranslatePipe, TruncatePipe, SafePipe, MaterialLanguagePipe, AlertModule]
})
export class SharedModule {}

/**
 * Regular expression for validating text inputs.
 */
export const textInputRe: RegExp =
  /[^\wåäöáđšâõǩǥčŋŧžʒǯǧʼ\u0308\u030a\s.\-!'´`@#£€$%&()=?,:\u2012\u2013\u2014\u2015*\u2032\u2033\u2035\u2036\u301d\u301e\u02b9\u02ba\u2018\u2019\u201c\u201d\uff02\u00E8\u00E9\u00C8\u00C9]/i

export const fileDisplayName = (fileName: string): string =>
  fileName.replace(/\.[^/.]+$/, '').replace(new RegExp(textInputRe, 'gi'), '')

/**
 * Regular expression for validating descriptions.
 */
export const descriptionRe: RegExp =
  /[^\wåäöáđšâõǩǥčŋŧžʒǯǧʼ\u0308\u030a\s.\-§!'"´`@#£€$%&(){}=?+,;:\/\[\]\u2012\u2013\u2014\u2015*\u2032\u2033\u2035\u2036\u301d\u301e\u02b9\u02ba\u2018\u2019\u201c\u201d\uff02\u00E8\u00E9\u00C8\u00C9]/i

/**
 * Save language to local storage.
 * @param {string} lang
 */
export function setLanguage(lang: string): void {
  localStorage.setItem(storageKeys.language, lang)
}

/**
 * Retrieve language from local storage (if set).
 * @returns {string | null}
 */
export function getLanguage(): string | null {
  return localStorage.getItem(storageKeys.language)
}

/**
 * Returns given string in Key Value object.
 * @param {string} value
 * @returns {KeyValue<string, string>}
 */
export function addCustomItem(value: string): KeyValue<string, string> {
  return {
    key: value.replace(/[\W_]+/g, '').toLowerCase(),
    value: value
  }
}

/**
 * Returns deduplicated array.
 * @param {any[]} array
 * @param {string} prop
 * @returns {any[]} Deduplicated array
 */
export function deduplicate(array: any[], prop: string): any[] {
  // https://gist.github.com/Vheissu/71dd683ad647e82a0d132076cf6eeef2#gistcomment-2598267
  return Array.from(new Map(array.map((i) => [prop in i ? i[prop] : i, i])).values())
}

/**
 * Removes alignment objects that collide on the DB unique key tuple
 * (alignmentType, key, source) and also reports which were dropped. First
 * occurrence wins, so a pre-existing item is kept and every later near-duplicate
 * is dropped (in encounter order). Distinct from `deduplicate`, which keys on a
 * single property and keeps the last occurrence.
 * @param {AlignmentObjectExtended[]} items
 * @returns {{ deduped: AlignmentObjectExtended[]; dropped: AlignmentObjectExtended[] }}
 */
export function dedupeAlignmentObjectsWithDropped(items: AlignmentObjectExtended[]): {
  deduped: AlignmentObjectExtended[]
  dropped: AlignmentObjectExtended[]
} {
  if (!Array.isArray(items)) {
    return { deduped: items, dropped: [] }
  }
  const seen = new Set<string>()
  const deduped: AlignmentObjectExtended[] = []
  const dropped: AlignmentObjectExtended[] = []
  for (const item of items) {
    const dedupeKey = `${item.alignmentType}|${item.key}|${item.source}`
    if (seen.has(dedupeKey)) {
      dropped.push(item)
      continue
    }
    seen.add(dedupeKey)
    deduped.push(item)
  }
  return { deduped, dropped }
}

/**
 * Removes alignment objects that collide on the DB unique key tuple
 * (alignmentType, key, source), keeping the first occurrence.
 * @param {AlignmentObjectExtended[]} items
 * @returns {AlignmentObjectExtended[]} Deduplicated array (input returned as-is if not an array).
 */
export function dedupeAlignmentObjects(
  items: AlignmentObjectExtended[]
): AlignmentObjectExtended[] {
  return dedupeAlignmentObjectsWithDropped(items).deduped
}

/**
 * Canonical normalization for alignment object keys. Must stay identical to the
 * value persisted as `objectkey`, since the DB unique key
 * (alignmenttype, objectkey, source, educationalmaterialid) is compared on it.
 * @param {string} value Raw, user-entered text.
 * @returns {string} Normalized key.
 */
export function normalizeAlignmentKey(value: string): string {
  return value
    .replace(/[\W_]+/g, '')
    .trim()
    .toLowerCase()
}

/**
 * Returns extended alignment object.
 * @param {string} value
 * @param {string} source
 * @param {AlignmentType} alignmentType
 */
function createExtendedAlignmentObjectFromString(
  value: string,
  source: string,
  alignmentType: AlignmentType
): AlignmentObjectExtended {
  return {
    key: normalizeAlignmentKey(value),
    source: source,
    alignmentType: alignmentType,
    targetName: value.trim()
  }
}

/**
 * Converts string value to early childhood subject Alignment Object.
 * @param {string} value
 * @returns {AlignmentObjectExtended} Alignment Object
 */
export const addEarlyChildhoodEducationSubject = (value: string): AlignmentObjectExtended =>
  createExtendedAlignmentObjectFromString(
    value,
    'earlyChildhoodEducationSubjects',
    AlignmentType.educationalSubject
  )

/**
 * Converts string value to early childhood objective Alignment Object.
 * @param {string} value
 * @returns {AlignmentObjectExtended} Alignment Object
 */
export const addEarlyChildhoodEducationObjective = (value: string): AlignmentObjectExtended =>
  createExtendedAlignmentObjectFromString(
    value,
    'earlyChildhoodEducationObjectives',
    AlignmentType.teaches
  )

/**
 * Converts string value to pre-primary subject Alignment Object.
 * @param {string} value
 * @returns {AlignmentObjectExtended} Alignment Object
 */
export const addPrePrimaryEducationSubject = (value: string): AlignmentObjectExtended =>
  createExtendedAlignmentObjectFromString(
    value,
    'prePrimaryEducationSubjects',
    AlignmentType.educationalSubject
  )

/**
 * Converts string value to pre-primary objective Alignment Object.
 * @param {string} value
 * @returns {AlignmentObjectExtended} Alignment Object
 */
export const addPrePrimaryEducationObjective = (value: string): AlignmentObjectExtended =>
  createExtendedAlignmentObjectFromString(
    value,
    'prePrimaryEducationObjectives',
    AlignmentType.teaches
  )

/**
 * Converts string value to upper secondary school objective Alignment Object.
 * @param {string} value
 * @returns {AlignmentObjectExtended} Alignment Object
 */
export const addUpperSecondarySchoolObjective = (value: string): AlignmentObjectExtended =>
  createExtendedAlignmentObjectFromString(
    value,
    'upperSecondarySchoolObjectives',
    AlignmentType.teaches
  )

/**
 * Converts string value to vocational education objective Alignment Object.
 * @param {string} value
 * @returns {AlignmentObjectExtended} Alignment Object
 */
export const addVocationalEducationObjective = (value: string): AlignmentObjectExtended =>
  createExtendedAlignmentObjectFromString(
    value,
    koodistoSources.vocationalRequirements,
    AlignmentType.teaches
  )

/**
 * Converts string value to self-motivated competence development subject Alignment Object.
 * @param {string} value
 * @returns {AlignmentObjectExtended} Alignment Object
 */
export const addSelfMotivatedEducationSubject = (value: string): AlignmentObjectExtended =>
  createExtendedAlignmentObjectFromString(
    value,
    'selfMotivatedEducationSubjects',
    AlignmentType.educationalSubject
  )

/**
 * Converts string value to self-motivated competence development objective Alignment Object.
 * @param {string} value
 * @returns {AlignmentObjectExtended} Alignment Object
 */
export const addSelfMotivatedEducationObjective = (value: string): AlignmentObjectExtended =>
  createExtendedAlignmentObjectFromString(
    value,
    'selfMotivatedEducationObjectives',
    AlignmentType.teaches
  )

/**
 * Converts string value to higher education objective Alignment Object.
 * @param {string} value
 * @returns {AlignmentObjectExtended} Alignment Object
 */
export const addScienceBranchObjectives = (value: string): AlignmentObjectExtended =>
  createExtendedAlignmentObjectFromString(value, 'scienceBranchObjectives', AlignmentType.teaches)

/**
 * Converts string value to prerequisites Alignment Object.
 * @param {string} value
 * @returns {AlignmentObjectExtended} Alignment Object
 */
export const addPrerequisites = (value: string): AlignmentObjectExtended =>
  createExtendedAlignmentObjectFromString(
    value,
    koodistoSources.prerequisites,
    AlignmentType.requires
  )

/**
 * Creates valid filename.
 * @param {string} value Original filename
 * @returns {string} Valid filename
 */
export function validateFilename(value: string): string {
  const validatedFilename = value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s.\-_]/g, '')
    .replace(/\s/g, '_')
    .replace(/_+/g, '_')
    .replace(/-+/g, '-')

  return validatedFilename.length > 0
    ? validatedFilename
    : Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15)
}

/**
 * Text input validator. Checks if there are any not allowed characters in description.
 * @returns {ValidatorFn}
 */
export function textInputValidator(): ValidatorFn {
  return (control: AbstractControl): { [key: string]: any } | null => {
    const invalid = textInputRe.test(control.value)

    return invalid ? { invalidCharacters: { value: control.value } } : null
  }
}

/**
 * Description validator. Checks if there are any not allowed characters in description.
 * @returns {ValidatorFn}
 */
export function descriptionValidator(): ValidatorFn {
  return (control: AbstractControl): { [key: string]: any } | null => {
    const invalid = descriptionRe.test(control.value)

    return invalid ? { invalid: { value: control.value } } : null
  }
}

export function getValuesWithinLimits(input: any[], prop: string = 'value'): any[] {
  if (input.length <= 1) {
    return input
  }

  const charLimit = 30
  let usedChars = 0
  const values = []

  const [first, ...rest] = input

  values.push(first)
  usedChars += first[prop].length

  rest.forEach((row: any) => {
    if (usedChars + row[prop].length <= charLimit) {
      values.push(row)
      usedChars += row[prop].length
    }
  })

  return values
}

/**
 * Returns unique educational frameworks as string array.
 * @param {AlignmentObjectExtended[]} subjects
 * @returns {string[]} Unique educational frameworks
 */
export function getUniqueFrameworks(subjects: AlignmentObjectExtended[]): string[] {
  return [
    ...new Set(
      subjects
        ?.map((subject: AlignmentObjectExtended) => subject.educationalFramework)
        .filter((fw: string) => fw) // removes empty strings
    )
  ]
}
