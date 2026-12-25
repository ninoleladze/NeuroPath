import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { errorMessage } from '../../core/errors';
import { Team, TeamForm as TeamFormValue } from '../../core/models';
import { notBlankTeamName } from './teams.shared';

// Same limits as CreateTeamDtoValidator on the API.
export const NAME_MIN = 3;
export const NAME_MAX = 100;
export const DESCRIPTION_MAX = 500;
export const MEMBERS_MIN = 2;
export const MEMBERS_MAX = 50;

/** Create / edit form for a team. The parent does the API call in `save` and the form shows its error. */
@Component({
  selector: 'app-team-form',
  imports: [ReactiveFormsModule],
  template: `
    <form class="form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <div class="field">
        <label [for]="idPrefix() + '-name'">Team name</label>
        <input [id]="idPrefix() + '-name'" class="input" formControlName="name" autocomplete="off" [maxlength]="nameMax" />
        @if (form.controls.name.touched && form.controls.name.invalid) {
          <span class="error" role="alert">Use {{ nameMin }}–{{ nameMax }} characters.</span>
        }
      </div>

      <div class="field">
        <label [for]="idPrefix() + '-description'">What is the team about? <span class="muted">(optional)</span></label>
        <textarea [id]="idPrefix() + '-description'" class="input" rows="3" formControlName="description" [maxlength]="descriptionMax"
          placeholder="e.g. We play one memory game every morning before work."></textarea>
        @if (form.controls.description.value.length > descriptionMax - 60) {
          <span class="hint mono">{{ form.controls.description.value.length }} / {{ descriptionMax }}</span>
        }
      </div>

      <div class="field size">
        <label [for]="idPrefix() + '-max'">Team size</label>
        <input [id]="idPrefix() + '-max'" class="input" type="number" inputmode="numeric" formControlName="maxMembers" [min]="minMembers()" [max]="membersMax" />
        @if (form.controls.maxMembers.invalid) {
          <span class="error" role="alert">Choose between {{ minMembers() }} and {{ membersMax }} members.</span>
        } @else {
          <span class="hint">Between {{ minMembers() }} and {{ membersMax }} people, you included.</span>
        }
      </div>

      @if (error(); as e) {
        <div class="alert alert-error" role="alert">{{ e }}</div>
      }

      <div class="row">
        <button type="submit" class="btn btn-primary" [disabled]="saving()">{{ saving() ? 'Saving…' : submitLabel() }}</button>
        <button type="button" class="btn btn-ghost" [disabled]="saving()" (click)="cancelled.emit()">Cancel</button>
      </div>
    </form>
  `,
  styles: `
    .size .input { max-width: 140px; }
  `,
})
export class TeamForm implements OnInit {
  private readonly fb = inject(FormBuilder);

  /** The team being edited; leave out to create a new one. */
  readonly team = input<Team | null>(null);
  readonly submitLabel = input('Create team');
  readonly idPrefix = input('team');
  /** Called with the form value; reject to show the error in the form. */
  readonly save = input.required<(value: TeamFormValue) => Promise<unknown>>();
  readonly cancelled = output<void>();

  protected readonly nameMin = NAME_MIN;
  protected readonly nameMax = NAME_MAX;
  protected readonly descriptionMax = DESCRIPTION_MAX;
  protected readonly membersMax = MEMBERS_MAX;

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(NAME_MIN), Validators.maxLength(NAME_MAX), notBlankTeamName]],
    description: ['', [Validators.maxLength(DESCRIPTION_MAX)]],
    maxMembers: [10, [Validators.required, Validators.min(MEMBERS_MIN), Validators.max(MEMBERS_MAX)]],
  });

  /** A team can't be made smaller than it already is. */
  protected minMembers(): number {
    return Math.max(MEMBERS_MIN, this.team()?.memberCount ?? 0);
  }

  ngOnInit(): void {
    const team = this.team();
    if (team) {
      this.form.setValue({ name: team.name, description: team.description ?? '', maxMembers: team.maxMembers });
    }
    this.form.controls.maxMembers.addValidators(Validators.min(this.minMembers()));
    this.form.controls.maxMembers.updateValueAndValidity();
  }

  protected async submit(): Promise<void> {
    if (this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { name, description, maxMembers } = this.form.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.save()({ name: name.trim(), description: description.trim() || null, maxMembers: Number(maxMembers) });
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.saving.set(false);
    }
  }
}
