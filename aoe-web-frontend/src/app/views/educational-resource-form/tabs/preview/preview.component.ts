import {
  Component,
  DestroyRef,
  EventEmitter,
  Input,
  OnInit,
  Output,
  ChangeDetectionStrategy,
  inject
} from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms'
import { Router, RouterLink } from '@angular/router'
import { Title } from '@angular/platform-browser'
import { CdkDragDrop, moveItemInArray, CdkDropList, CdkDrag } from '@angular/cdk/drag-drop'
import { LangChangeEvent, TranslateService, TranslatePipe } from '@ngx-translate/core'
import { Observable, combineLatest } from 'rxjs'

import { storageKeys } from '@constants/storage-keys'
import { getUniqueFrameworks } from '@shared/shared.module'
import { MaterialService } from '@services/material.service'
import { AlignmentObjectExtended } from '@models/alignment-object-extended'
import { UploadedFile } from '@models/uploaded-file'
import { Subtitle } from '@models/subtitle'
import { koodistoSources } from '@constants/koodisto-sources'
import { PublishCheck, publishCheck } from '@shared/publish-check'
import { FeatureService } from '@services/feature.service'
import { PreviewRowComponent } from '../../../../components/preview-row/preview-row.component'
import { FocusRemoverDirective } from '../../../../directives/focus-remover.directive'
import { AsyncPipe, DatePipe } from '@angular/common'

@Component({
  selector: 'app-preview',
  templateUrl: './preview.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    PreviewRowComponent,
    FocusRemoverDirective,
    RouterLink,
    CdkDropList,
    CdkDrag,
    ReactiveFormsModule,
    AsyncPipe,
    DatePipe,
    TranslatePipe
  ]
})
export class PreviewComponent implements OnInit {
  @Input() educationalMaterialID$: Observable<number>
  @Input() uploadedFiles$: Observable<UploadedFile[]>
  @Output() abortEdit: EventEmitter<any> = new EventEmitter()

  lang: string = this.translate.getCurrentLang()
  savedData: any
  canDeactivate: boolean = false
  saveError = ''
  educationalMaterialID: number
  uploadedFiles: UploadedFile[]

  earlyChildhoodEducationSubjects: AlignmentObjectExtended[]
  earlyChildhoodEducationObjectives: AlignmentObjectExtended[]
  earlyChildhoodEducationFramework: string[]
  prePrimaryEducationSubjects: AlignmentObjectExtended[]
  prePrimaryEducationObjectives: AlignmentObjectExtended[]
  prePrimaryEducationFramework: string[]
  basicStudySubjects: AlignmentObjectExtended[]
  basicStudyObjectives: AlignmentObjectExtended[]
  basicStudyContents: AlignmentObjectExtended[]
  basicStudyFramework: string[]
  preparatoryEducationSubjects: AlignmentObjectExtended[]
  preparatoryEducationObjectives: AlignmentObjectExtended[]
  upperSecondarySchoolSubjects: AlignmentObjectExtended[]
  upperSecondarySchoolObjectives: AlignmentObjectExtended[]
  upperSecondarySchoolSubjectsOld: AlignmentObjectExtended[]
  upperSecondarySchoolCoursesOld: AlignmentObjectExtended[]
  upperSecondarySchoolFramework: string[]
  upperSecondarySchoolSubjectsNew: AlignmentObjectExtended[]
  upperSecondarySchoolModulesNew: AlignmentObjectExtended[]
  upperSecondarySchoolObjectivesNew: AlignmentObjectExtended[]
  upperSecondarySchoolContentsNew: AlignmentObjectExtended[]
  newUpperSecondarySchoolFramework: string[]
  vocationalDegrees: AlignmentObjectExtended[]
  vocationalCommonUnits: AlignmentObjectExtended[]
  vocationalUnits: AlignmentObjectExtended[]
  vocationalRequirements: AlignmentObjectExtended[]
  furtherVocationalQualifications: AlignmentObjectExtended[]
  specialistVocationalQualifications: AlignmentObjectExtended[]
  vocationalFramework: string[]
  selfMotivatedEducationSubjects: AlignmentObjectExtended[]
  selfMotivatedEducationObjectives: AlignmentObjectExtended[]
  branchesOfScience: AlignmentObjectExtended[]
  scienceBranchObjectives: AlignmentObjectExtended[]
  higherEducationFramework: string[]
  prerequisites: AlignmentObjectExtended[]
  typicalAgeRange: string

