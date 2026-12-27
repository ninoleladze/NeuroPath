import { NgTemplateOutlet } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';
import { ApiError } from '../../shared/api-error';
import { Icon } from '../../shared/icon';
import { normalize, notBlank } from '../../shared/text';
import { AdminFaq, AdminFaqCategory, SaveFaq, SaveFaqCategory } from './faq-editor.models';

/** Limits of the API validators (CreateFaqDtoValidator, SaveFaqCategoryDtoValidator). */
const QUESTION_MAX = 500;
const ANSWER_MAX = 8000;
const CATEGORY_MAX = 100;

type Visibility = 'all' | 'published' | 'hidden';

/** Which form is open: a question (`id` null = new) or a category (`id` null = new). */
type Editing = { kind: 'faq'; id: number | null } | { kind: 'category'; id: number | null };

/**
 * Admin FAQ editor: add, edit, hide, move and delete the questions shown on the Help page,
 * and add or rename their categories. Hidden questions stay here but are left out of /help.
 */
@Component({
  selector: 'app-faq-editor',
  imports: [NgTemplateOutlet, ReactiveFormsModule, RouterLink, ApiError, Icon],
  templateUrl: './faq-editor.html',
  styleUrl: './faq-editor.scss',
})
export class FaqEditor {
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);

  protected readonly questionMax = QUESTION_MAX;
  protected readonly answerMax = ANSWER_MAX;
  protected readonly categoryMax = CATEGORY_MAX;

  protected readonly data = httpResource<AdminFaqCategory[]>(() => this.api.url('/api/faq/admin'));

  protected readonly search = signal('');
  protected readonly visibility = signal<Visibility>('all');

  protected readonly editing = signal<Editing | null>(null);
  protected readonly confirmDelete = signal<number | null>(null);
  protected readonly busy = signal(false);
  protected readonly formError = signal<string | null>(null);
  /** Error from a row action (hide/show, delete), shown on that row. */
  protected readonly rowError = signal<{ id: number; message: string } | null>(null);
  /** Short confirmation read out by screen readers and shown under the header. */
  protected readonly flash = signal<string | null>(null);

  protected readonly faqForm = this.fb.nonNullable.group({
    faqCategoryId: [0, [Validators.required, Validators.min(1)]],
    question: ['', [Validators.required, Validators.maxLength(QUESTION_MAX), notBlank]],
    answer: ['', [Validators.required, Validators.maxLength(ANSWER_MAX), notBlank]],
    displayOrder: [0, [Validators.required, Validators.min(0)]],
    isPublished: [true],
  });

  protected readonly categoryForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(CATEGORY_MAX), notBlank]],
    displayOrder: [0, [Validators.required, Validators.min(0)]],
  });

  protected readonly categories = computed(() =>
    (this.data.hasValue() ? this.data.value() : [])
      .slice()
      .sort((a, b) => a.displayOrder - b.displayOrder || a.id - b.id),
  );

  protected readonly totals = computed(() => {
    const all = this.categories().flatMap((c) => c.faqs);
    const hidden = all.filter((f) => !f.isPublished).length;
    return { all: all.length, published: all.length - hidden, hidden };
  });

  protected readonly filtering = computed(() => !!normalize(this.search()) || this.visibility() !== 'all');

  /** Categories with the questions matching the search words and the visibility chip. */
  protected readonly visible = computed(() => {
    const words = normalize(this.search()).split(' ').filter(Boolean);
    const visibility = this.visibility();
    const filtering = this.filtering();
    return this.categories()
      .map((c) => ({
        ...c,
        total: c.faqs.length,
        hidden: c.faqs.filter((f) => !f.isPublished).length,
        faqs: c.faqs.filter((f) => {
          if (visibility === 'published' && !f.isPublished) return false;
          if (visibility === 'hidden' && f.isPublished) return false;
          const text = normalize(`${f.question} ${f.answer}`);
          return words.every((w) => text.includes(w));
        }),
      }))
      .filter((c) => !filtering || c.faqs.length > 0);
  });

  protected readonly matchCount = computed(() => this.visible().reduce((sum, c) => sum + c.faqs.length, 0));

  protected readonly visibilityFilters = computed(() => {
    const t = this.totals();
    return [
      { value: 'all' as const, label: 'All', count: t.all },
      { value: 'published' as const, label: 'On Help page', count: t.published },
      { value: 'hidden' as const, label: 'Hidden', count: t.hidden },
    ];
  });

  protected clearFilters(): void {
    this.search.set('');
    this.visibility.set('all');
  }

  // ---------- Questions ----------
  protected isEditingFaq(id: number | null): boolean {
    const e = this.editing();
    return e?.kind === 'faq' && e.id === id;
  }

  /** Category the "new question" form was opened from (it shows at the top of that category). */
  private readonly newFaqCategory = signal<number | null>(null);

  protected isAddingTo(categoryId: number): boolean {
    return this.isEditingFaq(null) && this.newFaqCategory() === categoryId;
  }

  protected startNewFaq(category: AdminFaqCategory): void {
    const last = Math.max(0, ...category.faqs.map((f) => f.displayOrder));
    this.faqForm.reset({
      faqCategoryId: category.id,
      question: '',
      answer: '',
      displayOrder: category.faqs.length ? last + 1 : 1,
      isPublished: true,
    });
    this.newFaqCategory.set(category.id);
    this.open({ kind: 'faq', id: null });
    this.focusSoon('faq-question');
  }

  protected startEditFaq(f: AdminFaq): void {
    this.faqForm.reset({
      faqCategoryId: f.faqCategoryId,
      question: f.question,
      answer: f.answer,
      displayOrder: f.displayOrder,
      isPublished: f.isPublished,
    });
    this.open({ kind: 'faq', id: f.id });
    this.focusSoon('faq-question');
  }

  protected async saveFaq(): Promise<void> {
    const e = this.editing();
    if (e?.kind !== 'faq') return;
    if (this.faqForm.invalid) {
      this.faqForm.markAllAsTouched();
      return;
    }
    const v = this.faqForm.getRawValue();
    const body: SaveFaq = {
      faqCategoryId: Number(v.faqCategoryId),
      question: v.question.trim(),
      answer: v.answer.trim(),
      displayOrder: Number(v.displayOrder) || 0,
      isPublished: v.isPublished,
    };
    const ok = await this.submit(async () => {
      if (e.id === null) await this.api.post('/api/faq', body);
      else await this.api.put(`/api/faq/${e.id}`, body);
    });
    if (!ok) return;
    const where = this.categories().find((c) => c.id === body.faqCategoryId)?.name ?? 'the list';
    this.flash.set(
      e.id === null
        ? `Question added to ${where}${body.isPublished ? '' : ' (hidden)'}.`
        : `Question saved${body.isPublished ? '' : ' (hidden from the Help page)'}.`,
    );
  }

  protected async toggleVisibility(f: AdminFaq): Promise<void> {
    const body: SaveFaq = {
      faqCategoryId: f.faqCategoryId,
      question: f.question,
      answer: f.answer,
      displayOrder: f.displayOrder,
      isPublished: !f.isPublished,
    };
    const ok = await this.rowAction(f.id, () => this.api.put(`/api/faq/${f.id}`, body));
    if (ok) this.flash.set(body.isPublished ? `“${f.question}” is on the Help page again.` : `“${f.question}” is hidden from the Help page.`);
  }

  protected async deleteFaq(f: AdminFaq): Promise<void> {
    const ok = await this.rowAction(f.id, () => this.api.delete(`/api/faq/${f.id}`));
    if (ok) {
      this.confirmDelete.set(null);
      if (this.isEditingFaq(f.id)) this.editing.set(null);
      this.flash.set(`“${f.question}” was deleted.`);
    }
  }

  // ---------- Categories ----------
  protected isEditingCategory(id: number | null): boolean {
    const e = this.editing();
    return e?.kind === 'category' && e.id === id;
  }

  protected startNewCategory(): void {
    const last = Math.max(0, ...this.categories().map((c) => c.displayOrder));
    this.categoryForm.reset({ name: '', displayOrder: last + 1 });
    this.open({ kind: 'category', id: null });
    this.focusSoon('category-name-new');
  }

  protected startEditCategory(c: AdminFaqCategory): void {
    this.categoryForm.reset({ name: c.name, displayOrder: c.displayOrder });
    this.open({ kind: 'category', id: c.id });
    this.focusSoon(`category-name-${c.id}`);
  }

  protected async saveCategory(): Promise<void> {
    const e = this.editing();
    if (e?.kind !== 'category') return;
    if (this.categoryForm.invalid) {
      this.categoryForm.markAllAsTouched();
      return;
    }
    const v = this.categoryForm.getRawValue();
    const body: SaveFaqCategory = { name: v.name.trim(), displayOrder: Number(v.displayOrder) || 0 };
    const ok = await this.submit(async () => {
      if (e.id === null) await this.api.post('/api/faq/categories', body);
      else await this.api.put(`/api/faq/categories/${e.id}`, body);
    });
    if (ok) this.flash.set(e.id === null ? `Category “${body.name}” added. Add a question so it shows on the Help page.` : `Category “${body.name}” saved.`);
  }

  // ---------- Shared ----------
  protected cancel(): void {
    this.editing.set(null);
    this.formError.set(null);
  }

  protected showError(control: string, form: 'faq' | 'category' = 'faq'): boolean {
    const c = form === 'faq' ? this.faqForm.get(control) : this.categoryForm.get(control);
    return !!c && c.invalid && c.touched;
  }

  protected length(control: 'question' | 'answer'): number {
    return this.faqForm.controls[control].value.length;
  }

  private open(editing: Editing): void {
    this.editing.set(editing);
    this.confirmDelete.set(null);
    this.formError.set(null);
    this.rowError.set(null);
    this.flash.set(null);
  }

  /** Saves the open form; on success closes it and reloads the list. */
  private async submit(action: () => Promise<void>): Promise<boolean> {
    this.busy.set(true);
    this.formError.set(null);
    this.flash.set(null);
    try {
      await action();
      this.editing.set(null);
      this.data.reload();
      return true;
    } catch (e) {
      this.formError.set(errorMessage(e));
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  private async rowAction(id: number, action: () => Promise<unknown>): Promise<boolean> {
    this.busy.set(true);
    this.rowError.set(null);
    this.flash.set(null);
    try {
      await action();
      this.data.reload();
      return true;
    } catch (e) {
      this.rowError.set({ id, message: errorMessage(e) });
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  protected errorFor(id: number): string | null {
    const e = this.rowError();
    return e?.id === id ? e.message : null;
  }

  private focusSoon(id: string): void {
    setTimeout(() => document.getElementById(id)?.focus(), 0);
  }
}
