import { MaterialFormGroup, shouldShowErrors, unselectedLevelDetails } from '../../material-form'
import { FieldErrorsComponent } from '../../field-errors.component'
import {
  Component,
  EventEmitter,
  Input,
  OnDestroy,
  OnInit,
  Output,
  ChangeDetectionStrategy
} from '@angular/core'
import { AbstractControl, FormControl, ReactiveFormsModule } from '@angular/forms'
import { Title } from '@angular/platform-browser'
import { TranslateService, TranslatePipe } from '@ngx-translate/core'
import { Router } from '@angular/router'
import { Subscription } from 'rxjs'
import {
  addEarlyChildhoodEducationObjective,
  addEarlyChildhoodEducationSubject,
  addPrePrimaryEducationObjective,
  addPrePrimaryEducationSubject,
  addScienceBranchObjectives,
  addSelfMotivatedEducationObjective,
  addSelfMotivatedEducationSubject,
  addUpperSecondarySchoolObjective,
  addVocationalEducationObjective
} from '@shared/shared.module'
import { KoodistoService } from '@services/koodisto.service'
import { educationalLevelKeys } from '@constants/educational-level-keys'
import { FeatureService } from '@services/feature.service'
import { PublishCheck, publishCheck } from '../../../../shared/publish-check'
import { EducationalLevel } from '@models/koodisto/educational-level'
import { EducationalMaterialForm } from '@models/educational-material-form'
import { AlignmentObjectExtended } from '@models/alignment-object-extended'
import { AlignmentTagDedupeDirective } from '../../../../directives/alignment-tag-dedupe.directive'
import { FocusRemoverDirective } from '../../../../directives/focus-remover.directive'
import {
  NgSelectComponent,
  NgOptgroupTemplateDirective,
  NgOptionTemplateDirective
} from '@ng-select/ng-select'
import { NgClass } from '@angular/common'
import { TooltipButtonComponent } from '@components/tooltip-button/tooltip-button.component'

