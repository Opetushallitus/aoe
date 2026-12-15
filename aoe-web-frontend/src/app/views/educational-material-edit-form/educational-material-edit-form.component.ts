import {
  Component,
  HostListener,
  OnDestroy,
  OnInit,
  TemplateRef,
  ViewChild,
  ChangeDetectionStrategy
} from '@angular/core'
import { ActivatedRoute, Params, Router, RouterLinkActive, RouterLink } from '@angular/router'
import { MaterialService } from '@services/material.service'
import { forkJoin, Observable, of, Subscription } from 'rxjs'
import { buildMaterialForm, MaterialFormGroup } from './material-form'
import { catchError, finalize } from 'rxjs/operators'
import { EducationalMaterialForm } from '@models/educational-material-form'
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal'
import { ToastService } from '@services/toast.service'
import { FeatureService } from '@services/feature.service'
import { LangChangeEvent, TranslateService, TranslatePipe } from '@ngx-translate/core'
import { Toast } from '@models/translations/toast'
import { KoodistoService } from '@services/koodisto.service'
import { EditPreviewComponent } from './tabs'
import { FocusRemoverDirective } from '../../directives/focus-remover.directive'
import { EditFilesComponent as EditFilesComponent_1 } from './tabs/edit-files/edit-files.component'
import { EditBasicDetailsComponent as EditBasicDetailsComponent_1 } from './tabs/edit-basic-details/edit-basic-details.component'
import { EditEducationalDetailsComponent as EditEducationalDetailsComponent_1 } from './tabs/edit-educational-details/edit-educational-details.component'
import { EditExtendedDetailsComponent as EditExtendedDetailsComponent_1 } from './tabs/edit-extended-details/edit-extended-details.component'
import { EditLicenseComponent as EditLicenseComponent_1 } from './tabs/edit-license/edit-license.component'
import { EditBasedOnDetailsComponent as EditBasedOnDetailsComponent_1 } from './tabs/edit-based-on-details/edit-based-on-details.component'
import { EditPreviewComponent as EditPreviewComponent_1 } from './tabs/edit-preview/edit-preview.component'
import { NgClass } from '@angular/common'

const emptyMaterialForm = (): EducationalMaterialForm => ({
  name: {},
  fileDetails: [],
  keywords: [],
  authors: [],
  learningResourceTypes: [],
  educationalLevels: [],
  furtherVocationalQualifications: [],
  specialistVocationalQualifications: [],
  license: '',
  versions: []
})

@Component({
  selector: 'app-educational-material-edit-form',
  templateUrl: './educational-material-edit-form.component.html',
  styleUrls: ['./educational-material-edit-form.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    FocusRemoverDirective,
    RouterLinkActive,
    RouterLink,
    EditFilesComponent_1,
    EditBasicDetailsComponent_1,
    EditEducationalDetailsComponent_1,
    EditExtendedDetailsComponent_1,
    EditLicenseComponent_1,
    EditBasedOnDetailsComponent_1,
    EditPreviewComponent_1,
    NgClass,
    TranslatePipe
  ]
})
export class EducationalMaterialEditFormComponent implements OnInit, OnDestroy {
  material: EducationalMaterialForm
  form: MaterialFormGroup
  educationalMaterialID: number
  creating: boolean
  createdInSession: boolean
  tabId: number
  confirmModalRef: BsModalRef
  noPermissionTitle: string
  noPermissionMessage: string
  abortMessage: string
  aborting = false
  uploadActive = false

  subscriptionEducationalMaterialEditForm: Subscription
  subscriptionRoute: Subscription
  subscriptionTranslateAbort: Subscription
  subscriptionTranslatePermission: Subscription
  subscriptionUpdateUploadedFiles: Subscription
  subscriptionLanguageChange: Subscription

  @ViewChild(EditPreviewComponent) previewTab: EditPreviewComponent
  @ViewChild(EditFilesComponent_1) filesTab: EditFilesComponent_1

  constructor(
    private koodistoService: KoodistoService,
    private materialService: MaterialService,
    private modalService: BsModalService,
    private route: ActivatedRoute,
    private router: Router,
    private translate: TranslateService,
    private toastr: ToastService,
    private featureService: FeatureService
  ) {}

