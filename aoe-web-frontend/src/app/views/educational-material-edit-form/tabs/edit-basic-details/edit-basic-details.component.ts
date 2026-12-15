import { MaterialFormGroup, shouldShowErrors } from '../../material-form'
import { FieldErrorsComponent } from '../../field-errors.component'
import {
  Component,
  EventEmitter,
  Input,
  OnDestroy,
  OnInit,
  Output,
  TemplateRef,
  ChangeDetectionStrategy,
  inject
} from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { KeyValue, NgClass } from '@angular/common'
import { AbstractControl, ReactiveFormsModule } from '@angular/forms'
import { Router } from '@angular/router'
import { Title } from '@angular/platform-browser'
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal'
import { LangChangeEvent, TranslateService, TranslatePipe } from '@ngx-translate/core'
import { ImageCroppedEvent, ImageCropperComponent } from 'ngx-image-cropper'
import { Subscription } from 'rxjs'
import { addCustomItem } from '../../../../shared/shared.module'
import { LearningResourceType } from '@models/koodisto/learning-resource-type'
import { EducationalRole } from '@models/koodisto/educational-role'
import { EducationalUse } from '@models/koodisto/educational-use'
import { UploadMessage } from '@models/upload-message'
import { KoodistoService } from '@services/koodisto.service'
import { MaterialService } from '@services/material.service'
import { FocusRemoverDirective } from '../../../../directives/focus-remover.directive'
import { ProgressbarComponent } from 'ngx-bootstrap/progressbar'
import { NgSelectComponent } from '@ng-select/ng-select'
import { TooltipButtonComponent } from '@components/tooltip-button/tooltip-button.component'
import { authorGroup, organizationGroup } from '../../material-form'
import { FeatureService } from '@services/feature.service'
import { PublishCheck, publishCheck } from '../../../../shared/publish-check'

@Component({
  selector: 'app-tabs-edit-basic-details',
  templateUrl: './edit-basic-details.component.html',
  styleUrls: ['./edit-basic-details.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    FieldErrorsComponent,
    ReactiveFormsModule,
    FocusRemoverDirective,
    ImageCropperComponent,
    ProgressbarComponent,
    NgClass,
    NgSelectComponent,
    TranslatePipe,
    TooltipButtonComponent
  ]
})
export class EditBasicDetailsComponent implements OnInit, OnDestroy {
  @Input() form: MaterialFormGroup['controls']['basic']
  @Input() materialId: number
  @Input() tabId: number
  lang: string = this.translate.getCurrentLang()
  otherLangs: string[]
  translationsModalRef: BsModalRef
  thumbnailModalRef: BsModalRef
  exampleDescriptionModalRef: BsModalRef
  submitted = false
  showErrors = (control: AbstractControl) => shouldShowErrors(control, this.submitted)
  newMaterialForm = toSignal(inject(FeatureService).newMaterialForm$, { initialValue: false })
  addCustomItem = addCustomItem
  organizationSubscription: Subscription
  organizations: KeyValue<string, string>[]
  keywordSubscription: Subscription
  keywords: KeyValue<string, string>[]
  learningResourceTypeSubscription: Subscription
  learningResourceTypes: LearningResourceType[]
  educationalRoleSubscription: Subscription
  educationalRoles: EducationalRole[]
  educationalUseSubscription: Subscription
  educationalUses: EducationalUse[]
  uploadResponse: UploadMessage = { status: '', message: 0 }
  imageChangedEvent: any = ''
  croppedImage: ImageCroppedEvent
  @Output() abortEdit = new EventEmitter()

  constructor(
    private translate: TranslateService,
    private modalService: BsModalService,
    private koodistoSvc: KoodistoService,
    private router: Router,
    private materialSvc: MaterialService,
    private titleService: Title
  ) {}

