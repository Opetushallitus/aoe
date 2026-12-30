import { AbstractControl, FormBuilder, ValidatorFn, Validators } from '@angular/forms'
import { descriptionValidator, textInputValidator } from '@shared/shared.module'
import { validatorParams } from '@constants/validator-params'
import { educationalLevelKeys } from '@constants/educational-level-keys'
import { EducationalMaterialForm } from '@models/educational-material-form'
import { Author } from '@models/material/author'
import { ExternalReference } from '@models/material/external-reference'
import { Subtitle, SubtitleKind } from '@models/material/subtitle'

type FileDetail = EducationalMaterialForm['fileDetails'][number]
type LocalizedText = EducationalMaterialForm['name']

const fb = new FormBuilder().nonNullable

export type MaterialFormGroup = ReturnType<typeof buildMaterialForm>

const localized = (validators: ValidatorFn[], text?: LocalizedText) =>
  fb.group({
    fi: fb.control(text?.fi ?? '', validators),
    sv: fb.control(text?.sv ?? '', validators),
    en: fb.control(text?.en ?? '', validators)
  })

const displayNameValidators = [
  Validators.maxLength(validatorParams.file.displayName.maxLength),
  textInputValidator()
]

const linkValidators = [
  Validators.pattern(validatorParams.file.link.pattern),
  Validators.maxLength(validatorParams.file.link.maxLength)
]

const fileDetailGroup = (file: FileDetail) =>
  fb.group({
    id: fb.control(file.id),
    file: fb.control(file.file ?? ''),
    newFile: fb.control<File | undefined>(file.newFile),
    link: fb.control(file.link ?? ''),
    newLink: fb.control(file.newLink ?? '', linkValidators),
    displayName: localized(displayNameValidators, file.displayName),
    language: fb.control(file.language, [Validators.required]),
    priority: fb.control(file.priority),
    mimeType: fb.control(file.mimeType ?? ''),
    subtitles: fb.array((file.subtitles ?? []).map(subtitleGroup))
  })

export const newFileDetailGroup = (language: string) =>
  fileDetailGroup({ id: undefined, displayName: {}, language, priority: undefined, mimeType: '' })

export const subtitleGroup = (subtitle?: Subtitle) =>
  fb.group({
    id: fb.control(subtitle?.id ?? ''),
    fileId: fb.control(subtitle?.fileId ?? ''),
    subtitle: fb.control(subtitle?.subtitle ?? ''),
    newSubtitle: fb.control<File | undefined>(undefined),
    default: fb.control(subtitle?.default ?? false),
    kind: fb.control(subtitle?.kind ?? SubtitleKind.subtitles),
    label: fb.control(subtitle?.label ?? '', [
      Validators.maxLength(validatorParams.file.subtitle.label.maxLength),
      textInputValidator()
    ]),
    srclang: fb.control(subtitle?.srclang)
  })

export const authorGroup = (author?: Author) =>
  fb.group({
    author: fb.control(author?.author ?? '', [
      Validators.maxLength(validatorParams.author.author.maxLength),
      textInputValidator()
    ]),
    organization: fb.control(author?.organization)
  })

export const organizationGroup = (organization?: Author) =>
  fb.group({ organization: fb.control(organization?.organization) })

export const externalGroup = (external?: ExternalReference) =>
  fb.group({
    author: fb.control(external?.author ?? [], [Validators.required, textInputValidator()]),
    url: fb.control(external?.url ?? '', [
      Validators.required,
      Validators.pattern(validatorParams.reference.url.pattern),
      Validators.maxLength(validatorParams.reference.url.maxLength)
    ]),
    name: fb.control(external?.name ?? '', [
      Validators.required,
      Validators.maxLength(validatorParams.reference.name.maxLength),
      textInputValidator()
    ])
  })

const list = <T>(items?: T[]) => fb.control(items ?? [])

const framework = (text?: string) =>
  fb.control(text ?? '', [
    Validators.maxLength(validatorParams.educationalFramework.maxLength),
    textInputValidator()
  ])

// The age inputs are text inputs, so the controls hold strings and toMaterial turns them back into numbers.
const ageRange = (params: typeof validatorParams.ageRange.min, age?: number) =>
  fb.control(age?.toString() ?? '', [
    Validators.min(params.min),
    Validators.pattern(params.pattern),
    Validators.maxLength(params.maxLength)
  ])