@Component({
  selector: 'app-tabs-edit-educational-details',
  templateUrl: './edit-educational-details.component.html',
  styleUrls: ['./edit-educational-details.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    FieldErrorsComponent,
    ReactiveFormsModule,
    AlignmentTagDedupeDirective,
    FocusRemoverDirective,
    NgSelectComponent,
    NgOptgroupTemplateDirective,
    NgOptionTemplateDirective,
    NgClass,
    TranslatePipe,
    TooltipButtonComponent
  ]
})
export class EditEducationalDetailsComponent implements OnInit, OnDestroy {
  @Input() form: MaterialFormGroup['controls']['educational']
  @Input() materialId: number
  @Input() tabId: number
  submitted = false
  showErrors = (control: AbstractControl) => shouldShowErrors(control, this.submitted)
  educationalLevelSubscription: Subscription
  educationalLevels: EducationalLevel[]
  basicStudySubjectSubscription: Subscription
  basicStudySubjects: AlignmentObjectExtended[]
  basicStudyObjectiveSubscription: Subscription
  basicStudyObjectives: AlignmentObjectExtended[]
  basicStudyContentSubscription: Subscription
  basicStudyContents: AlignmentObjectExtended[]
  preparatoryEducationSubjectSubscription: Subscription
  preparatorySubjects: AlignmentObjectExtended[]
  preparatoryEducationObjectiveSubscription: Subscription
  preparatoryObjectives: AlignmentObjectExtended[]
  upperSecondarySchoolSubjectOldSubscription: Subscription
  upperSecondarySchoolSubjectsOld: AlignmentObjectExtended[]
  upperSecondarySchoolCourseOldSubscription: Subscription
  upperSecondarySchoolCoursesOld: AlignmentObjectExtended[]
  upperSecondarySchoolSubjectNewSubscription: Subscription
  upperSecondarySchoolSubjectsNew: AlignmentObjectExtended[]
  upperSecondarySchoolModuleNewSubscription: Subscription
  upperSecondarySchoolModulesNew: AlignmentObjectExtended[]
  upperSecondarySchoolObjectiveNewSubscription: Subscription
  upperSecondarySchoolObjectivesNew: AlignmentObjectExtended[]
  upperSecondarySchoolContentNewSubscription: Subscription
  upperSecondarySchoolContentsNew: AlignmentObjectExtended[]
  vocationalDegreeSubscription: Subscription
  vocationalDegrees: AlignmentObjectExtended[]
  vocationalUnitSubscription: Subscription
  vocationalUnits: AlignmentObjectExtended[]
  vocationalCommonUnitSubscription: Subscription
  vocationalCommonUnits: AlignmentObjectExtended[]
  vocationalRequirementSubscription: Subscription
  vocationalRequirements: AlignmentObjectExtended[]
  furtherVocationalQualificationSubscription: Subscription
  furtherVocationalQualifications: AlignmentObjectExtended[]
  specialistVocationalQualificationSubscription: Subscription
  specialistVocationalQualifications: AlignmentObjectExtended[]
  scienceBranchSubscription: Subscription
  scienceBranches: AlignmentObjectExtended[]
  hasEarlyChildhoodEducation = false
  hasPrePrimaryEducation = false
  hasBasicStudies = false
  hasPreparatoryEducation = false
  hasUpperSecondarySchool = false
  newMaterialForm = false
  private savedDetailsRestored = false
  hasUpperSecondarySchoolSubjectsOld = false
  hasUpperSecondarySchoolSubjectsNew = false
  hasUpperSecondarySchoolModulesNew = false
  hasVocationalEducation = false
  hasVocationalUnits = false
  hasSelfMotivatedEducation = false
  hasHigherEducation = false
  addEarlyChildhoodEducationSubject = addEarlyChildhoodEducationSubject
  addEarlyChildhoodEducationObjective = addEarlyChildhoodEducationObjective
  addPrePrimaryEducationSubject = addPrePrimaryEducationSubject
  addPrePrimaryEducationObjective = addPrePrimaryEducationObjective
  addUpperSecondarySchoolObjective = addUpperSecondarySchoolObjective
  addVocationalEducationObjective = addVocationalEducationObjective
  addSelfMotivatedEducationSubject = addSelfMotivatedEducationSubject
  addSelfMotivatedEducationObjective = addSelfMotivatedEducationObjective
  addScienceBranchObjectives = addScienceBranchObjectives
  @Output() abortEdit: EventEmitter<any> = new EventEmitter()

  constructor(
    private translate: TranslateService,
    private koodistoService: KoodistoService,
    private router: Router,
    private titleService: Title,
    private featureService: FeatureService
  ) {}