  ngOnInit(): void {
    this.setTitle()

    this.updateLanguages()

    this.translate.onLangChange.subscribe((event: LangChangeEvent) => {
      this.lang = event.lang

      this.koodistoSvc.updateOrganizations()
      this.koodistoSvc.updateKeywords()
      this.koodistoSvc.updateLearningResourceTypes()
      this.koodistoSvc.updateEducationalRoles()
      this.koodistoSvc.updateEducationalUses()

      this.setTitle()
      this.updateLanguages()
    })

    // organizations
    this.organizationSubscription = this.koodistoSvc.organizations$.subscribe(
      (organizations: KeyValue<string, string>[]) => {
        this.organizations = organizations
      }
    )
    this.koodistoSvc.updateOrganizations()

    // keywords
    this.keywordSubscription = this.koodistoSvc.keywords$.subscribe(
      (keywords: KeyValue<string, string>[]) => {
        this.keywords = keywords
      }
    )
    this.koodistoSvc.updateKeywords()

    // learning resource types
    this.learningResourceTypeSubscription = this.koodistoSvc.learningResourceTypes$.subscribe(
      (types: LearningResourceType[]) => {
        this.learningResourceTypes = types
      }
    )
    this.koodistoSvc.updateLearningResourceTypes()

    // educational roles
    this.educationalRoleSubscription = this.koodistoSvc.educationalRoles$.subscribe(
      (roles: EducationalRole[]) => {
        this.educationalRoles = roles
      }
    )
    this.koodistoSvc.updateEducationalRoles()

    // educational uses
    this.educationalUseSubscription = this.koodistoSvc.educationalUses$.subscribe(
      (uses: EducationalUse[]) => {
        this.educationalUses = uses
      }
    )
    this.koodistoSvc.updateEducationalUses()
  }

  ngOnDestroy(): void {
    this.organizationSubscription.unsubscribe()
    this.keywordSubscription.unsubscribe()
    this.learningResourceTypeSubscription.unsubscribe()
    this.educationalRoleSubscription.unsubscribe()
    this.educationalUseSubscription.unsubscribe()
  }

  setTitle(): void {
    this.translate
      .get(['common.serviceName', 'titles.editMaterial.main', 'titles.editMaterial.basic'])
      .subscribe((translations: { [key: string]: string }) => {
        this.titleService.setTitle(
          `${translations['titles.editMaterial.main']}: ${translations['titles.editMaterial.basic']} - ${translations['common.serviceName']}`
        )
      })
  }

  /**
   * Filters otherLangs array to exclude current language.
   */
  updateLanguages(): void {
    // set other than current language to an array
    this.otherLangs = this.translate.getLangs().filter((lang: string) => lang !== this.lang)
  }

  get thumbnailSrc(): string {
    return this.form.controls.thumbnail.value
  }

  get missing(): PublishCheck['invalid'] {
    const newForm = this.newMaterialForm()
    return publishCheck(this.form.value, { newForm, legacyUpperSecondary: !newForm }).invalid
  }

  get descriptionCtrl() {
    return this.form.controls.description
  }

  /**
   * Shows modal for uploading thumbnail.
   * @param {TemplateRef<any>} template
   */
  openThumbnailModal(template: TemplateRef<any>): void {
    this.thumbnailModalRef = this.modalService.show(
      template,
      Object.assign({}, { class: 'modal-dialog-centered' })
    )
  }

  imageChange(event: Event): void {
    this.imageChangedEvent = event
  }

  /**
   * Updates croppedImage.
   * @param {ImageCroppedEvent} event
   */
  imageCropped(event: ImageCroppedEvent): void {
    this.croppedImage = event
  }

  /**
   * Uploads image to backend, sets the thumbnail and closes the thumbnail modal.
   */
  uploadImage(): void {
    if (this.croppedImage.base64) {
      this.materialSvc.uploadImage(this.croppedImage.base64, this.materialId).subscribe(
        (res: UploadMessage) => {
          this.uploadResponse = res
          this.form.controls.thumbnail.setValue(this.croppedImage.base64)
          // close modal
          this.thumbnailModalRef.hide()
        },
        (err) => console.error(err)
      )
    }
  }

  /**
   * Shows modal for entering translation values.
   * @param {TemplateRef<any>} template
   */
  openTranslationsModal(template: TemplateRef<any>): void {
    this.translationsModalRef = this.modalService.show(
      template,
      Object.assign({}, { class: 'modal-dialog-centered' })
    )
  }

  /**
   * Adds author to authors array.
   */
  addAuthor(): void {
    this.form.controls.authors.push(authorGroup())
  }

  /**
   * Adds organization author to authors array.
   */
  addOrganization(): void {
    this.form.controls.authors.push(organizationGroup())
  }

  /**
   * Removes author at specific index from authors array.
   * @param {number} i
   */
  removeAuthor(i: number): void {
    this.form.controls.authors.removeAt(i)
    this.form.markAsDirty()
  }

  /**
   * Shows modal for example description.
   * @param {TemplateRef<any>} template
   */
  openExampleDescriptionModal(template: TemplateRef<any>): void {
    this.exampleDescriptionModalRef = this.modalService.show(
      template,
      Object.assign({}, { class: 'modal-dialog-centered modal-lg' })
    )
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