export const buildMaterialForm = (material: EducationalMaterialForm) =>
  fb.group({
    files: fb.group({
      name: localized(
        [Validators.maxLength(validatorParams.name.maxLength), textInputValidator()],
        material.name
      ),
      fileDetails: fb.array((material.fileDetails ?? []).map(fileDetailGroup)),
      isVersioned: fb.control(material.isVersioned ?? false)
    }),
    basic: fb.group({
      keywords: list(material.keywords),
      authors: fb.array(
        (material.authors ?? []).map((author) =>
          author.author ? authorGroup(author) : organizationGroup(author)
        )
      ),
      learningResourceTypes: list(material.learningResourceTypes),
      educationalRoles: list(material.educationalRoles),
      educationalUses: list(material.educationalUses),
      description: localized(
        [Validators.maxLength(validatorParams.description.maxLength), descriptionValidator()],
        material.description
      ),
      thumbnail: fb.control(material.thumbnail)
    }),
    educational: fb.group({
      educationalLevels: list(material.educationalLevels),
      earlyChildhoodEducationSubjects: list(material.earlyChildhoodEducationSubjects),
      suitsAllEarlyChildhoodSubjects: fb.control(material.suitsAllEarlyChildhoodSubjects ?? false),
      earlyChildhoodEducationObjectives: list(material.earlyChildhoodEducationObjectives),
      earlyChildhoodEducationFramework: framework(material.earlyChildhoodEducationFramework),
      prePrimaryEducationSubjects: list(material.prePrimaryEducationSubjects),
      suitsAllPrePrimarySubjects: fb.control(material.suitsAllPrePrimarySubjects ?? false),
      prePrimaryEducationObjectives: list(material.prePrimaryEducationObjectives),
      prePrimaryEducationFramework: framework(material.prePrimaryEducationFramework),
      basicStudySubjects: list(material.basicStudySubjects),
      suitsAllBasicStudySubjects: fb.control(material.suitsAllBasicStudySubjects ?? false),
      basicStudyObjectives: list(material.basicStudyObjectives),
      basicStudyContents: list(material.basicStudyContents),
      basicStudyFramework: framework(material.basicStudyFramework),
      preparatoryEducationSubjects: list(material.preparatoryEducationSubjects),
      preparatoryEducationObjectives: list(material.preparatoryEducationObjectives),
      currentUpperSecondarySchoolSelected: fb.control(false),
      newUpperSecondarySchoolSelected: fb.control(false),
      upperSecondarySchoolSubjectsOld: list(material.upperSecondarySchoolSubjectsOld),
      upperSecondarySchoolCoursesOld: list(material.upperSecondarySchoolCoursesOld),
      suitsAllUpperSecondarySubjects: fb.control(material.suitsAllUpperSecondarySubjects ?? false),
      upperSecondarySchoolObjectives: list(material.upperSecondarySchoolObjectives),
      upperSecondarySchoolSubjectsNew: list(material.upperSecondarySchoolSubjectsNew),
      upperSecondarySchoolModulesNew: list(material.upperSecondarySchoolModulesNew),
      upperSecondarySchoolObjectivesNew: list(material.upperSecondarySchoolObjectivesNew),
      upperSecondarySchoolContentsNew: list(material.upperSecondarySchoolContentsNew),
      suitsAllUpperSecondarySubjectsNew: fb.control(
        material.suitsAllUpperSecondarySubjectsNew ?? false
      ),
      upperSecondarySchoolFramework: framework(material.upperSecondarySchoolFramework),
      newUpperSecondarySchoolFramework: framework(material.newUpperSecondarySchoolFramework),
      vocationalDegrees: list(material.vocationalDegrees),
      suitsAllVocationalDegrees: fb.control(material.suitsAllVocationalDegrees ?? false),
      vocationalUnits: list(material.vocationalUnits),
      vocationalRequirements: list(material.vocationalRequirements),
      vocationalCommonUnits: list(material.vocationalCommonUnits),
      vocationalEducationFramework: framework(material.vocationalEducationFramework),
      furtherVocationalQualifications: list(material.furtherVocationalQualifications),
      specialistVocationalQualifications: list(material.specialistVocationalQualifications),
      selfMotivatedEducationSubjects: list(material.selfMotivatedEducationSubjects),
      suitsAllSelfMotivatedSubjects: fb.control(material.suitsAllSelfMotivatedSubjects ?? false),
      selfMotivatedEducationObjectives: list(material.selfMotivatedEducationObjectives),
      branchesOfScience: list(material.branchesOfScience),
      suitsAllBranches: fb.control(material.suitsAllBranches ?? false),
      scienceBranchObjectives: list(material.scienceBranchObjectives),
      higherEducationFramework: framework(material.higherEducationFramework)
    }),
    extended: fb.group({
      accessibilityFeatures: list(material.accessibilityFeatures),
      accessibilityHazards: list(material.accessibilityHazards),
      typicalAgeRange: fb.group({
        typicalAgeRangeMin: ageRange(
          validatorParams.ageRange.min,
          material.typicalAgeRange?.typicalAgeRangeMin
        ),
        typicalAgeRangeMax: ageRange(
          validatorParams.ageRange.max,
          material.typicalAgeRange?.typicalAgeRangeMax
        )
      }),
      timeRequired: fb.control(material.timeRequired ?? '', [
        Validators.maxLength(validatorParams.timeRequired.maxLength),
        textInputValidator()
      ]),
      publisher: list(material.publisher),
      expires: fb.control(material.expires ? new Date(material.expires) : undefined),
      prerequisites: list(material.prerequisites)
    }),
    license: fb.group({ license: fb.control(material.license ?? '') }),
    basedOn: fb.group({
      externals: fb.array((material.externals ?? []).map(externalGroup))
    })
  })

