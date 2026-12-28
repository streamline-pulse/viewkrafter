/** The code of the home page, by environment. `<i>` marks a keyword or a command, `<u>` a string. */
export const INSTALL = [
  {
    id: 'wc',
    en: 'Plain page',
    fr: 'Page simple',
    html: `<i>npm install</i> @streamline-pulse/viewkrafter-wc

<i>import</i> <u>'@streamline-pulse/viewkrafter-wc/styles.css'</u>
<i>import</i> <u>'@streamline-pulse/viewkrafter-wc/components/vk-list'</u>

<i>const</i> list = document.querySelector(<u>'vk-list'</u>)
list.source = mySource
list.spec = { model: <u>'order'</u>, columns: [{ field: <u>'client'</u> }] }`,
  },
  {
    id: 'react',
    en: 'React',
    fr: 'React',
    html: `<i>npm install</i> @streamline-pulse/viewkrafter-react

<i>import</i> { VkList } <i>from</i> <u>'@streamline-pulse/viewkrafter-react'</u>
<i>import</i> <u>'@streamline-pulse/viewkrafter-wc/styles.css'</u>

&lt;VkList source={mySource} spec={spec} onVkOpen={(e) =&gt; open(e.detail)} /&gt;`,
  },
  {
    id: 'vue',
    en: 'Vue',
    fr: 'Vue',
    html: `<i>npm install</i> @streamline-pulse/viewkrafter-vue

<i>import</i> { VkList } <i>from</i> <u>'@streamline-pulse/viewkrafter-vue'</u>
<i>import</i> <u>'@streamline-pulse/viewkrafter-wc/styles.css'</u>

&lt;VkList :source="mySource" :spec="spec" @vk-open="open($event.detail)" /&gt;`,
  },
  {
    id: 'rust',
    en: 'Rust',
    fr: 'Rust',
    html: `<i>cargo add</i> viewkrafter

<i>let</i> spec = serde_json::json!({ <u>"model"</u>: <u>"order"</u>, <u>"columns"</u>: [] });
<i>let</i> errors = viewkrafter::validate_view(<u>"list"</u>, &amp;spec).unwrap_err();

assert_eq!(errors[0].code, <u>"vk.empty_columns"</u>);`,
  },
]
