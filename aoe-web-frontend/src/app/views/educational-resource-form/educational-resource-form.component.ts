import {
  Component,
  HostListener,
  OnDestroy,
  OnInit,
  TemplateRef,
  ViewChild,
  ChangeDetectionStrategy
} from '@angular/core'
import { ActivatedRoute, Params, Router, RouterLink, RouterLinkActive } from '@angular/router'
import { Observable, Subscription } from 'rxjs'
import { finalize } from 'rxjs/operators'
import { storageKeys } from '@constants/storage-keys'
import {
  BasedOnDetailsComponent,
  BasicDetailsComponent,
  EducationalDetailsComponent,
  ExtendedDetailsComponent,
  FilesComponent,
  LicenseComponent,
  PreviewComponent
} from './tabs'
import { LangChangeEvent, TranslateService, TranslatePipe } from '@ngx-translate/core'
import { MaterialService } from '@services/material.service'
import { FeatureService } from '@services/feature.service'
import { BsModalRef, BsModalService } from 'ngx-bootstrap/modal'
import { UploadedFile } from '@models/uploaded-file'
import { KoodistoService } from '@services/koodisto.service'
import { NgClass } from '@angular/common'
import { FocusRemoverDirective } from '../../directives/focus-remover.directive'
import { FilesComponent as FilesComponent_1 } from './tabs/files/files.component'
import { BasicDetailsComponent as BasicDetailsComponent_1 } from './tabs/basic-details/basic-details.component'
import { EducationalDetailsComponent as EducationalDetailsComponent_1 } from './tabs/educational-details/educational-details.component'
import { ExtendedDetailsComponent as ExtendedDetailsComponent_1 } from './tabs/extended-details/extended-details.component'
import { LicenseComponent as LicenseComponent_1 } from './tabs/license/license.component'
import { BasedOnDetailsComponent as BasedOnDetailsComponent_1 } from './tabs/based-on-details/based-on-details.component'
import { PreviewComponent as PreviewComponent_1 } from './tabs/preview/preview.component'

@Component({
  selector: 'app-educational-resource-form',
  templateUrl: './educational-resource-form.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    NgClass,
    FocusRemoverDirective,
    RouterLink,
    RouterLinkActive,
    FilesComponent_1,
    BasicDetailsComponent_1,
    EducationalDetailsComponent_1,
    ExtendedDetailsComponent_1,
    LicenseComponent_1,
    BasedOnDetailsComponent_1,
    PreviewComponent_1,
    TranslatePipe
  ]
})
export class EducationalResourceFormComponent implements OnInit, OnDestroy {
  tabId: number
  abortMessage: string
  confirmModalRef: BsModalRef
  uploadActive: boolean = false
  aborting = false

  educationalMaterialID$: Observable<number> = this.materialService.educationalMaterialID$
  uploadedFiles$: Observable<UploadedFile[]> = this.materialService.uploadedFiles$

  @ViewChild(FilesComponent) filesTab: FilesComponent
  @ViewChild(BasicDetailsComponent) basicTab: BasicDetailsComponent
  @ViewChild(EducationalDetailsComponent) educationalTab: EducationalDetailsComponent
  @ViewChild(ExtendedDetailsComponent) extendedTab: ExtendedDetailsComponent
  @ViewChild(LicenseComponent) licenseTab: LicenseComponent
  @ViewChild(BasedOnDetailsComponent) referencesTab: BasedOnDetailsComponent
  @ViewChild(PreviewComponent) previewTab: PreviewComponent

  constructor(
    private koodistoService: KoodistoService,
    private materialService: MaterialService,
    private modalService: BsModalService,
    private route: ActivatedRoute,
    private router: Router,
    private translate: TranslateService,
    private featureService: FeatureService
  ) {}

  subscriptionRoute: Subscription
  subscriptionLanguageChange: Subscription
  subscriptionTranslate: Subscription

  ngOnInit(): void {
    this.koodistoService.updateLicenses().subscribe()
    this.subscriptionRoute = this.route.params.subscribe((params: Params): void => {
      this.tabId = params['tabId'] ? +params['tabId'] : 1
      if (!params['tabId']) {
        void this.router.navigate(['/lisaa-oppimateriaali', 1])
      }
    })
    this.subscriptionTranslate = this.translate
      .get('forms.editEducationalResource.abort.text')
      .subscribe((translation: string): void => {
        this.abortMessage = translation
      })
    this.subscriptionLanguageChange = this.translate.onLangChange.subscribe(
      (event: LangChangeEvent): void => {
        this.koodistoService.updateLicenses(event.lang).subscribe()
      }
    )
  }

  ngOnDestroy(): void {
    this.subscriptionRoute.unsubscribe()
    this.subscriptionLanguageChange.unsubscribe()
    this.subscriptionTranslate.unsubscribe()
    sessionStorage.removeItem(storageKeys.newERLSKey)
    this.materialService.clearEducationalMaterialID()
    this.materialService.pendingFiles = undefined
  }

  @HostListener('window:beforeunload')
  canDeactivate(): Observable<boolean> | boolean {
    if (this.aborting) {
      return true
    }
    if (
      this.filesTab?.form.dirty ||
      this.basicTab?.form.dirty ||
      this.educationalTab?.form.dirty ||
      this.extendedTab?.form.dirty ||
      this.licenseTab?.form.dirty ||
      this.referencesTab?.form.dirty
    ) {
      return confirm(this.abortMessage)
    }
    if (this.previewTab?.canDeactivate) {
      return true
    }
    return this.materialService.getEducationalMaterialID() ? confirm(this.abortMessage) : true
  }

  setUploadActive(uploadActive: boolean): void {
    this.uploadActive = uploadActive
  }

  updateEducationalMaterialID(educationalMaterialID: number): void {
    this.materialService.setEducationalMaterialID(educationalMaterialID)
  }

  /**
   * Shows confirm modal for abort.
   * @param message
   * @param {TemplateRef<any>} template
   */
  openConfirmModal(message: boolean, template: TemplateRef<any>): void {
    this.confirmModalRef = this.modalService.show(template)
  }

  /**
   * Removes edit material from session storage. Redirects user to user materials view.
   */
  abort(): void {
    this.aborting = true
    this.confirmModalRef.hide()
    const draftID = this.materialService.getEducationalMaterialID()
    this.materialService.clearEducationalMaterialEditForm()
    this.materialService.clearEducationalMaterialID()
    this.materialService.clearUploadedFiles()
    this.materialService.clearUploadResponses()
    this.materialService.pendingFiles = undefined
    const leave = (): void => void this.router.navigate(['/omat-oppimateriaalit'])
    this.featureService.newMaterialForm$.subscribe((enabled) => {
      if (!enabled || !draftID) {
        return leave()
      }
      this.materialService
        .deleteEducationalMaterial(draftID)
        .pipe(finalize(leave))
        .subscribe({
          error: (err) => console.error(`Deleting the draft EMID=${draftID} failed:`, err)
        })
    })
  }
}