  ngOnInit(): void {
    this.setTitle()
    this.translate.onLangChange.subscribe(() => {
      this.setTitle()
      this.koodistoService.updateEducationalLevels()
      this.koodistoService.updateBasicStudySubjects()
      this.koodistoService.updatePreparatorySubjects()
      this.koodistoService.updateUpperSecondarySchoolSubjectsOld()
      this.koodistoService.updateUpperSecondarySchoolSubjectsNew()
      this.koodistoService.updateVocationalDegrees()
      this.koodistoService.updateFurtherVocationalQualifications()
      this.koodistoService.updateSpecialistVocationalQualifications()
      this.koodistoService.updateVocationalCommonUnits()
      this.koodistoService.updateScienceBranches()
    })
    this.featureService.newMaterialForm$.subscribe((enabled) => {
      this.newMaterialForm = enabled
      if (enabled) {
        this.form.controls.newUpperSecondarySchoolSelected.setValue(this.hasUpperSecondarySchool)
      }
    })
    // Restore the has* flags and koodisto options for what the material already has; an empty list keeps the defaults.
    const controls = this.form.controls
    this.educationalLevelsChange(controls.educationalLevels.value)
    this.basicStudySubjectsChange(controls.basicStudySubjects.value)
    this.preparatoryEducationSubjectsChange(controls.preparatoryEducationSubjects.value)
    this.upperSecondarySchoolSubjectsOldChange(controls.upperSecondarySchoolSubjectsOld.value)
    this.upperSecondarySchoolSubjectsNewChange(controls.upperSecondarySchoolSubjectsNew.value)
    this.upperSecondarySchoolModulesNewChange(controls.upperSecondarySchoolModulesNew.value)
    this.vocationalDegreesChange()
    this.vocationalUnitsChange(controls.vocationalUnits.value)
    this.savedDetailsRestored = true
    if (
      this.hasUpperSecondarySchoolSubjectsOld ||
      controls.upperSecondarySchoolCoursesOld.value.length > 0
    ) {
      controls.currentUpperSecondarySchoolSelected.setValue(true)
    }
    if (this.hasUpperSecondarySchoolSubjectsNew) {
      controls.newUpperSecondarySchoolSelected.setValue(true)
    }
    // educational levels
    this.educationalLevelSubscription = this.koodistoService.educationalLevels$.subscribe(
      (levels: EducationalLevel[]) => {
        this.educationalLevels = levels
      }
    )
    this.koodistoService.updateEducationalLevels()

    // basic study subjects
    this.basicStudySubjectSubscription = this.koodistoService.basicStudySubjects$.subscribe(
      (subjects: AlignmentObjectExtended[]) => {
        this.basicStudySubjects = subjects
      }
    )
    this.koodistoService.updateBasicStudySubjects()

    // basic study objectives
    this.basicStudyObjectiveSubscription = this.koodistoService.basicStudyObjectives$.subscribe(
      (objectives: AlignmentObjectExtended[]) => {
        this.dropRemovedChoices(
          controls.basicStudyObjectives,
          this.basicStudyObjectives,
          objectives
        )
        this.basicStudyObjectives = objectives
      }
    )

    // basic study contents
    this.basicStudyContentSubscription = this.koodistoService.basicStudyContents$.subscribe(
      (contents: AlignmentObjectExtended[]) => {
        this.dropRemovedChoices(controls.basicStudyContents, this.basicStudyContents, contents)
        this.basicStudyContents = contents
      }
    )

    //preparatory education
    this.preparatoryEducationSubjectSubscription =
      this.koodistoService.preparatorySubjects$.subscribe((subjects: AlignmentObjectExtended[]) => {
        this.preparatorySubjects = subjects
      })
    this.koodistoService.updatePreparatorySubjects()

    this.preparatoryEducationObjectiveSubscription =
      this.koodistoService.preparatoryObjectives$.subscribe(
        (ojective: AlignmentObjectExtended[]) => {
          this.dropRemovedChoices(
            controls.preparatoryEducationObjectives,
            this.preparatoryObjectives,
            ojective
          )
          this.preparatoryObjectives = ojective
        }
      )

    // upper secondary school subjects (old)
    this.upperSecondarySchoolSubjectOldSubscription =
      this.koodistoService.upperSecondarySchoolSubjectsOld$.subscribe(
        (subjects: AlignmentObjectExtended[]) => {
          this.upperSecondarySchoolSubjectsOld = subjects
        }
      )
    this.koodistoService.updateUpperSecondarySchoolSubjectsOld()

    this.upperSecondarySchoolCourseOldSubscription =
      this.koodistoService.upperSecondarySchoolCoursesOld$.subscribe(
        (courses: AlignmentObjectExtended[]) => {
          this.dropRemovedChoices(
            controls.upperSecondarySchoolCoursesOld,
            this.upperSecondarySchoolCoursesOld,
            courses
          )
          this.upperSecondarySchoolCoursesOld = courses
        }
      )

    // upper secondary school subjects (new)
    this.upperSecondarySchoolSubjectNewSubscription =
      this.koodistoService.upperSecondarySchoolSubjectsNew$.subscribe(
        (subjects: AlignmentObjectExtended[]) => {
          this.upperSecondarySchoolSubjectsNew = subjects
        }
      )
    this.koodistoService.updateUpperSecondarySchoolSubjectsNew()

    // upper secondary school modules (new)
    this.upperSecondarySchoolModuleNewSubscription =
      this.koodistoService.upperSecondarySchoolModulesNew$.subscribe(
        (modules: AlignmentObjectExtended[]) => {
          const dropped = this.dropRemovedChoices(
            controls.upperSecondarySchoolModulesNew,
            this.upperSecondarySchoolModulesNew,
            modules
          )
          this.upperSecondarySchoolModulesNew = modules
          if (dropped) {
            this.upperSecondarySchoolModulesNewChange(controls.upperSecondarySchoolModulesNew.value)
          }
        }
      )

    // upper secondary school objectives (new)
    this.upperSecondarySchoolObjectiveNewSubscription =
      this.koodistoService.upperSecondarySchoolObjectivesNew$.subscribe(
        (objectives: AlignmentObjectExtended[]) => {
          this.dropRemovedChoices(
            controls.upperSecondarySchoolObjectivesNew,
            this.upperSecondarySchoolObjectivesNew,
            objectives
          )
          this.upperSecondarySchoolObjectivesNew = objectives
        }
      )

    // upper secondary school contents (new)
    this.upperSecondarySchoolContentNewSubscription =
      this.koodistoService.upperSecondarySchoolContentsNew$.subscribe(
        (contents: AlignmentObjectExtended[]) => {
          this.dropRemovedChoices(
            controls.upperSecondarySchoolContentsNew,
            this.upperSecondarySchoolContentsNew,
            contents
          )
          this.upperSecondarySchoolContentsNew = contents
        }
      )

    // vocational degrees
    this.vocationalDegreeSubscription = this.koodistoService.vocationalDegrees$.subscribe(
      (degrees: AlignmentObjectExtended[]) => {
        this.vocationalDegrees = degrees
      }
    )
    this.koodistoService.updateVocationalDegrees()

    // vocational units
    this.vocationalUnitSubscription = this.koodistoService.vocationalUnits$.subscribe(
      (units: AlignmentObjectExtended[]) => {
        const dropped = this.dropRemovedChoices(
          controls.vocationalUnits,
          this.vocationalUnits,
          units
        )
        this.vocationalUnits = units
        if (dropped) {
          this.vocationalUnitsChange(controls.vocationalUnits.value)
        }
      }
    )

    //common units
    this.vocationalCommonUnitSubscription = this.koodistoService.vocationalCommonUnits$.subscribe(
      (vocationalCommonUnits: AlignmentObjectExtended[]) => {
        this.vocationalCommonUnits = vocationalCommonUnits
      }
    )
    this.koodistoService.updateVocationalCommonUnits()

    // vocational requirements
    this.vocationalRequirementSubscription = this.koodistoService.vocationalRequirements$.subscribe(
      (requirements: AlignmentObjectExtended[]) => {
        this.dropRemovedChoices(
          controls.vocationalRequirements,
          this.vocationalRequirements,
          requirements
        )
        this.vocationalRequirements = requirements
      }
    )

    // further vocational qualifications
    this.furtherVocationalQualificationSubscription =
      this.koodistoService.furtherVocationalQualifications$.subscribe(
        (qualifications: AlignmentObjectExtended[]) => {
          this.furtherVocationalQualifications = qualifications
        }
      )
    this.koodistoService.updateFurtherVocationalQualifications()

    // specialist vocational qualifications
    this.specialistVocationalQualificationSubscription =
      this.koodistoService.specialistVocationalQualifications$.subscribe(
        (qualifications: AlignmentObjectExtended[]) => {
          this.specialistVocationalQualifications = qualifications
        }
      )
    this.koodistoService.updateSpecialistVocationalQualifications()

    // science branches
    this.scienceBranchSubscription = this.koodistoService.scienceBranches$.subscribe(
      (branches: AlignmentObjectExtended[]) => {
        this.scienceBranches = branches
      }
    )
    this.koodistoService.updateScienceBranches()
  }

