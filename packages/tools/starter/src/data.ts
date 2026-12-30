// The records of the application. Everything here is made up, and stays in the page.
//
// Your server goes here: give the pages an object with `meta` and `query`, then `create`, `update`
// and `remove` for what may be changed. https://viewkrafter.com/guides/data-source/
import type { ModelMeta, Row } from '@streamline-pulse/viewkrafter-core'
import { Memory } from './memory.ts'

const ORDER: ModelMeta = {
  model: 'shop.order',
  label: { en: 'Order', fr: 'Commande' },
  fields: [
    { name: 'id', type: 'integer', readonly: true },
    { name: 'number', type: 'text', label: { en: 'Number', fr: 'Numéro' }, readonly: true },
    { name: 'client', type: 'text', label: { en: 'Client', fr: 'Client' }, required: true },
    { name: 'email', type: 'email', label: { en: 'E-mail', fr: 'E-mail' } },
    { name: 'amount', type: 'money', label: { en: 'Amount', fr: 'Montant' }, required: true },
    { name: 'currency', type: 'text', label: { en: 'Currency', fr: 'Devise' } },
    { name: 'date', type: 'date', label: { en: 'Date', fr: 'Date' } },
    {
      name: 'status',
      type: 'status',
      label: { en: 'Status', fr: 'État' },
      options: [
        { value: 'draft', label: { en: 'Draft', fr: 'Brouillon' } },
        { value: 'sent', label: { en: 'Sent', fr: 'Envoyée' } },
        { value: 'paid', label: { en: 'Paid', fr: 'Payée' } },
      ],
    },
  ],
}

const number = (id: number) => `CMD-${String(id).padStart(4, '0')}`
const CLIENTS = ['Atelier des Lilas', 'Papeterie du Port', 'Studio Nord', 'Librairie Baobab']

const orders: Row[] = Array.from({ length: 24 }, (_, i) => ({
  id: i + 1,
  number: number(i + 1),
  client: CLIENTS[i % CLIENTS.length],
  email: `contact${(i % CLIENTS.length) + 1}@example.com`,
  amount: 1500 + ((i * 37) % 90) * 500,
  currency: 'XOF',
  date: `2026-${String((i % 12) + 1).padStart(2, '0')}-15`,
  status: ['draft', 'sent', 'paid'][i % 3],
}))

/** What a server does as it takes an order: it gives its number, its day and its currency. */
class Shop extends Memory {
  override create(model: string, values: Row): Promise<Row> {
    return super.create(model, { number: number(this.records[model].length + 1), date: new Date().toISOString().slice(0, 10), currency: 'XOF', status: 'draft', ...values })
  }
}

export const data = new Shop({ 'shop.order': ORDER }, { 'shop.order': orders })
