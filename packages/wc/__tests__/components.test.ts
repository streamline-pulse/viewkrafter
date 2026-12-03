import { beforeAll, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import type { DataSource, ModelMeta, QueryDescriptor, Row } from '@streamline-pulse/viewkrafter-core';

const tick = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));

const meta: ModelMeta = {
  model: 'shop.product',
  label: { fr: 'Produit' },
  fields: [
    { name: 'id', type: 'integer', readonly: true },
    { name: 'name', type: 'text', label: { fr: 'Nom' }, required: true },
    { name: 'price', type: 'money', label: { fr: 'Prix' } },
    { name: 'status', type: 'enum', options: ['draft', 'live'] },
  ],
  permissions: { read: true, update: true },
};

class Memory implements DataSource {
  rows: Row[] = [
    { id: 1, name: 'Lampe', price: 12, status: 'live' },
    { id: 2, name: 'Table', price: 80, status: 'draft' },
    { id: 3, name: 'Chaise', price: 30, status: 'live' },
  ];
  queries: QueryDescriptor[] = [];

  async meta() {
    return meta;
  }

  async query(q: QueryDescriptor) {
    this.queries.push(q);
    if (q.select?.[0] === 'count(*) as n') return { items: [{ n: this.rows.length }] };
    if (q.group_by) {
      const summed = /^sum\((\w+)\) as n$/.exec(q.select?.[1] ?? '')?.[1];
      const counts = new Map<unknown, number>();
      for (const r of this.rows)
        counts.set(r[q.group_by[0]], (counts.get(r[q.group_by[0]]) ?? 0) + (summed ? Number(r[summed]) : 1));
      return { items: [...counts].map(([value, n]) => ({ [q.group_by![0]]: value, n })) };
    }
    const start = q.offset ?? 0;
    return { items: this.rows.slice(start, start + (q.limit ?? 50)) };
  }

  async update(_model: string, id: unknown, values: Row) {
    const row = this.rows.find((r) => r.id === id)!;
    Object.assign(row, values);
  }
}

type Vk = HTMLElement & Record<string, unknown>;

function mount(tag: string, props: Record<string, unknown>): Vk {
  const el = document.createElement(tag) as Vk;
  Object.assign(el, props);
  document.body.appendChild(el);
  return el;
}

beforeAll(async () => {
  const window = new Window({ url: 'http://localhost/' });
  for (const key of [
    'document',
    'HTMLElement',
    'Element',
    'Node',
    'customElements',
    'CustomEvent',
    'Event',
    'MutationObserver',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'getComputedStyle',
    'navigator',
    'location',
    'CSSStyleSheet',
    'ShadowRoot',
    'DocumentFragment',
    'KeyboardEvent',
    'MouseEvent',
  ]) {
    const value = (window as unknown as Record<string, unknown>)[key];
    if (value !== undefined) (globalThis as Record<string, unknown>)[key] = value;
  }
  (globalThis as Record<string, unknown>).window = window;

  class FakeRenderer extends window.HTMLElement {
    spec: unknown;
    data: unknown;
    showSubmit = false;
  }
  window.customElements.define('fk-form-render', FakeRenderer as unknown as CustomElementConstructor);

  for (const name of ['vk-list', 'vk-kanban', 'vk-dashboard', 'vk-form', 'vk-page', 'vk-dashboard-builder']) {
    (await import(`../dist/components/${name}.js`)).defineCustomElement();
  }
});