  ngOnDestroy(): void {
    this.educationalLevelSubscription.unsubscribe()
    this.basicStudySubjectSubscription.unsubscribe()
    this.basicStudyObjectiveSubscription.unsubscribe()
    this.basicStudyContentSubscription.unsubscribe()
    this.preparatoryEducationSubjectSubscription.unsubscribe()
    this.preparatoryEducationObjectiveSubscription.unsubscribe()
    this.upperSecondarySchoolSubjectOldSubscription.unsubscribe()
    this.upperSecondarySchoolCourseOldSubscription.unsubscribe()
    this.upperSecondarySchoolSubjectNewSubscription.unsubscribe()
    this.upperSecondarySchoolModuleNewSubscription.unsubscribe()
    this.upperSecondarySchoolObjectiveNewSubscription.unsubscribe()
    this.upperSecondarySchoolContentNewSubscription.unsubscribe()
    this.vocationalDegreeSubscription.unsubscribe()
    this.vocationalUnitSubscription.unsubscribe()
    this.vocationalCommonUnitSubscription.unsubscribe()
    this.vocationalRequirementSubscription.unsubscribe()
    this.furtherVocationalQualificationSubscription.unsubscribe()
    this.specialistVocationalQualificationSubscription.unsubscribe()
    this.scienceBranchSubscription.unsubscribe()
  }

