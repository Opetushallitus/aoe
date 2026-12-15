import { MaterialFormGroup } from '../../material-form'
import {
  Component,
  EventEmitter,
  Input,
  OnInit,
  Output,
  ChangeDetectionStrategy
} from '@angular/core'
import { ReactiveFormsModule } from '@angular/forms'
import { Observable, Subscription } from 'rxjs'
import { License } from '@models/koodisto/license'
import { KoodistoService } from '@services/koodisto.service'
import { LangChangeEvent, TranslateService, TranslatePipe } from '@ngx-translate/core'
import { Router } from '@angular/router'
import { Title } from '@angular/platform-browser'
import { FocusRemoverDirective } from '../../../../directives/focus-remover.directive'
import { CollapseDirective } from 'ngx-bootstrap/collapse'
import { AsyncPipe } from '@angular/common'
import { FieldErrorsComponent } from '../../field-errors.component'

@Component({
  selector: 'app-tabs-edit-license',
  templateUrl: './edit-license.component.html',
  styleUrls: ['./edit-license.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ReactiveFormsModule,
    FocusRemoverDirective,
    CollapseDirective,
    AsyncPipe,
    TranslatePipe,
    FieldErrorsComponent
  ]
})
export class EditLicenseComponent implements OnInit {
  @Input() form: MaterialFormGroup['controls']['license']
  @Input() materialId: number
  @Input() tabId: number
  lang: string = this.translate.getCurrentLang()
  submitted: boolean = false
  licenseSubscription: Subscription
  licenses$: Observable<License[]> = this.koodistoService.licenses$
  @Output() abortEdit: EventEmitter<any> = new EventEmitter()

  constructor(
    private koodistoService: KoodistoService,
    private router: Router,
    private titleService: Title,
    private translate: TranslateService
  ) {}

  ngOnInit(): void {
    this.setTitle()

    this.translate.onLangChange.subscribe((event: LangChangeEvent) => {
      this.lang = event.lang

      this.setTitle()

      this.koodistoService.updateLicenses()
    })
  }

  setTitle(): void {
    this.translate
      .get(['common.serviceName', 'titles.editMaterial.main', 'titles.editMaterial.license'])
      .subscribe((translations: { [key: string]: string }) => {
        this.titleService.setTitle(
          `${translations['titles.editMaterial.main']}: ${translations['titles.editMaterial.license']} - ${translations['common.serviceName']}`
        )
      })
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
