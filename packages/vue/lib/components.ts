/* eslint-disable */
/* tslint:disable */
/* auto-generated vue proxies */
import { defineContainer, type StencilVueComponent } from '@stencil/vue-output-target/runtime';

import type { JSX } from '@streamline-pulse/viewkrafter-wc/dist/components';

import { defineCustomElement as defineVkDashboard } from '@streamline-pulse/viewkrafter-wc/dist/components/vk-dashboard.js';
import { defineCustomElement as defineVkDashboardBuilder } from '@streamline-pulse/viewkrafter-wc/dist/components/vk-dashboard-builder.js';
import { defineCustomElement as defineVkForm } from '@streamline-pulse/viewkrafter-wc/dist/components/vk-form.js';
import { defineCustomElement as defineVkKanban } from '@streamline-pulse/viewkrafter-wc/dist/components/vk-kanban.js';
import { defineCustomElement as defineVkList } from '@streamline-pulse/viewkrafter-wc/dist/components/vk-list.js';
import { defineCustomElement as defineVkPage } from '@streamline-pulse/viewkrafter-wc/dist/components/vk-page.js';



export const VkDashboard: StencilVueComponent<JSX.VkDashboard> = /*@__PURE__*/ defineContainer<JSX.VkDashboard>('vk-dashboard', defineVkDashboard, [
  'source',
  'spec',
  'model',
  'meta',
  'locale',
  'recentField',
  'openable',
  'days',
  'vkOpen',
  'vkPeriod'
], [
  'vkOpen',
  'vkPeriod'
]);


export const VkDashboardBuilder: StencilVueComponent<JSX.VkDashboardBuilder> = /*@__PURE__*/ defineContainer<JSX.VkDashboardBuilder>('vk-dashboard-builder', defineVkDashboardBuilder, [
  'spec',
  'source',
  'model',
  'meta',
  'locale',
  'vkChange'
], [
  'vkChange'
]);


export const VkForm: StencilVueComponent<JSX.VkForm> = /*@__PURE__*/ defineContainer<JSX.VkForm>('vk-form', defineVkForm, [
  'source',
  'model',
  'meta',
  'spec',
  'record',
  'locale',
  'submitLabel',
  'cancelable',
  'readOnly',
  'error',
  'renderer',
  'vkSubmit',
  'vkCancel'
], [
  'vkSubmit',
  'vkCancel'
]);


export const VkKanban: StencilVueComponent<JSX.VkKanban> = /*@__PURE__*/ defineContainer<JSX.VkKanban>('vk-kanban', defineVkKanban, [
  'source',
  'meta',
  'spec',
  'rows',
  'locale',
  'movable',
  'openable',
  'limit',
  'vkOpen',
  'vkMove'
], [
  'vkOpen',
  'vkMove'
]);


export const VkList: StencilVueComponent<JSX.VkList> = /*@__PURE__*/ defineContainer<JSX.VkList>('vk-list', defineVkList, [
  'source',
  'model',
  'meta',
  'spec',
  'rows',
  'filters',
  'maxColumns',
  'locale',
  'openable',
  'selectable',
  'rowKey',
  'selected',
  'sortable',
  'order',
  'presorted',
  'renderCell',
  'renderIcon',
  'actions',
  'showTotal',
  'pageSize',
  'layout',
  'density',
  'layoutToggle',
  'densityToggle',
  'exportable',
  'searchable',
  'facets',
  'columnMenu',
  'pageSizes',
  'renderEmpty',
  'vkOpen',
  'vkSelect',
  'vkSort',
  'vkAction',
  'vkLayout',
  'vkDensity',
  'vkExport',
  'vkFilter'
], [
  'vkOpen',
  'vkSelect',
  'vkSort',
  'vkAction',
  'vkLayout',
  'vkDensity',
  'vkExport',
  'vkFilter'
]);


export const VkPage: StencilVueComponent<JSX.VkPage> = /*@__PURE__*/ defineContainer<JSX.VkPage>('vk-page', defineVkPage, [
  'spec',
  'source',
  'locale',
  'titled',
  'renderBlock',
  'vkNavigate'
], [
  'vkNavigate'
]);