  setTitle(): void {
    this.translate
      .get(['common.serviceName', 'titles.editMaterial.main', 'titles.editMaterial.education'])
      .subscribe((translations: { [key: string]: string }) => {
        this.titleService.setTitle(
          `${translations['titles.editMaterial.main']}: ${translations['titles.editMaterial.education']} - ${translations['common.serviceName']}`
        )
      })
  }

  get hasBasicStudySubjects(): boolean {
    return this.form.controls.basicStudySubjects.value.length > 0
  }

  get hasPreparatoryEducationSubjects(): boolean {
    return this.form.controls.preparatoryEducationSubjects.value.length > 0
  }

  get hasVocationalDegrees(): boolean {
    const {
      vocationalDegrees,
      furtherVocationalQualifications,
      specialistVocationalQualifications
    } = this.form.controls
    return [
      vocationalDegrees,
      furtherVocationalQualifications,
      specialistVocationalQualifications
    ].some((control) => control.value.length > 0)
  }

  // Opening a saved material runs the same change handlers, and must not clear anything.
  private get clearsDetails(): boolean {
    return this.newMaterialForm && this.savedDetailsRestored
  }

  /**
   * Drops the choices whose option went away when a subject, module, degree or unit was removed.
   * Choices that never were an option, such as free-typed ones, are kept.
   * @returns true if something was dropped
   */
  private dropRemovedChoices(
    control: FormControl<AlignmentObjectExtended[]>,
    previousOptions: AlignmentObjectExtended[] | undefined,
    options: AlignmentObjectExtended[]
  ): boolean {
    if (!this.newMaterialForm || !previousOptions) {
      return false
    }
    // Saved choices have string keys, koodisto options may have numbers.
    const available = new Set(options.map(({ key }) => String(key)))
    const removed = new Set(
      previousOptions.map(({ key }) => String(key)).filter((key) => !available.has(key))
    )
    const kept = control.value.filter(({ key }) => !removed.has(String(key)))
    if (kept.length === control.value.length) {
      return false
    }
    control.setValue(kept)
    return true
  }

  get missing(): PublishCheck['invalid'] {
    return publishCheck(this.form.value, {
      newForm: this.newMaterialForm,
      legacyUpperSecondary: !this.newMaterialForm
    }).invalid
  }

