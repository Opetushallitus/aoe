import { ChangeDetectionStrategy, Component, Input } from '@angular/core'
import { AbstractControl } from '@angular/forms'
import { TranslatePipe } from '@ngx-translate/core'
import { shouldShowErrors } from './material-form'

@Component({
  selector: 'app-field-errors',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [TranslatePipe],
  template: `
    @if (show) {
      <div class="invalid-feedback d-block" [attr.id]="errorId">
        @if (errors.required || missing) {
          <div>{{ "forms.common.required" | translate }}</div>
        }
        @if (errors.pattern) {
          <div>{{ "forms.common.pattern." + pattern | translate }}</div>
        }
        @if (errors.min) {
          <div>{{ "forms.common.min" | translate }} {{ errors.min.min }}</div>
        }
        @if (errors.invalid) {
          <div>{{ "forms.errors.description.characters" | translate }}</div>
        }
        @if (errors.invalidCharacters) {
          <div>{{ "forms.errors.textInput.characters" | translate }}</div>
        }
        @if (errors.maxlength) {
          <div>{{ "forms.errors.common.maxLength" | translate: { maxLength: errors.maxlength.requiredLength } }}</div>
        }
      </div>
    }
  `
})
export class FieldErrorsComponent {
  @Input({ required: true }) control!: AbstractControl
  @Input({ required: true }) submitted!: boolean
  @Input() errorId?: string
  @Input() pattern?: 'url' | 'numeric'
  // Required by the publish check rather than by a validator.
  @Input() missing = false

  get show() {
    const c = this.control
    return (
      shouldShowErrors(c, this.submitted) ||
      (this.missing && (c.dirty || c.touched || this.submitted))
    )
  }

  get errors() {
    return this.control.errors ?? {}
  }
}
