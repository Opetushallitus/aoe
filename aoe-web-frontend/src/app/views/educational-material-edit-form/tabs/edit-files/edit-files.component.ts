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
  DestroyRef,
  inject
} from '@angular/core'
import { AbstractControl, FormControl, Validators, ReactiveFormsModule } from '@angular/forms'
import { HttpErrorResponse } from '@angular/common/http'
import { Router } from '@angular/router'
import { Title } from '@angular/platform-browser'
import { EMPTY, from, Observable, Subscription } from 'rxjs'
import { LangChangeEvent, TranslateService, TranslatePipe } from '@ngx-translate/core'
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal'
import {
  fileDisplayName,
  textInputValidator,
  validateFilename
} from '../../../../shared/shared.module'
import { MaterialService } from '@services/material.service'
import { KoodistoService } from '@services/koodisto.service'
import { AuthService } from '@services/auth.service'
import { FeatureService } from '@services/feature.service'
import { Language } from '@models/koodisto/language'
import { UploadMessage } from '@models/upload-message'
import { LinkPost } from '@models/link-post'
import { LinkPostResponse } from '@models/link-post-response'
import { AttachmentPostResponse } from '@models/attachment-post-response'
import { mimeTypes } from '@constants/mimetypes'
import { newFileDetailGroup, subtitleGroup } from '../../material-form'
import { validatorParams } from '@constants/validator-params'
import { MAX_UPLOAD_SIZE_BYTES, UPLOAD_TIMEOUT_STATUSES } from '@constants/upload'
import { catchError, mergeAll, tap } from 'rxjs/operators'
import { FocusRemoverDirective } from '../../../../directives/focus-remover.directive'
import { NgClass } from '@angular/common'
import { NgSelectComponent } from '@ng-select/ng-select'
import { AlertComponent } from 'ngx-bootstrap/alert'
import { ProgressbarComponent } from 'ngx-bootstrap/progressbar'
import { TooltipButtonComponent } from '@components/tooltip-button/tooltip-button.component'

const uploadErrorKey = (status?: number): string => {
  if (status === 415) {
    return 'forms.common.uploadEncrypted'
  }
  return UPLOAD_TIMEOUT_STATUSES.includes(status)
    ? 'forms.common.uploadTimeout'
    : 'forms.common.uploadError'
}

@Component({
  selector: 'app-tabs-edit-files',
  templateUrl: './edit-files.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    FieldErrorsComponent,
    ReactiveFormsModule,
    FocusRemoverDirective,
    NgClass,
    NgSelectComponent,
    AlertComponent,
    ProgressbarComponent,
    TranslatePipe,
    TooltipButtonComponent
  ]
})
export class EditFilesComponent implements OnInit, OnDestroy {
  @Input() form: MaterialFormGroup['controls']['files']
  @Input() tabId: number
  private nextTab: number
  @Output() abortEdit: EventEmitter<any> = new EventEmitter()
  @Output() uploadActive: EventEmitter<boolean> = new EventEmitter()

  educationalMaterialID: number
  lang: string = this.translate.getCurrentLang()
  otherLangs: string[]
  translationsModalRef: BsModalRef
  submitted: boolean = false
  showErrors = (control: AbstractControl) => shouldShowErrors(control, this.submitted)
  languageSubscription: Subscription
  languages: Language[]
  replacing = new Set<AbstractControl>()
  completedUploads: number = 0
  completedSubtitleUploads: number = 0
  uploadResponses: UploadMessage[] = []
  newMaterialCount: number = 0
  newSubtitleCount: number = 0
  // Submitting again while uploads are still running used to upload every pending file a
  // second time. The duplicate responses then satisfied completedUploads early, so the
  // step advanced with rows that had never been given their material id.
  uploadInProgress: boolean = false
  pendingUploads: number = 0
  newMaterialForm = false
  createdDraft = false
  saveError = ''
  private destroyed = false