  /**
   * Runs on educational levels change. Sets hasX-type educational level boolean values.
   * With the new form on, clears the details of the levels that are not selected.
   * @param value
   */
  educationalLevelsChange(value: EducationalMaterialForm['educationalLevels']): void {
    this.hasEarlyChildhoodEducation =
      value.filter((e: any) => educationalLevelKeys.earlyChildhood.includes(e.key)).length > 0

    this.hasPrePrimaryEducation =
      value.filter((e: any) => educationalLevelKeys.prePrimary.includes(e.key)).length > 0

    this.hasBasicStudies =
      value.filter((e: any) => educationalLevelKeys.basicStudy.includes(e.key)).length > 0

    this.hasPreparatoryEducation =
      value.filter((e: any) => educationalLevelKeys.preparatoryEducation.includes(e.key)).length > 0

    this.hasUpperSecondarySchool =
      value.filter((e: any) => educationalLevelKeys.upperSecondary.includes(e.key)).length > 0

    if (this.newMaterialForm) {
      this.form.patchValue(unselectedLevelDetails(value))
      this.form.controls.newUpperSecondarySchoolSelected.setValue(this.hasUpperSecondarySchool)
      if (!this.hasUpperSecondarySchool) {
        this.form.controls.currentUpperSecondarySchoolSelected.setValue(false)
        this.upperSecondarySchoolCoursesOld = []
        this.upperSecondarySchoolModulesNew = []
        this.upperSecondarySchoolObjectivesNew = []
        this.upperSecondarySchoolContentsNew = []
      }
    }

    this.hasVocationalEducation =
      value.filter((e: any) => educationalLevelKeys.vocational.includes(e.key)).length > 0

    this.hasSelfMotivatedEducation =
      value.filter((e: any) => educationalLevelKeys.selfMotivated.includes(e.key)).length > 0

    this.hasHigherEducation =
      value.filter((e: any) => educationalLevelKeys.higherEducation.includes(e.key)).length > 0
  }

  /**
   * Runs on basic education subjects change. Updates basic education objectives and contents based on selected subjects.
   * @param value
   */
  basicStudySubjectsChange(value: AlignmentObjectExtended[]): void {
    if (this.hasBasicStudySubjects) {
      const ids = value.map((subject: AlignmentObjectExtended) => subject.key).join(',')

      this.koodistoService.updateBasicStudyObjectives(ids)
      this.koodistoService.updateBasicStudyContents(ids)
    } else if (this.clearsDetails) {
      this.form.patchValue({
        basicStudyObjectives: [],
        basicStudyContents: [],
        basicStudyFramework: ''
      })
    }
  }

  /**
   * Runs on preparatory education subjects change. Updates preparatory education objectives based on selected subjects.
   * @param value
   */
  preparatoryEducationSubjectsChange(value: AlignmentObjectExtended[]): void {
    if (this.hasPreparatoryEducationSubjects) {
      const ids = value.map((degree: AlignmentObjectExtended) => degree.key).join(',')
      this.koodistoService.updatePreparatoryObjectives(ids)
    } else if (this.clearsDetails) {
      this.form.patchValue({ preparatoryEducationObjectives: [] })
    }
  }

  /**
   * Runs on upper secondary school subject (old) change. Sets hasUpperSecondarySchoolSubjectsOld boolean
   * value. Updates upper secondary school courses based on selected subjects.
   * @param value
   */
  upperSecondarySchoolSubjectsOldChange(value: AlignmentObjectExtended[]): void {
    this.hasUpperSecondarySchoolSubjectsOld = value.length > 0

    if (this.hasUpperSecondarySchoolSubjectsOld) {
      const ids = value.map((subject: AlignmentObjectExtended) => subject.key).join(',')

      this.koodistoService.updateUpperSecondarySchoolCoursesOld(ids)
    } else if (this.clearsDetails) {
      this.form.patchValue({ upperSecondarySchoolCoursesOld: [] })
      this.upperSecondarySchoolCoursesOld = []
    }
  }

