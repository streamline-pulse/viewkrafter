import type { DashboardSpec, KanbanSpec, ListSpec } from '@streamline-pulse/viewkrafter-core'
import type { Lang } from './orders'

/** The views the site shows. The labels are the only thing that changes with the language. */
export function sampleSpecs(lang: Lang): { list: ListSpec; kanban: KanbanSpec; dashboard: DashboardSpec } {
  const label = (en: string, fr: string) => ({ [lang]: lang === 'fr' ? fr : en })
  return {
    list: {
      model: 'order',
      columns: [
        { field: 'number' },
        { field: 'client' },
        { field: 'status', label: label('Status', 'État') },
        { field: 'amount', format: 'number' },
        { field: 'date', format: 'date' },
      ],
      default_order: [{ field: 'date', dir: 'desc' }],
      pagination: { size: 8 },
    },
    kanban: {
      model: 'order',
      group_by: 'status',
      card: { title: 'client', subtitle: 'number' },
    },
    dashboard: {
      model: 'order',
      title: label('Sales', 'Ventes'),
      grid: { cols: 12 },
      cells: [
        { kind: 'count', label: label('Orders', 'Commandes'), x: 0, y: 0, w: 4, h: 2 },
        { kind: 'sum', field: 'amount', format: 'money', currency: 'XOF', label: label('Total', 'Total'), x: 4, y: 0, w: 8, h: 2 },
        { kind: 'breakdown', field: 'status', chart: 'donut', label: label('By status', 'Par état'), x: 0, y: 2, w: 6, h: 4 },
        {
          kind: 'breakdown',
          field: 'city',
          chart: 'bar',
          measure: { agg: 'sum', field: 'amount' },
          label: label('Amount by city', 'Montant par ville'),
          x: 6,
          y: 2,
          w: 6,
          h: 4,
        },
      ],
    },
  }
}
