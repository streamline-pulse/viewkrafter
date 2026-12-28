/** What the examples need of a project: its icons, one status of its own, its help pages. */
import { configure } from '@streamline-pulse/viewkrafter-templates'
import { addIcons, addStatuses, createKitHost, defineKit, type KitHostOptions } from '@streamline-pulse/viewkrafter-kit'
import { Bell, Bike, Package, Printer, Wrench } from 'lucide'

export function setUpGallery(options: KitHostOptions = {}): void {
  configure({ host: createKitHost({ navigate: (to) => void (location.hash = to), help: (page) => `#help-${page}`, ...options }) })
  defineKit()
  addIcons({ bell: Bell, bike: Bike, package: Package, printer: Printer, wrench: Wrench })
  addStatuses({ 'repair:ready': { tone: 'success', icon: 'bike', label: { en: 'Ready to ride', fr: 'Prêt à rouler' } } })
}