describe('vk-list', () => {
  test('a page of the data source, in the spec columns, opened by a click', async () => {
    const source = new Memory();
    const list = mount('vk-list', {
      source,
      spec: { model: 'shop.product', columns: [{ field: 'name' }, { field: 'price' }], pagination: { size: 2 } },
      openable: true,
      locale: 'fr',
    });
    await tick();
    expect([...list.querySelectorAll('th')].map((th) => th.textContent)).toEqual(['Nom', 'Prix']);
    expect(list.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(source.queries[0]).toMatchObject({ source: 'shop.product', limit: 2 });

    let opened: Row | undefined;
    list.addEventListener('vkOpen', (e) => (opened = (e as CustomEvent<Row>).detail));
    (list.querySelector('tbody tr') as HTMLElement).click();
    expect(opened?.name).toBe('Lampe');

    const next = [...list.querySelectorAll('.vk-pager button')][1] as HTMLButtonElement;
    next.click();
    await tick();
    expect(source.queries.at(-1)?.offset).toBe(2);
    expect(list.querySelector('tbody td')?.textContent).toBe('Chaise');
    list.remove();
  });

  test('given rows, no query', async () => {
    const list = mount('vk-list', { meta, rows: [] });
    await tick();
    expect(list.querySelector('.vk-empty')?.textContent).toBe('Aucun enregistrement.');
    list.remove();
  });
});

describe('vk-kanban', () => {
  test('one column per choice; a drop saves through the data source', async () => {
    const source = new Memory();
    const board = mount('vk-kanban', {
      source,
      spec: { model: 'shop.product', group_by: 'status', card: { title: 'name', subtitle: 'price' } },
    });
    await tick();
    const columns = [...board.querySelectorAll('[data-column]')].map((c) => c.getAttribute('data-column'));
    expect(columns).toEqual(['draft', 'live']);
    expect(board.querySelector('[data-column="live"] .vk-badge')?.textContent).toBe('2');

    const moves: unknown[] = [];
    board.addEventListener('vkMove', (e) => moves.push((e as CustomEvent).detail.value));
    board.querySelector('[data-card="1"]')!.dispatchEvent(new Event('dragstart', { bubbles: true }));
    await tick(10);
    board.querySelector('[data-column="draft"]')!.dispatchEvent(new Event('drop', { bubbles: true }));
    await tick();
    expect(moves).toEqual(['draft']);
    expect(source.rows[0].status).toBe('draft');
    expect(board.querySelector('[data-column="draft"] .vk-badge')?.textContent).toBe('2');
    board.remove();
  });
});

describe('vk-dashboard', () => {
  test('a figure and a breakdown, each from its query', async () => {
    const dashboard = mount('vk-dashboard', {
      source: new Memory(),
      locale: 'fr',
      spec: {
        model: 'shop.product',
        cells: [
          { kind: 'count', x: 0, y: 0, w: 4, h: 1 },
          { kind: 'breakdown', field: 'status', x: 4, y: 0, w: 8, h: 2 },
        ],
      },
    });
    await tick();
    expect(dashboard.querySelector('[data-cell="count"] [data-figure]')?.textContent).toBe('3');
    expect(dashboard.querySelector('[data-cell="count"] h2')?.textContent).toBe('Nombre');
    expect([...dashboard.querySelectorAll('[data-share]')].map((li) => li.getAttribute('data-share'))).toEqual([
      'live',
      'draft',
    ]);
    dashboard.remove();
  });

  test('the dashboard filters every query; a sum per group drawn as a pie, a line and a table', async () => {
    const source = new Memory();
    const at = { x: 0, y: 0, w: 4, h: 2 };
    const dashboard = mount('vk-dashboard', {
      source,
      locale: 'fr',
      spec: {
        model: 'shop.product',
        filters: [{ field: 'price', operator: 'gt', value: 0 }],
        cells: [
          { kind: 'breakdown', field: 'status', measure: { agg: 'sum', field: 'price' }, chart: 'pie', ...at },
          { kind: 'breakdown', field: 'status', chart: 'line', ...at },
          { kind: 'breakdown', field: 'status', chart: 'table', filters: [{ field: 'status', operator: 'ne', value: 'x' }], ...at },
        ],
      },
    });
    await tick();
    expect(source.queries.map((q) => q.filters)).toEqual([
      [{ field: 'price', operator: 'gt', value: 0 }],
      [{ field: 'price', operator: 'gt', value: 0 }],
      [
        { field: 'price', operator: 'gt', value: 0 },
        { field: 'status', operator: 'ne', value: 'x' },
      ],
    ]);
    const pie = dashboard.querySelector('[data-chart="pie"]')!;
    expect([...pie.querySelectorAll('path[data-share]')].map((p) => p.getAttribute('data-share'))).toEqual(['live', 'draft']);
    expect(pie.querySelector('.vk-legend li')?.textContent).toContain('42');
    expect(dashboard.querySelectorAll('[data-chart="line"] circle')).toHaveLength(2);
    expect([...dashboard.querySelectorAll('[data-chart="table"] tr')].map((tr) => tr.querySelector('td')?.textContent)).toEqual([
      '2',
      '1',
    ]);
    dashboard.remove();
  });

  test('a dashboard without a cell says so, without a query', async () => {
    const source = new Memory();
    const dashboard = mount('vk-dashboard', { source, locale: 'en', spec: { model: 'shop.product', cells: [] } });
    await tick();
    expect(dashboard.querySelector('[data-empty]')?.textContent).toBe('This dashboard has no cell yet.');
    expect(source.queries).toHaveLength(0);
    dashboard.remove();
  });
});

describe('vk-form', () => {
  test('hands FormKrafter its spec and the record, and types what it submits', async () => {
    const form = mount('vk-form', {
      meta,
      spec: { model: 'shop.product', layout: [{ field: 'name' }, { field: 'price' }] },
      record: { id: 1, name: 'Lampe', price: 12 },
      cancelable: true,
    });
    await tick();
    const renderer = form.querySelector('fk-form-render') as Vk;
    expect((renderer.spec as { children: { configs: { key: string } }[] }).children.map((b) => b.configs.key)).toEqual([
      'name',
      'price',
    ]);
    expect(renderer.data).toEqual({ id: 1, name: 'Lampe', price: 12 });
    expect(renderer.showSubmit).toBe(true);

    const saved: Row[] = [];
    form.addEventListener('vkSubmit', (e) => saved.push((e as CustomEvent<Row>).detail));
    renderer.dispatchEvent(
      new CustomEvent('formSubmit', { detail: { data: { name: 'Lampe', price: '15.5', status: 'x' }, isValid: true } }),
    );
    renderer.dispatchEvent(new CustomEvent('formSubmit', { detail: { data: {}, isValid: false } }));
    expect(saved).toEqual([{ name: 'Lampe', price: 15.5 }]);

    let cancelled = false;
    form.addEventListener('vkCancel', () => (cancelled = true));
    (form.querySelector('.vk-actions button') as HTMLButtonElement).click();
    expect(cancelled).toBe(true);
    form.remove();
  });
});

describe('vk-page', () => {
  test('texts and links, the other blocks drawn by the host', async () => {
    const followed: string[] = [];
    const page = mount('vk-page', {
      locale: 'fr',
      spec: {
        route: '/aide',
        label: { fr: 'Aide' },
        blocks: [
          { kind: 'text', text: { fr: 'Bonjour' } },
          { kind: 'link', to: '/faq', label: { fr: 'FAQ' } },
          { kind: 'form', form: 'contact' },
          { kind: 'unknown' },
        ],
      },
      renderBlock: (block: { kind: string; form?: string }) => {
        if (block.kind === 'unknown') return null;
        if (block.kind !== 'form') return undefined;
        const el = document.createElement('section');
        el.setAttribute('data-form', block.form!);
        return el;
      },
    });
    await tick();
    expect(page.querySelector('h1')?.textContent).toBe('Aide');
    expect(page.querySelector('[data-block="text"]')?.textContent).toBe('Bonjour');
    expect(page.querySelector('[data-form="contact"]')).toBeTruthy();
    expect(page.querySelectorAll('.vk-block-host')).toHaveLength(1);

    page.addEventListener('vkNavigate', (e) => {
      followed.push((e as CustomEvent<string>).detail);
      e.preventDefault();
    });
    const link = page.querySelector('a') as HTMLAnchorElement;
    const click = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    link.dispatchEvent(click);
    expect(followed).toEqual(['/faq']);
    expect(click.defaultPrevented).toBe(true);
    page.remove();
  });
});

describe('vk-page element blocks', () => {
  test('a custom element with its props, unless the host draws it', async () => {
    const page = mount('vk-page', {
      titled: false,
      spec: {
        route: '/espace',
        blocks: [
          { kind: 'element', tag: 'x-figure', props: { value: { total: 3 }, label: 'Permis' } },
          { kind: 'element', tag: 'x-hosted', props: { a: 1 } },
          { kind: 'element', tag: 'div' },
        ],
      },
      renderBlock: (block: { kind: string; tag?: string }) => {
        if (block.tag !== 'x-hosted') return undefined;
        const el = document.createElement('section');
        el.setAttribute('data-hosted', '');
        return el;
      },
    });
    await tick();
    const figure = page.querySelector('x-figure') as HTMLElement & { value?: unknown; label?: unknown };
    expect(figure.value).toEqual({ total: 3 });
    expect(figure.label).toBe('Permis');
    expect(page.querySelector('[data-hosted]')).toBeTruthy();
    expect(page.querySelector('x-hosted')).toBeNull();
    expect(page.querySelectorAll('.vk-block-host')).toHaveLength(2);
    page.remove();
  });
});

describe('vk-dashboard-builder', () => {
  test('cells added, retyped, moved by keyboard and undone; each change carries its patches', async () => {
    const changes: { patches: unknown[] }[] = [];
    const builder = mount('vk-dashboard-builder', { meta, locale: 'fr' });
    builder.addEventListener('vkChange', (e) => changes.push((e as CustomEvent).detail));
    await tick();
    (builder.querySelector('[data-add="count"]') as HTMLButtonElement).click();
    await tick(20);
    (builder.querySelector('[data-add="sum"]') as HTMLButtonElement).click();
    await tick(20);
    let spec = builder.spec as { cells: { kind: string; field?: string; x: number; y: number }[] };
    expect(spec.cells.map((c) => [c.kind, c.field, c.x, c.y])).toEqual([
      ['count', undefined, 0, 0],
      ['sum', 'price', 3, 0],
    ]);
    expect(builder.querySelectorAll('.vk-builder-cell')).toHaveLength(2);
    expect(builder.querySelector('.vk-builder-cell.selected strong')?.textContent).toBe('Total · Prix');

    const kind = builder.querySelector('.vk-builder-panel select') as HTMLSelectElement;
    kind.value = 'breakdown';
    kind.dispatchEvent(new Event('change'));
    await tick(20);
    spec = builder.spec as typeof spec;
    expect(spec.cells[1]).toMatchObject({ kind: 'breakdown', field: 'name' });

    const cell = builder.querySelectorAll('.vk-builder-cell')[0] as HTMLElement;
    cell.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await tick(20);
    spec = builder.spec as typeof spec;
    expect(spec.cells[0].y).toBe(1);

    const undo = [...builder.querySelectorAll('.vk-builder-toolbar button')].find((b) => b.textContent === 'Annuler') as HTMLButtonElement;
    undo.click();
    await tick(20);
    spec = builder.spec as typeof spec;
    expect(spec.cells[0].y).toBe(0);
    expect(changes).toHaveLength(5);
    expect(changes.every((c) => c.patches.length > 0)).toBe(true);
    builder.remove();
  });

  test('the filters of the dashboard and of a cell; the measure and the chart of a breakdown', async () => {
    const builder = mount('vk-dashboard-builder', { meta, locale: 'en' });
    await tick();
    (builder.querySelector('[data-add-filter="dashboard"]') as HTMLButtonElement).click();
    await tick(20);
    type Spec = { filters?: unknown[]; cells: Record<string, unknown>[] };
    expect((builder.spec as Spec).filters).toEqual([{ field: 'id', operator: 'eq', value: '' }]);
    const row = builder.querySelector('[data-filters="dashboard"] [data-filter="0"]')!;
    const field = row.querySelector('select') as HTMLSelectElement;
    field.value = 'status';
    field.dispatchEvent(new Event('change'));
    await tick(20);
    const value = builder.querySelector('[data-filters="dashboard"] [data-filter="0"] select[aria-label="Value"]') as HTMLSelectElement;
    value.value = 'live';
    value.dispatchEvent(new Event('change'));
    await tick(20);
    expect((builder.spec as Spec).filters).toEqual([{ field: 'status', operator: 'eq', value: 'live' }]);

    (builder.querySelector('[data-add="breakdown"]') as HTMLButtonElement).click();
    await tick(20);
    const measure = builder.querySelector('select[data-measure]') as HTMLSelectElement;
    measure.value = 'max';
    measure.dispatchEvent(new Event('change'));
    await tick(20);
    const chart = builder.querySelector('select[data-chart]') as HTMLSelectElement;
    chart.value = 'pie';
    chart.dispatchEvent(new Event('change'));
    await tick(20);
    (builder.querySelector('[data-add-filter="cell"]') as HTMLButtonElement).click();
    await tick(20);
    const operator = builder.querySelector('[data-filters="cell"] select[aria-label="Operator"]') as HTMLSelectElement;
    operator.value = 'not_null';
    operator.dispatchEvent(new Event('change'));
    await tick(20);
    expect((builder.spec as Spec).cells[0]).toMatchObject({
      kind: 'breakdown',
      measure: { agg: 'max', field: 'price' },
      chart: 'pie',
      filters: [{ field: 'id', operator: 'not_null' }],
    });
    expect(builder.querySelector('.vk-builder-issues')).toBeNull();
    builder.remove();
  });
});
