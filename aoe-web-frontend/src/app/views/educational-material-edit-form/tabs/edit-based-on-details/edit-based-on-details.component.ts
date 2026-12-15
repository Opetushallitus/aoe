import { MaterialFormGroup, shouldShowErrors } from '../../material-form'
import { FieldErrorsComponent } from '../../field-errors.component'
import {
  Component,
  EventEmitter,
  Input,
  OnInit,
  Output,
  ChangeDetectionStrategy
} from '@angular/core'
import { AbstractControl, ReactiveFormsModule } from '@angular/forms'
import { Router } from '@angular/router'
import { Title } from '@angular/platform-browser'
import { LangChangeEvent, TranslateService, TranslatePipe } from '@ngx-translate/core'
import { NgSelectComponent } from '@ng-select/ng-select'
import { NgClass } from '@angular/common'
import { FocusRemoverDirective } from '../../../../directives/focus-remover.directive'
import { externalGroup } from '../../material-form'

@Component({
  selector: 'app-tabs-edit-based-on-details',
  templateUrl: './edit-based-on-details.component.html',
  styleUrls: ['./edit-based-on-details.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ReactiveFormsModule,
    NgSelectComponent,
    NgClass,
    FocusRemoverDirective,
    TranslatePipe,
    FieldErrorsComponent
  ]
})
export class EditBasedOnDetailsComponent implements OnInit {
  @Input() form: MaterialFormGroup['controls']['basedOn']
  @Input() materialId: number
  @Input() tabId: number
  submitted: boolean = false
  showErrors = (control: AbstractControl) => shouldShowErrors(control, this.submitted)
  @Output() abortEdit: EventEmitter<any> = new EventEmitter()

  constructor(
    private router: Router,
    private translate: TranslateService,
    private titleService: Title
  ) {}

  ngOnInit(): void {
    this.setTitle()

    this.translate.onLangChange.subscribe((_event: LangChangeEvent) => {
      this.setTitle()
    })
  }

  setTitle(): void {
    this.translate
      .get(['common.serviceName', 'titles.editMaterial.main', 'titles.editMaterial.references'])
      .subscribe((translations: { [key: string]: string }) => {
        this.titleService.setTitle(
          `${translations['titles.editMaterial.main']}: ${translations['titles.editMaterial.references']} - ${translations['common.serviceName']}`
        )
      })
  }

  /**
   * Adds external reference to externals array.
   */
  addExternal(): void {
    this.form.controls.externals.push(externalGroup())
  }

  /**
   * Removes external reference at specific index from externals array.
   * @param {number} i
   */
  removeExternal(i: number): void {
    this.form.controls.externals.removeAt(i)
    this.form.markAsDirty()
  }

  /**
   * Removes empty objects from externals array.
   */
  removeEmptyExternals(): void {
    this.form.controls.externals.controls.forEach((ctrl) => {
      const author = ctrl.get('author')
      const url = ctrl.get('url')
      const name = ctrl.get('name')
      if (!author.value && !url.value && !name.value) {
        this.removeExternal(this.form.controls.externals.controls.findIndex((ext) => ext === ctrl))
      }
    })
  }

  onSubmit(): void {
    this.submitted = true
    this.removeEmptyExternals()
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
