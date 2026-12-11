import { DestroyRef, Directive, ElementRef, Renderer2, inject } from '@angular/core';

// Static icon markup (never user input).
const EYE =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6A17.4 17.4 0 0 0 2 12s3.6 7 10 7a9.9 9.9 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="M3 3l18 18"/></svg>';

/**
 * Adds a show/hide "eye" button to a password input: `<input type="password" appPasswordToggle />`.
 * The input is wrapped in `.pw-field` (styled globally) and the button switches the type.
 */
@Directive({ selector: 'input[appPasswordToggle]' })
export class PasswordToggle {
  constructor() {
    const input = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
    const r = inject(Renderer2);

    const wrapper: HTMLElement = r.createElement('span');
    r.addClass(wrapper, 'pw-field');
    const button: HTMLButtonElement = r.createElement('button');
    r.setAttribute(button, 'type', 'button');
    r.addClass(button, 'pw-eye');

    let visible = false;
    const render = () => {
      r.setAttribute(input, 'type', visible ? 'text' : 'password');
      r.setAttribute(button, 'aria-label', visible ? 'Hide password' : 'Show password');
      r.setAttribute(button, 'aria-pressed', String(visible));
      r.setAttribute(button, 'title', visible ? 'Hide password' : 'Show password');
      button.innerHTML = visible ? EYE_OFF : EYE;
    };

    // Wrap once the input is in the DOM (the constructor runs before it is attached).
    queueMicrotask(() => {
      const parent = input.parentNode;
      if (!parent) return;
      r.insertBefore(parent, wrapper, input);
      r.appendChild(wrapper, input);
      r.appendChild(wrapper, button);
    });

    const unlisten = r.listen(button, 'click', () => {
      visible = !visible;
      render();
      // Keep the cursor in the field so typing can go on.
      input.focus();
      const end = input.value.length;
      input.setSelectionRange?.(end, end);
    });
    render();

    inject(DestroyRef).onDestroy(() => {
      unlisten();
      wrapper.remove();
    });
  }
}
