// A shop of office supplies: everything in it is made up.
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
    { name: 'urgent', type: 'boolean', label: { en: 'Urgent', fr: 'Urgente' } },
    {
      name: 'status',
      type: 'status',
      label: { en: 'Status', fr: 'Statut' },
      options: [
        { value: 'draft', label: { en: 'Draft', fr: 'Brouillon' } },
        { value: 'sent', label: { en: 'Sent', fr: 'Envoyée' } },
        { value: 'paid', label: { en: 'Paid', fr: 'Payée' } },
        { value: 'cancelled', label: { en: 'Cancelled', fr: 'Annulée' } },
      ],
    },
    { name: 'note', type: 'longtext', label: { en: 'Note', fr: 'Note' } },
    { name: 'gift', type: 'boolean', label: { en: 'Wrapped as a gift', fr: 'En paquet cadeau' } },
  ],
}

const CLIENT: ModelMeta = {
  model: 'shop.client',
  label: { en: 'Client', fr: 'Client' },
  fields: [
    { name: 'id', type: 'integer', readonly: true },
    { name: 'name', type: 'text', label: { en: 'Name', fr: 'Nom' }, required: true },
    { name: 'email', type: 'email', label: { en: 'E-mail', fr: 'E-mail' } },
    { name: 'orders', type: 'integer', label: { en: 'Orders', fr: 'Commandes' }, readonly: true },
  ],
}

const SETTINGS: ModelMeta = {
  model: 'shop.settings',
  label: { en: 'Settings', fr: 'Réglages' },
  fields: [
    { name: 'id', type: 'integer', readonly: true },
    { name: 'name', type: 'text', label: { en: 'Name of the shop', fr: 'Nom de la boutique' }, required: true },
    { name: 'email', type: 'email', label: { en: 'Contact address', fr: 'Adresse de contact' } },
    { name: 'delay', type: 'integer', label: { en: 'Days to pay', fr: 'Jours pour payer' } },
    { name: 'reminders', type: 'boolean', label: { en: 'Send reminders', fr: 'Envoyer des rappels' } },
  ],
}

const CLIENTS = ['Atelier des Lilas', 'Papeterie du Port', 'Studio Nord', 'Librairie Baobab', 'Garage Central', 'École des Pins', 'Maison Kola']
const STATUSES = ['draft', 'sent', 'paid', 'cancelled', 'sent', 'paid']

export function orders(count = 57): Row[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    number: `CMD-${String(i + 1).padStart(4, '0')}`,
    client: CLIENTS[i % CLIENTS.length],
    email: `contact${(i % CLIENTS.length) + 1}@example.com`,
    amount: 1500 + ((i * 7919) % 90) * 500,
    currency: 'XOF',
    date: `2026-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')}`,
    urgent: i % 9 === 0,
    status: STATUSES[i % STATUSES.length],
    note: i % 4 ? '' : 'Livrer le matin.',
  }))
}

const GOODS = [
  ['Ream of paper', 'Ramette de papier', 3500],
  ['Box of pens', 'Boîte de stylos', 2000],
  ['Notebook', 'Cahier', 750],
  ['Stapler', 'Agrafeuse', 4200],
] as const

/** What an order is made of. */
export const linesOf = (order: number) =>
  GOODS.slice(order % 3, (order % 3) + 2).map(([en, fr, price], i) => ({ id: i + 1, goods: { en, fr }, quantity: ((order + i) % 5) + 1, price }))

const clients = (): Row[] => CLIENTS.map((name, i) => ({ id: i + 1, name, email: `contact${i + 1}@example.com`, orders: orders().filter((o) => o.client === name).length }))

export const shop = (count?: number, me?: string): Memory =>
  new Memory({ 'shop.order': ORDER, 'shop.client': CLIENT, 'shop.settings': SETTINGS }, { 'shop.order': orders(count), 'shop.client': clients(), 'shop.settings': [{ id: 1, name: 'La Réserve', email: 'bonjour@example.com', delay: 30, reminders: true }] }, me)
