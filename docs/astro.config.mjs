import { defineConfig } from 'astro/config'
import starlight from '@astrojs/starlight'
import starlightLinksValidator from 'starlight-links-validator'

export default defineConfig({
  site: 'https://viewkrafter.com',
  base: '/',
  integrations: [
    starlight({
      title: 'ViewKrafter',
      description: 'Lists, kanbans and dashboards written in JSON, connected to your own data.',
      favicon: '/favicon.svg',
      logo: { light: './src/assets/mark-light.svg', dark: './src/assets/mark-dark.svg', alt: '' },
      head: [{ tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' } }],
      defaultLocale: 'root',
      locales: {
        root: { label: 'English', lang: 'en' },
        fr: { label: 'Français', lang: 'fr' },
      },
      social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/streamline-pulse/viewkrafter' }],
      editLink: { baseUrl: 'https://github.com/streamline-pulse/viewkrafter/edit/main/docs/' },
      customCss: ['./src/styles/docs.css'],
      components: { Footer: './src/components/Footer.astro' },
      // The build fails on a broken internal link or heading anchor.
      plugins: [starlightLinksValidator({ errorOnRelativeLinks: false })],
      sidebar: [
        {
          label: 'Start here',
          translations: { fr: 'Commencer' },
          items: [{ slug: 'overview' }, { slug: 'getting-started' }, { slug: 'guides/data-source' }],
        },
        {
          label: 'Views',
          translations: { fr: 'Les vues' },
          items: [
            { slug: 'guides/lists' },
            { slug: 'guides/kanbans' },
            { slug: 'guides/dashboards' },
            { slug: 'guides/dashboard-builder' },
            { slug: 'guides/forms' },
          ],
        },
        {
          label: 'Pages',
          translations: { fr: 'Les pages' },
          items: [{ slug: 'guides/pages' }, { slug: 'pages/list' }, { slug: 'pages/record' }, { slug: 'pages/steps' }, { slug: 'pages/settings' }, { slug: 'pages/json' }, { slug: 'pages/changes' }],
        },
        {
          label: 'Components',
          translations: { fr: 'Les composants' },
          collapsed: true,
          items: [
            { slug: 'kit' },
            { slug: 'kit/theme' },
            { slug: 'kit/host' },
            { slug: 'kit/accessibility' },
            {
              label: 'Act',
              translations: { fr: 'Agir' },
              items: [{ slug: 'kit/components/button' }, { slug: 'kit/components/create' }, { slug: 'kit/components/confirm' }, { slug: 'kit/components/copy' }],
            },
            {
              label: 'Show',
              translations: { fr: 'Montrer' },
              items: [{ slug: 'kit/components/table' }, { slug: 'kit/components/pager' }, { slug: 'kit/components/card' }, { slug: 'kit/components/stat' }, { slug: 'kit/components/status' }, { slug: 'kit/components/badge' }, { slug: 'kit/components/timeline' }, { slug: 'kit/components/avatar' }, { slug: 'kit/components/icon' }],
            },
            {
              label: 'Fill in',
              translations: { fr: 'Remplir' },
              items: [{ slug: 'kit/components/field' }, { slug: 'kit/components/select' }, { slug: 'kit/components/search' }, { slug: 'kit/components/texts' }, { slug: 'kit/components/file' }, { slug: 'kit/components/setting' }],
            },
            {
              label: 'Arrange',
              translations: { fr: 'Disposer' },
              items: [{ slug: 'kit/components/dialog' }, { slug: 'kit/components/sheet' }, { slug: 'kit/components/split' }, { slug: 'kit/components/split-tools' }, { slug: 'kit/components/tabs' }, { slug: 'kit/components/breadcrumb' }],
            },
            {
              label: 'Tell',
              translations: { fr: 'Informer' },
              items: [{ slug: 'kit/components/alert' }, { slug: 'kit/components/empty' }, { slug: 'kit/components/async' }, { slug: 'kit/components/skeleton' }, { slug: 'kit/components/help' }],
            },
          ],
        },
        {
          label: 'Your screens',
          translations: { fr: 'Vos écrans' },
          items: [{ slug: 'guides/templates' }, { slug: 'guides/changes' }],
        },
        {
          label: 'Your documents',
          translations: { fr: 'Vos documents' },
          items: [{ slug: 'guides/documents' }, { slug: 'guides/document-language' }, { slug: 'guides/document-preview' }],
        },
        {
          label: 'Tools',
          translations: { fr: 'Les outils' },
          items: [{ label: 'Try the visual editor', translations: { fr: 'Essayer l’éditeur visuel' }, link: '/try/' }, { slug: 'guides/visual-editor' }, { slug: 'guides/editor' }, { slug: 'guides/check' }],
        },
        {
          label: 'Going further',
          translations: { fr: 'Aller plus loin' },
          items: [{ slug: 'guides/validation' }, { slug: 'guides/theming' }, { slug: 'guides/languages' }],
        },
        {
          label: 'Reference',
          translations: { fr: 'Référence' },
          items: [{ slug: 'reference/components' }, { slug: 'reference/error-codes' }],
        },
      ],
    }),
  ],
})