const selects = (levels: { key: string }[], keys: string[]): boolean =>
  levels.some((level) => keys.includes(level.key))

// Details of an education level that is no longer selected must not be shown or saved.
export const unselectedLevelDetails = (
  levels: { key: string }[]
): Partial<EducationalMaterialForm> => ({
  ...(!selects(levels, educationalLevelKeys.earlyChildhood) && {
    earlyChildhoodEducationSubjects: [],
    earlyChildhoodEducationObjectives: [],
    suitsAllEarlyChildhoodSubjects: false,
    earlyChildhoodEducationFramework: ''
  }),
  ...(!selects(levels, educationalLevelKeys.prePrimary) && {
    prePrimaryEducationSubjects: [],
    prePrimaryEducationObjectives: [],
    suitsAllPrePrimarySubjects: false,
    prePrimaryEducationFramework: ''
  }),
  ...(!selects(levels, educationalLevelKeys.basicStudy) && {
    basicStudySubjects: [],
    basicStudyObjectives: [],
    basicStudyContents: [],
    suitsAllBasicStudySubjects: false,
    basicStudyFramework: ''
  }),
  ...(!selects(levels, educationalLevelKeys.preparatoryEducation) && {
    preparatoryEducationSubjects: [],
    preparatoryEducationObjectives: []
  }),
  ...(!selects(levels, educationalLevelKeys.upperSecondary) && {
    upperSecondarySchoolSubjectsOld: [],
    upperSecondarySchoolCoursesOld: [],
    upperSecondarySchoolObjectives: [],
    suitsAllUpperSecondarySubjects: false,
    upperSecondarySchoolFramework: '',
    upperSecondarySchoolSubjectsNew: [],
    upperSecondarySchoolModulesNew: [],
    upperSecondarySchoolObjectivesNew: [],
    upperSecondarySchoolContentsNew: [],
    suitsAllUpperSecondarySubjectsNew: false,
    newUpperSecondarySchoolFramework: ''
  }),
  ...(!selects(levels, educationalLevelKeys.vocational) && {
    vocationalDegrees: [],
    furtherVocationalQualifications: [],
    specialistVocationalQualifications: [],
    vocationalUnits: [],
    vocationalRequirements: [],
    vocationalCommonUnits: [],
    suitsAllVocationalDegrees: false,
    vocationalEducationFramework: ''
  }),
  ...(!selects(levels, educationalLevelKeys.selfMotivated) && {
    selfMotivatedEducationSubjects: [],
    selfMotivatedEducationObjectives: [],
    suitsAllSelfMotivatedSubjects: false
  }),
  ...(!selects(levels, educationalLevelKeys.higherEducation) && {
    branchesOfScience: [],
    scienceBranchObjectives: [],
    suitsAllBranches: false,
    higherEducationFramework: ''
  })
})

const toAge = (value: string) => (value === '' ? undefined : Number(value))

export const toMaterial = (
  material: EducationalMaterialForm,
  form: MaterialFormGroup,
  newMaterialForm: boolean
): EducationalMaterialForm => {
  const { files, basic, educational, extended, license, basedOn } = form.getRawValue()
  const {
    currentUpperSecondarySchoolSelected: _current,
    newUpperSecondarySchoolSelected: _new,
    ...educationalDetails
  } = educational
  return {
    ...material,
    ...files,
    ...basic,
    ...educationalDetails,
    ...(newMaterialForm && unselectedLevelDetails(educational.educationalLevels)),
    ...extended,
    typicalAgeRange: {
      typicalAgeRangeMin: toAge(extended.typicalAgeRange.typicalAgeRangeMin),
      typicalAgeRangeMax: toAge(extended.typicalAgeRange.typicalAgeRangeMax)
    },
    ...license,
    ...basedOn
  }
}

// A field shows its errors once the user has edited or left it, or tried to save the tab.
export const shouldShowErrors = (control: AbstractControl, submitted: boolean) =>
  control.invalid && (control.dirty || control.touched || submitted)