  constructor(
    private materialService: MaterialService,
    private koodistoService: KoodistoService,
    private translate: TranslateService,
    private modalService: BsModalService,
    private router: Router,
    private titleService: Title,
    private authService: AuthService,
    private featureService: FeatureService
  ) {
    inject(DestroyRef).onDestroy(() => (this.destroyed = true))
  }

  ngOnInit(): void {
    this.setTitle()
    this.featureService.newMaterialForm$.subscribe((enabled: boolean): void => {
      this.newMaterialForm = enabled
      if (enabled) {
        this.materialDetailsArray.addValidators(Validators.required)
      }
    })
    this.updateLanguages()
    this.translate.onLangChange.subscribe((event: LangChangeEvent): void => {
      this.lang = event.lang
      this.setTitle()
      this.updateLanguages()
    })
    this.materialService.educationalMaterialID$.subscribe((educationalMaterialID: number): void => {
      this.educationalMaterialID = educationalMaterialID
    })
    this.languageSubscription = this.koodistoService.languages$.subscribe(
      (languages: Language[]): void => {
        this.languages = languages
      }
    )
    this.koodistoService.updateLanguages()
    if (!this.educationalMaterialID && !this.materialDetailsArray.length) {
      this.addMaterial()
    }
  }

  ngOnDestroy(): void {
    this.languageSubscription.unsubscribe()
  }

  setTitle(): void {
    this.translate
      .get(['common.serviceName', 'titles.editMaterial.main', 'titles.editMaterial.files'])
      .subscribe((translations: { [key: string]: string }) => {
        this.titleService.setTitle(
          `${translations['titles.editMaterial.main']}: ${translations['titles.editMaterial.files']} - ${translations['common.serviceName']}`
        )
      })
  }

  get nameCtrl(): FormControl {
    return this.form.get(`name.${this.lang}`) as FormControl
  }

  get names() {
    return this.form.controls.name
  }

  get materialDetailsArray() {
    return this.form.controls.fileDetails
  }

