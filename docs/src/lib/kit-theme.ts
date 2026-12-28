/** The kit is dark when the documentation is. */
const page = document.documentElement
const follow = () => (page.dataset.vkTheme = page.dataset.theme === 'dark' ? 'dark' : 'light')
follow()
new MutationObserver(follow).observe(page, { attributeFilter: ['data-theme'] })
