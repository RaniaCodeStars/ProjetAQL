type Child = Node | string;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Readonly<Record<string, string>> = {},
  ...children: readonly Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);
  return element;
}

/** Writes only on change, so screen readers and layout are left alone. */
export function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}

export function section(title: string, ...children: readonly Child[]): HTMLElement {
  return el('section', {}, el('h2', {}, title), ...children);
}

export function button(id: string, label: string, onClick: () => void, className = ''): HTMLButtonElement {
  const element = el('button', { type: 'button', 'data-testid': id, class: className }, label);
  element.addEventListener('click', onClick);
  return element;
}

export interface Field<T> {
  readonly root: HTMLElement;
  update(value: T, disabled?: boolean): void;
}

export function slider(
  id: string,
  label: string,
  limits: { readonly min: number; readonly max: number; readonly step: number },
  format: (value: number) => string,
  onInput: (value: number) => void,
): Field<number> {
  const input = el('input', {
    type: 'range',
    id,
    'data-testid': id,
    min: String(limits.min),
    max: String(limits.max),
    step: String(limits.step),
  });
  const output = el('output', { for: id });
  input.addEventListener('input', () => {
    onInput(input.valueAsNumber);
  });
  return {
    root: el('div', { class: 'field' }, el('label', { for: id }, label), output, input),
    update(value, disabled = false) {
      const text = String(Math.round(value / limits.step) * limits.step);
      if (input.value !== text) input.value = text;
      input.disabled = disabled;
      setText(output, format(value));
    },
  };
}

export function select<T extends string>(
  id: string,
  label: string,
  options: Readonly<Record<T, string>>,
  onChange: (value: T) => void,
): Field<T> {
  const keys = Object.keys(options) as T[];
  const input = el('select', { id, 'data-testid': id }, ...keys.map((key) => el('option', { value: key }, options[key])));
  input.addEventListener('change', () => {
    const chosen = keys[input.selectedIndex];
    if (chosen !== undefined) onChange(chosen);
  });
  return {
    root: el('div', { class: 'field' }, el('label', { for: id }, label), input),
    update(value, disabled = false) {
      if (input.value !== value) input.value = value;
      input.disabled = disabled;
    },
  };
}

/** A button that stays pressed while its option is on. */
export function toggle(id: string, label: string, onClick: () => void): Field<boolean> {
  const root = button(id, label, onClick, 'toggle');
  return {
    root,
    update(value, disabled = false) {
      root.setAttribute('aria-pressed', String(value));
      root.disabled = disabled;
    },
  };
}
