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
            { slug: 'guides/pages' },
          ],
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
