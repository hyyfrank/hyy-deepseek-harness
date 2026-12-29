/**
 * Copy committed wallpaper-engine assets and default settings into `~/.dsh-wallpaper-engine`.
 * Only copies `uploads`, `mascot`, `fontsets`, and `config.json`; runtime caches and secrets stay local.
 */
import { cpSync, existsSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const sourceDir = join(repoRoot, 'wallpaper-assets')
const targetDir = join(homedir(), '.dsh-wallpaper-engine')

const entries = ['uploads', 'mascot', 'fontsets', 'config.json']

mkdirSync(targetDir, { recursive: true })
for (const entry of entries) {
  const from = join(sourceDir, entry)
  if (!existsSync(from)) continue
  cpSync(from, join(targetDir, entry), { recursive: true, force: true })
  process.stdout.write(`init: copied ${entry} -> ${join(targetDir, entry)}\n`)
}
