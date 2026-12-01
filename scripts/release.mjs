import { spawnSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'

// bun publish, unlike npm publish, turns workspace: and catalog: ranges into the versions they stand for.
const packages = readdirSync('packages', { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)

const onRegistry = (id) => spawnSync('npm', ['view', id, 'version'], { stdio: 'pipe' }).status === 0

for (const dir of packages) {
  const pkg = JSON.parse(readFileSync(`packages/${dir}/package.json`, 'utf8'))
  if (pkg.private) continue
  const id = `${pkg.name}@${pkg.version}`
  if (onRegistry(id)) {
    console.log(`skip ${id}, already on the registry`)
    continue
  }
  console.log(`publishing ${id}`)
  let published = false
  for (let attempt = 1; attempt <= 3 && !published; attempt++) {
    if (attempt > 1) {
      if (onRegistry(id)) {
        published = true
        break
      }
      spawnSync('sleep', [String(attempt * 5)], { stdio: 'inherit' })
    }
    published = spawnSync('bun', ['publish', '--cwd', `packages/${dir}`], { stdio: 'inherit' }).status === 0
  }
  if (!published) {
    console.error(`failed to publish ${id} after 3 attempts`)
    process.exit(1)
  }
  spawnSync('git', ['tag', id], { stdio: 'inherit' })
  console.log(`New tag: ${id}`)
}
