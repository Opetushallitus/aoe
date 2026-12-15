import { MaterialFormGroup, shouldShowErrors } from '../../material-form'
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
import { AbstractControl, ReactiveFormsModule } from '@angular/forms'
import { Title } from '@angular/platform-browser'
import { Router } from '@angular/router'
import { TranslateService, TranslatePipe } from '@ngx-translate/core'
import { Subscription } from 'rxjs'
import { urls } from '@constants/urls'
import { addCustomItem, addPrerequisites } from '../../../../shared/shared.module'
import { KoodistoService } from '@services/koodisto.service'
import { AccessibilityFeature } from '@models/koodisto/accessibility-feature'
import { AccessibilityHazard } from '@models/koodisto/accessibility-hazard'
import { AlignmentTagDedupeDirective } from '../../../../directives/alignment-tag-dedupe.directive'
import { FocusRemoverDirective } from '../../../../directives/focus-remover.directive'
import { TooltipButtonComponent } from '@components/tooltip-button/tooltip-button.component'
import { NgSelectComponent } from '@ng-select/ng-select'
import { NgClass } from '@angular/common'
import { BsDatepickerInputDirective, BsDatepickerDirective } from 'ngx-bootstrap/datepicker'

@Component({
  selector: 'app-tabs-edit-extended-details',
  templateUrl: './edit-extended-details.component.html',
  styleUrls: ['./edit-extended-details.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    FieldErrorsComponent,
    ReactiveFormsModule,
    AlignmentTagDedupeDirective,
    FocusRemoverDirective,
    TooltipButtonComponent,
    NgSelectComponent,
    NgClass,
    BsDatepickerInputDirective,
    BsDatepickerDirective,
    TranslatePipe
  ]
})
export class EditExtendedDetailsComponent implements OnInit, OnDestroy {
  @Input() form: MaterialFormGroup['controls']['extended']
  @Input() materialId: number
  @Input() tabId: number
  submitted = false
  showErrors = (control: AbstractControl) => shouldShowErrors(control, this.submitted)
  accessibilityFeatureSubscription: Subscription
  accessibilityFeatures: AccessibilityFeature[]
  accessibilityHazardSubscription: Subscription
  accessibilityHazards: AccessibilityHazard[]
  addCustomItem = addCustomItem
  addPrerequisites = addPrerequisites
  @Output() abortEdit = new EventEmitter()
  accessibilityLink: string = `${urls.frontendUrl}/saavutettavuus/`

  constructor(
    private translate: TranslateService,
    private koodistoSvc: KoodistoService,
    private router: Router,
    private titleService: Title
  ) {}

  ngOnInit(): void {
    this.setTitle()

    this.translate.onLangChange.subscribe(() => {
      this.setTitle()

      this.koodistoSvc.updateAccessibilityFeatures()
      this.koodistoSvc.updateAccessibilityHazards()
    })

    // accessibility features
    this.accessibilityFeatureSubscription = this.koodistoSvc.accessibilityFeatures$.subscribe(
      (features: AccessibilityFeature[]) => {
        this.accessibilityFeatures = features
      }
    )
    this.koodistoSvc.updateAccessibilityFeatures()

    // accessibility hazards
    this.accessibilityHazardSubscription = this.koodistoSvc.accessibilityHazards$.subscribe(
      (hazards: AccessibilityHazard[]) => {
        this.accessibilityHazards = hazards
      }
    )
    this.koodistoSvc.updateAccessibilityHazards()
  }

  ngOnDestroy(): void {
    this.accessibilityFeatureSubscription.unsubscribe()
    this.accessibilityHazardSubscription.unsubscribe()
  }

  setTitle(): void {
    this.translate
      .get(['common.serviceName', 'titles.editMaterial.main', 'titles.editMaterial.extended'])
      .subscribe((translations: { [key: string]: string }) => {
        this.titleService.setTitle(
          `${translations['titles.editMaterial.main']}: ${translations['titles.editMaterial.extended']} - ${translations['common.serviceName']}`
        )
      })
  }

  onSubmit(): void {
    this.submitted = true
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