  form: FormGroup
  check: PublishCheck
  private destroyRef = inject(DestroyRef)

  constructor(
    private fb: FormBuilder,
    private router: Router,
    private materialService: MaterialService,
    private translate: TranslateService,
    private titleService: Title,
    private featureService: FeatureService
  ) {}

  ngOnInit(): void {
    this.setTitle()
    this.translate.onLangChange
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event: LangChangeEvent): void => {
        this.lang = event.lang
        this.setTitle()
      })
    this.educationalMaterialID$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((educationalMaterialID: number): void => {
        this.educationalMaterialID = educationalMaterialID
      })
    this.savedData = JSON.parse(sessionStorage.getItem(storageKeys.newERLSKey))
    this.form = this.fb.group({ confirm: this.fb.control(false, [Validators.requiredTrue]) })
    this.earlyChildhoodEducationSubjects = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.earlyChildhoodSubjects
    )

    this.earlyChildhoodEducationObjectives = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.earlyChildhoodObjectives
    )

    this.earlyChildhoodEducationFramework = getUniqueFrameworks(
      this.earlyChildhoodEducationSubjects
    )

    this.prePrimaryEducationSubjects = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.prePrimarySubjects
    )

    this.prePrimaryEducationObjectives = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.prePrimaryObjectives
    )

    this.prePrimaryEducationFramework = getUniqueFrameworks(this.prePrimaryEducationSubjects)

    this.basicStudySubjects = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.basicStudySubjects
    )

    this.basicStudyObjectives = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.basicStudyObjectives
    )

    this.basicStudyContents = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.basicStudyContents
    )

    this.basicStudyFramework = getUniqueFrameworks(this.basicStudySubjects)

    this.preparatoryEducationSubjects = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.preparatoryEducationSubjects
    )

    this.preparatoryEducationObjectives = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.preparatoryEducationObjectives
    )

    this.upperSecondarySchoolSubjects = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.upperSecondarySubjects
    )

    this.upperSecondarySchoolObjectives = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.upperSecondaryObjectives
    )

    this.upperSecondarySchoolSubjectsOld = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.upperSecondarySubjectsOld
    )

    this.upperSecondarySchoolCoursesOld = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.upperSecondaryCoursesOld
    )

    this.upperSecondarySchoolSubjectsNew = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.upperSecondarySubjectsNew
    )

    this.upperSecondarySchoolFramework = getUniqueFrameworks(this.upperSecondarySchoolSubjectsOld)

    this.upperSecondarySchoolModulesNew = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.upperSecondaryModulesNew
    )

    this.upperSecondarySchoolObjectivesNew = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.upperSecondaryObjectivesNew
    )

    this.upperSecondarySchoolContentsNew = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.upperSecondaryContentsNew
    )

    this.newUpperSecondarySchoolFramework = getUniqueFrameworks(
      this.upperSecondarySchoolSubjectsNew
    )

    this.vocationalDegrees = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.vocationalDegrees
    )

    this.vocationalCommonUnits = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.subjectOfCommonUnit
    )

    this.vocationalUnits = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.vocationalUnits
    )

    this.vocationalRequirements = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.vocationalRequirements
    )

    this.furtherVocationalQualifications = this.savedData?.alignmentObjects?.filter(
      (aObject: AlignmentObjectExtended) =>
        aObject.source === koodistoSources.furtherVocationalQualifications
    )

    this.specialistVocationalQualifications = this.savedData?.alignmentObjects?.filter(
      (aObject: AlignmentObjectExtended) =>
        aObject.source === koodistoSources.specialistVocationalQualifications
    )

    this.vocationalFramework = getUniqueFrameworks([
      ...(this.vocationalDegrees || []),
      ...(this.furtherVocationalQualifications || []),
      ...(this.specialistVocationalQualifications || [])
    ])

    this.selfMotivatedEducationSubjects = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.selfMotivatedSubjects
    )

    this.selfMotivatedEducationObjectives = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.selfMotivatedObjectives
    )

    this.branchesOfScience = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.scienceBranches
    )

    this.scienceBranchObjectives = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.scienceBranchObjectives
    )

    this.higherEducationFramework = getUniqueFrameworks(this.branchesOfScience)

    this.prerequisites = this.savedData?.alignmentObjects?.filter(
      (alignmentObject: AlignmentObjectExtended) =>
        alignmentObject.source === koodistoSources.prerequisites
    )

    if (
      this.savedData?.typicalAgeRange?.typicalAgeRangeMin ||
      this.savedData?.typicalAgeRange?.typicalAgeRangeMax
    ) {
      this.typicalAgeRange = `${this.savedData?.typicalAgeRange?.typicalAgeRangeMin ?? ''} - ${
        this.savedData?.typicalAgeRange?.typicalAgeRangeMax ?? ''
      }`
    }

    combineLatest([this.uploadedFiles$, this.featureService.newMaterialForm$])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([uploadedFiles, enabled]): void => {
        this.uploadedFiles = uploadedFiles
        this.check = publishCheck(
          {
            ...this.savedData,
            files: uploadedFiles,
            pendingFiles: this.materialService.pendingFiles,
            basicStudySubjects: this.basicStudySubjects,
            basicStudyObjectives: this.basicStudyObjectives,
            basicStudyContents: this.basicStudyContents,
            upperSecondarySchoolSubjectsNew: this.upperSecondarySchoolSubjectsNew,
            upperSecondarySchoolModulesNew: this.upperSecondarySchoolModulesNew,
            upperSecondarySchoolObjectivesNew: this.upperSecondarySchoolObjectivesNew,
            upperSecondarySchoolContentsNew: this.upperSecondarySchoolContentsNew
          },
          { newForm: enabled, legacyUpperSecondary: false }
        )
      })
  }

  setTitle(): void {
    this.translate
      .get(['common.serviceName', 'titles.addMaterial.main', 'titles.addMaterial.preview'])
      .subscribe((translations: { [key: string]: string }) => {
        this.titleService.setTitle(
          `${translations['titles.addMaterial.main']}: ${translations['titles.addMaterial.preview']} - ${translations['common.serviceName']}`
        )
      })
  }

  drop(event: CdkDragDrop<UploadedFile[]>): void {
    moveItemInArray(
      this.materialService.getUploadedFiles(),
      event.previousIndex,
      event.currentIndex
    )
  }

  onSubmit(): void {
    if (this.check?.ok && this.form.valid) {
      this.canDeactivate = true
      this.saveError = ''
      // New material is always versioned
      this.savedData['isVersioned'] = true
      this.savedData['materials'] = this.uploadedFiles.map(
        (
          uploadedFile: UploadedFile,
          index: number
        ): { attachments: number[]; materialId: number; priority: number } => ({
          materialId: uploadedFile?.id,
          priority: index,
          attachments: uploadedFile?.subtitles?.map((subtitle: Subtitle) => subtitle.id)
        })
      )
      delete this.savedData?.thumbnail
      delete this.savedData?.prerequisites
      this.materialService
        .updateEducationalMaterialMetadata(this.educationalMaterialID, this.savedData)
        .subscribe({
          error: (error): void => {
            console.error('Metadata post request failed in the preview module: ', error)
            this.canDeactivate = false
            this.saveError = this.translate.instant('forms.common.saveError')
          },
          complete: (): void => {
            sessionStorage.removeItem(storageKeys.newERLSKey)
            this.router.navigate(['/materiaali', this.educationalMaterialID]).then((): void => {
              this.materialService.clearEducationalMaterialID()
              this.materialService.clearUploadedFiles()
            })
          }
        })
    }
  }

  previousTab(): void {
    void this.router.navigate(['/lisaa-oppimateriaali', 6])
  }

  /**
   * Emits EventEmitter indicating user wants to abort.
   */
  abort(): void {
    this.abortEdit.emit()
  }
}