  /**
   * Runs on upper secondary school subject (new) change. Sets hasUpperSecondarySchoolSubjectsNew boolean
   * value. Updates upper secondary school modules based on selected subjects.
   * @param value
   */
  upperSecondarySchoolSubjectsNewChange(value: AlignmentObjectExtended[]): void {
    this.hasUpperSecondarySchoolSubjectsNew = value.length > 0

    if (this.hasUpperSecondarySchoolSubjectsNew) {
      const ids = value.map((subject: AlignmentObjectExtended) => subject.key).join(',')

      this.koodistoService.updateUpperSecondarySchoolModulesNew(ids)
    } else if (this.clearsDetails) {
      this.form.patchValue({
        upperSecondarySchoolModulesNew: [],
        newUpperSecondarySchoolFramework: ''
      })
      this.upperSecondarySchoolModulesNew = []
      this.upperSecondarySchoolModulesNewChange([])
    }
  }

  /**
   * Runs on upper secondary school modules change. Sets hasUpperSecondarySchoolModulesNew boolean value.
   * Updates upper secondary school objectives and contents based on selected modules.
   * @param value
   */
  upperSecondarySchoolModulesNewChange(value: AlignmentObjectExtended[]): void {
    this.hasUpperSecondarySchoolModulesNew = value.length > 0

    if (this.hasUpperSecondarySchoolModulesNew) {
      const ids = value.map((subject: AlignmentObjectExtended) => subject.key).join(',')

      this.koodistoService.updateUpperSecondarySchoolObjectivesNew(ids)
      this.koodistoService.updateUpperSecondarySchoolContentsNew(ids)
    } else if (this.clearsDetails) {
      this.form.patchValue({
        upperSecondarySchoolObjectivesNew: [],
        upperSecondarySchoolContentsNew: []
      })
      this.upperSecondarySchoolObjectivesNew = []
      this.upperSecondarySchoolContentsNew = []
    }
  }

  /**
   * Runs on vocational education degree change. Updates vocational education units based on selected degrees.
   */
  vocationalDegreesChange(): void {
    const basicDegrees = this.form.controls.vocationalDegrees.value
    const furtherVocationalQualifications = this.form.controls.furtherVocationalQualifications.value
    const specialistVocationalQualifications =
      this.form.controls.specialistVocationalQualifications.value
    const degrees = basicDegrees.concat(
      furtherVocationalQualifications,
      specialistVocationalQualifications
    )

    if (this.hasVocationalDegrees) {
      const ids = degrees.map((degree: AlignmentObjectExtended) => degree.key).join(',')

      this.koodistoService.updateVocationalUnits(ids)
    } else if (this.clearsDetails) {
      this.form.patchValue({ vocationalUnits: [] })
      this.vocationalUnitsChange([])
    }
  }

  /**
   * Runs on vocational education unit change. Sets hasVocationalUnits boolean value. Updates
   * vocational education requirements based on selected units.
   * @param value
   */
  vocationalUnitsChange(value: AlignmentObjectExtended[]): void {
    this.hasVocationalUnits = value.length > 0

    if (this.hasVocationalUnits) {
      const ids = value.map((degree: AlignmentObjectExtended) => degree.key).join(',')

      this.koodistoService.updateVocationalRequirements(ids)
    } else if (this.clearsDetails) {
      this.form.patchValue({ vocationalRequirements: [] })
    }
  }

  onSubmit(): void {
    this.submitted = true
    this.form.markAllAsTouched()

    if (this.form.valid) {
      void this.router.navigate(['/muokkaa-oppimateriaalia', this.materialId, this.tabId + 1])
    }
  }

  /**
   * Emits EventEmitter indicating user wants to abort.
   */
  abort(): void {
    this.abortEdit.emit()
  }

  /**
   * Redirects user to previous tab.
   */
  previous(): void {
    void this.router.navigate(['/muokkaa-oppimateriaalia', this.materialId, this.tabId - 1])
  }
}