  /**
   * Filters otherLangs array to exclude current language. Sets
   * validators for names.
   */
  updateLanguages(): void {
    // set other than current language to an array
    this.otherLangs = this.translate.getLangs().filter((lang: string) => lang !== this.lang)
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

  isVideo(material: AbstractControl): boolean {
    return mimeTypes.video.includes(material.get('mimeType').value)
  }

  toggleReplace(control: AbstractControl): void {
    if (!this.replacing.delete(control)) {
      this.replacing.add(control)
    }
  }

  /**
   * Adds material to material details array.
   */
  addMaterial(): void {
    // Flag off leaves the language for the user to pick, as before.
    this.materialDetailsArray.push(newFileDetailGroup(this.newMaterialForm ? this.lang : ''))
  }

  /**
   * Adds subtitle to subtitles array.
   * @param i {number} Material index
   */
  addSubtitle(i: number): void {
    const subtitlesArray = this.materialDetailsArray.at(i).controls.subtitles
    subtitlesArray.push(subtitleGroup())
  }

  /**
   * Removes material from composition.
   * @param i {number} Material index
   */
  removeMaterial(i: number): void {
    this.materialDetailsArray.removeAt(i)
    this.form.controls.isVersioned.setValue(true)
    this.form.markAsDirty()
  }

  /**
   * Removes subtitle from composition.
   * @param i {number} Material index
   * @param j {number} Subtitle index
   */
  removeSubtitle(i: number, j: number): void {
    const subtitlesArray = this.materialDetailsArray.at(i).controls.subtitles
    subtitlesArray.removeAt(j)
    this.form.controls.isVersioned.setValue(true)
    this.form.markAsDirty()
  }

  /**
   * Makes sure there are only one default true on each file.
   * @param event
   * @param {number} i
   * @param {number} j
   */
  updateDefaultSubtitle(event: Event, i: number, j: number): void {
    const subtitles = this.materialDetailsArray.at(i).controls.subtitles
    subtitles.controls.forEach((subCtrl: AbstractControl, subIndex: number): void => {
      if (subIndex !== j) {
        subCtrl.get('default').setValue(false)
      }
    })
  }

  onFileChange(event: Event, i: number): void {
    const input = event.target as HTMLInputElement
    if (input.files.length > 0) {
      const file: File = input.files[0]

      const newFileControl = this.materialDetailsArray.at(i).get('newFile')
      if (file.size > MAX_UPLOAD_SIZE_BYTES) {
        input.value = ''
        input.classList.remove('has-file')
        newFileControl.setValue(undefined)
        newFileControl.setErrors({ fileTooLarge: true })
        newFileControl.markAsTouched()
        return
      }

      input.classList.add('has-file')
      this.materialDetailsArray.at(i).get('mimeType').setValue(file.type)
      if (mimeTypes.video.includes(file.type)) {
        this.addSubtitle(i)
      } else {
        const subtitlesArray = this.materialDetailsArray.at(i).controls.subtitles
        subtitlesArray.clear()
      }
      this.materialDetailsArray.at(i).get('newFile').setValue(file)
      const fileName = fileDisplayName(file.name)
      this.materialDetailsArray.at(i).controls.displayName.get(this.lang).setValue(fileName)
      this.form.markAsDirty()
    }
  }

  onSubtitleChange(event: Event, i: number, j: number): void {
    if ((event.target as HTMLInputElement).files.length > 0) {
      const subtitleFile: File = (event.target as HTMLInputElement).files[0]
      const subtitlesArray = this.materialDetailsArray.at(i).controls.subtitles
      subtitlesArray.at(j).get('newSubtitle').setValue(subtitleFile)
      subtitlesArray.at(j).get('kind').setValidators([Validators.required])
      subtitlesArray.at(j).get('kind').updateValueAndValidity()
      subtitlesArray
        .at(j)
        .get('label')
        .setValidators([
          Validators.required,
          Validators.maxLength(validatorParams.file.subtitle.label.maxLength),
          textInputValidator()
        ])
      subtitlesArray.at(j).get('label').updateValueAndValidity()
      subtitlesArray.at(j).get('srclang').setValidators([Validators.required])
      subtitlesArray.at(j).get('srclang').updateValueAndValidity()
      this.form.markAsDirty()
    }
  }

  validateName(): void {
    this.otherLangs.forEach((lang: string): void => {
      this.names.get(lang).removeValidators(Validators.required)
      this.names.get(lang).updateValueAndValidity()
    })
    this.nameCtrl.addValidators(Validators.required)
    this.nameCtrl.updateValueAndValidity()
  }

  validateFiles(): void {
    const kept = this.materialDetailsArray.controls.filter((material: AbstractControl) => {
      const hasValue = (name: string): boolean => {
        const value = material.get(name).value
        return value !== null && value !== undefined && value !== ''
      }
      // A row is kept if it points at something: a stored file or link, an upload
      // waiting to be sent, or an id from an earlier upload. Anything else is an empty
      // slot the user left behind, or a row whose upload never came back with an id —
      // sending those means a null material id, which Postgres rejects as a bigint and
      // which no retry can clear. The previous condition mixed `!== null` and `!== ''`
      // on the same control with ||, so it was always true and never dropped a row.
      return (
        hasValue('id') ||
        hasValue('file') ||
        hasValue('newFile') ||
        hasValue('link') ||
        hasValue('newLink')
      )
    })
    // With nothing to keep, the empty rows stay so the user has somewhere to add a file.
    if (kept.length > 0) {
      this.materialDetailsArray.controls = kept
    }
    this.materialDetailsArray.updateValueAndValidity()
    this.materialDetailsArray.controls.forEach((material: AbstractControl, i: number): void => {
      const languageCtrl = material.get('language')
      const displayNameCtrl = material.get(`displayName.${this.lang}`)
      const priorityCtrl = material.get('priority')
      languageCtrl.setValidators([Validators.required])
      languageCtrl.updateValueAndValidity()
      displayNameCtrl.setValidators([
        Validators.required,
        Validators.maxLength(validatorParams.file.displayName.maxLength),
        textInputValidator()
      ])
      displayNameCtrl.updateValueAndValidity()
      this.otherLangs.forEach((lang: string): void => {
        const other = material.get(`displayName.${lang}`)
        other.removeValidators(Validators.required)
        other.updateValueAndValidity()
      })
      priorityCtrl.setValue(i)
    })
    if (kept.length === 0) {
      this.materialDetailsArray.setErrors({ required: true })
    }
  }

  validateSubtitles(): void {
    this.materialDetailsArray.controls.forEach((material): void => {
      const subtitlesArray = material.controls.subtitles
      if (subtitlesArray.value.length > 0) {
        subtitlesArray.controls.forEach((subtitle: AbstractControl): void => {
          if (!subtitle.get('subtitle').value && !subtitle.get('newSubtitle').value) {
            subtitlesArray.removeAt(
              subtitlesArray.controls.findIndex(
                (subCtrl: AbstractControl): boolean => subCtrl === subtitle
              )
            )
          }
        })
      }
    })
  }

  uploadMaterials(): void {
    const controls = this.materialDetailsArray.controls
    this.pendingUploads = controls.reduce(
      (total: number, control: AbstractControl): number =>
        total + (control.value.newFile ? 1 : 0) + (control.value.newLink ? 1 : 0),
      0
    )
    // Iterating the controls rather than their values keeps a handle on the row itself, so
    // the id from the response lands on the row that was uploaded even if the array is
    // re-patched while the request is in flight.
    from(
      controls.flatMap((control: AbstractControl, i: number): Observable<unknown>[] => [
        ...(control.value.newFile ? [this.fileUpload(control, i)] : []),
        ...(control.value.newLink ? [this.linkPost(control)] : [])
      ])
    )
      .pipe(mergeAll(this.newMaterialForm ? 1 : Infinity))
      .subscribe()
  }

  private fileUpload(control: AbstractControl, i: number): Observable<unknown> {
    const material = control.value
    const payload: FormData = new FormData()
    payload.append('file', material.newFile, validateFilename(material.newFile.name))
    payload.append(
      'fileDetails',
      JSON.stringify({
        displayName: material.displayName,
        language: material.language,
        priority: material.priority
      })
    )
    let completedResponse: UploadMessage
    return this.materialService.uploadFile(payload, this.educationalMaterialID).pipe(
      tap({
        next: (response: UploadMessage): void => {
          this.uploadResponses[i] = response
          if (response.status === 'completed') {
            completedResponse = response
          }
        },
        complete: (): void => {
          this.settleUpload()
          this.completeFileUpload(completedResponse, control, i)
        }
      }),
      catchError((error: HttpErrorResponse): Observable<never> => {
        this.uploadResponses[i] = {
          status: 'error',
          message: this.translate.instant(uploadErrorKey(error?.status))
        }
        console.error(error)
        this.settleUpload()
        return EMPTY
      })
    )
  }

  private linkPost(control: AbstractControl): Observable<unknown> {
    const material = control.value
    const payload: LinkPost = {
      link: material.newLink,
      displayName: material.displayName,
      language: material.language,
      priority: material.priority
    }
    let postResponse: LinkPostResponse
    return this.materialService.postLink(payload, this.educationalMaterialID).pipe(
      tap({
        next: (response: LinkPostResponse): void => {
          postResponse = response
        },
        complete: (): void => {
          this.settleUpload()
          this.completeLinkPost(postResponse, control)
        }
      }),
      catchError((error): Observable<never> => {
        console.error(error)
        this.settleUpload()
        return EMPTY
      })
    )
  }

  uploadSubtitles(): void {
    // Subtitles are uploaded after the files they belong to, so the step stays locked
    // until these have settled too.
    this.uploadInProgress = true
    this.uploadActive.emit(true)
    this.pendingUploads = this.materialDetailsArray.value.reduce(
      (total: number, material): number =>
        total + (material.subtitles ?? []).filter((subtitle) => subtitle.newSubtitle).length,
      0
    )
    this.materialDetailsArray.value.forEach((material, i: number): void => {
      if (material.subtitles.length > 0) {
        material.subtitles.forEach((subtitle, j: number): void => {
          if (subtitle.newSubtitle) {
            const payload = new FormData()
            payload.append(
              'attachment',
              subtitle.newSubtitle,
              validateFilename(subtitle.newSubtitle.name)
            )
            payload.append(
              'attachmentDetails',
              JSON.stringify({
                default: subtitle.default,
                kind: subtitle.kind,
                label: subtitle.label,
                srclang: subtitle.srclang
              })
            )
            let completedSubtitleResponse: AttachmentPostResponse
            this.materialService.uploadSubtitle(String(material.id), payload).subscribe(
              (subtitleResponse: AttachmentPostResponse) =>
                (completedSubtitleResponse = subtitleResponse),
              (err) => {
                console.error(err)
                this.settleUpload()
              },
              () => {
                this.settleUpload()
                this.completeSubtitleUpload(completedSubtitleResponse, i, j, material.id)
              }
            )
          }
        })
      }
    })
  }

  /**
   * Marks one upload as settled. Only once every request from this submit has either
   * completed or failed may the step be submitted again, so a second click cannot
   * re-upload the files that are still in flight.
   */
  settleUpload(): void {
    this.pendingUploads = Math.max(0, this.pendingUploads - 1)
    if (this.pendingUploads === 0) {
      this.uploadInProgress = false
      this.uploadActive.emit(false)
    }
  }

  /**
   * Increases completedUploads by one. If completedUploads is equal to newMaterialCount
   * saves material and redirects user to the next tab.
   * @param response {UploadMessage}
   * @param material {AbstractControl} The row that was uploaded
   * @param i {number} Material index, for the upload progress list
   */
  completeFileUpload(response: UploadMessage, material: AbstractControl, i: number): void {
    // The stream can complete without ever emitting a response. Reading the id off it
    // would throw here, which used to leave the row without an id and no error shown.
    if (!response?.response?.material?.[0]) {
      this.uploadResponses[i] = {
        status: 'error',
        message: this.translate.instant('forms.common.uploadError')
      }
      return
    }
    this.completedUploads = this.completedUploads + 1
    // update material ID
    material.get('id').setValue(+response.response.material[0].id)
    // update material filename
    material.get('file').setValue(response.response.material[0].createFrom)
    material.get('newFile').setValue(undefined)
    if (this.completedUploads === this.newMaterialCount) {
      if (this.newSubtitleCount > 0) {
        this.uploadSubtitles()
      } else {
        this.markVersioned()
        this.redirectToNextTab()
      }
    }
  }

  /**
   * Increases completedUploads by one. If completedUploads is equal to newMaterialCount
   * saves material and redirects user to the next tab.
   * @param response {LinkPostResponse}
   * @param material {AbstractControl} The row the link was saved for
   */
  completeLinkPost(response: LinkPostResponse, material: AbstractControl): void {
    if (!response?.link) {
      return
    }
    this.completedUploads = this.completedUploads + 1
    // update material ID
    material.get('id').setValue(+response.link.id)
    // update material link
    material.get('link').setValue(response.link.link)
    material.get('newLink').setValue('')
    if (this.completedUploads === this.newMaterialCount) {
      if (this.newSubtitleCount > 0) {
        this.uploadSubtitles()
      } else {
        this.markVersioned()
        this.redirectToNextTab()
      }
    }
  }

  /**
   * Increases completedUploads by one. If completedUploads is equal to newMaterialCount
   * saves material and redirects user to the next tab.
   * @param response {AttachmentPostResponse}
   * @param i {number} Material index
   * @param j {number} Subtitle index
   * @param materialId {number} Material ID
   */
  completeSubtitleUpload(
    response: AttachmentPostResponse,
    i: number,
    j: number,
    materialId: number
  ): void {
    this.completedSubtitleUploads = this.completedSubtitleUploads + 1
    const subtitles = this.materialDetailsArray.at(i).controls.subtitles
    // update subtitle ID
    subtitles.at(j).controls.id.setValue(response.id)
    // update material ID
    subtitles.at(j).controls.fileId.setValue(String(materialId))
    // update subtitle filename
    subtitles
      .at(j)
      .get('subtitle')
      .setValue(subtitles.at(j).get('newSubtitle').value.name.toLowerCase())
    subtitles.at(j).controls.newSubtitle.setValue(undefined)
    if (this.completedSubtitleUploads === this.newSubtitleCount) {
      this.markVersioned()
      this.redirectToNextTab()
    }
  }

  /**
   * Calculates the amount of new materials.
   */
  calculateNewMaterialCount(): void {
    this.newMaterialCount = this.materialDetailsArray.controls.filter(
      (material: AbstractControl) =>
        !!material.get('newFile').value || !!material.get('newLink').value
    ).length
  }

  /**
   * Calculates the amount of new subtitles.
   */
  calculateNewSubtitleCount(): void {
    this.newSubtitleCount = 0
    this.materialDetailsArray.controls.forEach((material): void => {
      const subtitles = material.controls.subtitles
      this.newSubtitleCount += subtitles.controls.filter(
        (subtitle): boolean => !!subtitle.controls.newSubtitle.value
      ).length
    })
  }

  /**
   * New uploads make the next save a new version.
   */
  markVersioned(): void {
    if (this.newMaterialCount > 0 || this.newSubtitleCount > 0) {
      this.form.controls.isVersioned.setValue(true)
    }
  }

  /**
   * Redirects user to the next tab.
   */
  redirectToNextTab(): void {
    if (this.destroyed) {
      return
    }
    if (this.createdDraft) {
      this.materialService.createdDraftId = this.educationalMaterialID
      this.form.markAsPristine()
    }
    void this.router.navigate([
      '/muokkaa-oppimateriaalia',
      this.educationalMaterialID,
      this.nextTab
    ])
  }

  /**
   * Runs on submit. If form is valid and dirty, changed material is saved on sessionStorage.
   * If form is valid, redirects user to the next tab.
   */
  onSubmit(nextTab = this.tabId + 1): void {
    // Uploads are still running: the click would re-upload every pending file.
    if (this.uploadInProgress) {
      return
    }
    this.nextTab = nextTab
    this.completedUploads = 0
    this.completedSubtitleUploads = 0
    this.submitted = true

    if (this.authService.hasUserData()) {
      this.validateName()
      this.validateFiles()
      this.validateSubtitles()
      if (this.form.valid && !this.educationalMaterialID) {
        this.createDraft()
      } else if (this.form.valid) {
        if (this.form.dirty) {
          this.calculateNewMaterialCount()
          this.calculateNewSubtitleCount()
          if (this.newMaterialCount > 0) {
            this.uploadInProgress = true
            this.uploadActive.emit(true)
            this.uploadMaterials()
          } else if (this.newSubtitleCount > 0) {
            this.uploadSubtitles()
          } else {
            this.markVersioned()
            this.redirectToNextTab()
          }
        } else {
          this.redirectToNextTab()
        }
      }
    } else {
      this.form.markAsPristine()
      this.router.navigateByUrl('/etusivu').then()
    }
  }

  private createDraft(): void {
    this.uploadInProgress = true
    this.saveError = ''
    this.materialService.createEmptyEducationalMaterial(this.names.getRawValue()).subscribe({
      next: (id: number): void => {
        this.materialService.setEducationalMaterialID(id)
        this.createdDraft = true
        this.uploadInProgress = false
        this.onSubmit(this.nextTab)
      },
      error: (err): void => {
        console.error(err)
        this.uploadInProgress = false
        this.saveError = this.translate.instant('forms.common.saveError')
      }
    })
  }

  /**
   * Emits EventEmitter indicating user wants to abort.
   */
  abort(): void {
    this.abortEdit.emit()
  }
}