  ngOnInit(): void {
    this.koodistoService.updateLicenses().subscribe()
    this.educationalMaterialID = Number(this.route.snapshot.paramMap.get('materialId'))
    this.creating = !this.educationalMaterialID
    this.createdInSession =
      this.creating || this.materialService.createdDraftId === this.educationalMaterialID
    this.materialService.createdDraftId = undefined
    if (this.creating) {
      this.material = emptyMaterialForm()
      this.form = buildMaterialForm(this.material)
    } else {
      this.loadMaterial()
    }
    this.subscriptionTranslatePermission = this.translate
      .get('forms.editEducationalResource.toasts.noPermission')
      .subscribe((translation: Toast): void => {
        this.noPermissionTitle = translation.title
        this.noPermissionMessage = translation.message
      })
    this.subscriptionTranslateAbort = this.translate
      .get('forms.editEducationalResource.abort.text')
      .subscribe((translation: string): void => {
        this.abortMessage = translation
      })
    this.subscriptionRoute = this.route.paramMap.subscribe((params: Params): void => {
      const tabId = +params.get('tabId')
      // The material exists only after the files tab is saved, so a tab click saves it like Seuraava.
      if (this.creating && tabId > 1 && this.filesTab) {
        void this.router.navigate(this.tabLink(1), { replaceUrl: true })
        this.filesTab.onSubmit(tabId)
        return
      }
      this.tabId = tabId
      if (!this.tabId || (this.creating && this.tabId !== 1)) {
        void this.router.navigate(this.tabLink(1))
      }
    })
    this.subscriptionLanguageChange = this.translate.onLangChange.subscribe(
      (event: LangChangeEvent): void => {
        this.koodistoService.updateLicenses(event.lang).subscribe()
      }
    )
  }

  private loadMaterial(): void {
    this.materialService.setEducationalMaterialID(this.educationalMaterialID)
    this.subscriptionUpdateUploadedFiles = this.materialService
      .updateUploadedFiles(this.educationalMaterialID)
      .subscribe({
        error: (err) =>
          console.error(
            `Updating the file information of EMID=${this.educationalMaterialID} failed:`,
            err
          )
      })
    this.subscriptionEducationalMaterialEditForm = this.materialService
      .updateEducationalMaterialEditForm(this.educationalMaterialID)
      .subscribe(
        (educationalMaterialForm: EducationalMaterialForm): void => {
          this.material = educationalMaterialForm
          this.form = buildMaterialForm(educationalMaterialForm)
        },
        (err): void => {
          this.toastr.error(this.noPermissionMessage, this.noPermissionTitle)
          console.error(err)
          void this.router.navigate(['/etusivu'])
        }
      )
  }

  tabLink(tab: number): (string | number)[] {
    return this.creating
      ? ['/lisaa-oppimateriaali', tab]
      : ['/muokkaa-oppimateriaalia', this.educationalMaterialID, tab]
  }

  ngOnDestroy(): void {
    this.materialService.clearEducationalMaterialID()
    this.materialService.clearUploadedFiles()
    this.subscriptionEducationalMaterialEditForm?.unsubscribe()
    this.subscriptionRoute.unsubscribe()
    this.subscriptionTranslateAbort.unsubscribe()
    this.subscriptionTranslatePermission.unsubscribe()
    this.subscriptionUpdateUploadedFiles?.unsubscribe()
    this.subscriptionLanguageChange.unsubscribe()
  }

  /**
   * Shows confirm modal for abort.
   * @param {TemplateRef<any>} template
   */
  openConfirmModal(template: TemplateRef<any>): void {
    this.confirmModalRef = this.modalService.show(template)
  }

  /**
   * Removes edit material from session storage. Redirects user to user materials view.
   */
  abort(): void {
    this.aborting = true
    this.confirmModalRef.hide()
    const leave = (): void => void this.router.navigate(['/omat-oppimateriaalit'])
    this.featureService.newMaterialForm$.subscribe((enabled) => {
      const deletes = this.discards(enabled)
      if (!deletes.length) {
        return leave()
      }
      forkJoin(deletes.map((delete$) => delete$.pipe(catchError(() => of(undefined)))))
        .pipe(finalize(leave))
        .subscribe()
    })
  }

  private discards(enabled: boolean): Observable<unknown>[] {
    const draftId = this.materialService.getEducationalMaterialID()
    if (this.createdInSession) {
      return draftId ? [this.materialService.deleteEducationalMaterial(draftId)] : []
    }
    return enabled ? this.uploadsToDiscard() : []
  }

  private uploadsToDiscard(): Observable<unknown>[] {
    const edited: EducationalMaterialForm['fileDetails'] =
      this.form.controls.files.getRawValue().fileDetails
    const originalFileIds = new Set(this.material.fileDetails.map((file) => Number(file.id)))
    const originalSubtitleIds = new Set(
      this.material.fileDetails
        .flatMap((file) => file.subtitles ?? [])
        .map((subtitle) => Number(subtitle.id))
    )
    return edited.flatMap((file) => [
      ...(file.id && !originalFileIds.has(Number(file.id))
        ? [this.materialService.setMaterialObsoleted(file.id)]
        : []),
      ...(file.subtitles ?? [])
        .filter((subtitle) => subtitle.id && !originalSubtitleIds.has(Number(subtitle.id)))
        .map((subtitle) =>
          this.materialService.setAttachmentObsoleted(
            this.educationalMaterialID,
            Number(subtitle.id)
          )
        )
    ])
  }

  @HostListener('window:beforeunload')
  canDeactivate(): Observable<boolean> | boolean {
    if (this.aborting) {
      return true
    }
    if (this.previewTab?.canDeactivate) {
      return true
    }
    return this.form?.dirty ? confirm(this.abortMessage) : true
  }
}
