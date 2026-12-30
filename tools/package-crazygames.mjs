// The portal receives only the built game and required runtime license notices.
import { copyFileSync, cpSync, existsSync, readdirSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
const root = 'dist-crazygames', output = 'Blossom_Jam_CrazyGames_Basic.zip'
if (!existsSync(join(root, 'index.html'))) throw new Error('Run the CrazyGames build first')
cpSync('licenses', join(root, 'licenses'), { recursive: true })
copyFileSync('node_modules/phaser/LICENSE.md', join(root, 'licenses', 'Phaser-MIT.md'))
const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? files(join(dir,e.name)) : [join(dir,e.name)])
const paths = files(root), bytes = paths.reduce((n,p) => n + statSync(p).size,0)
// Use the stricter no-SDK 50 MB limit and the mobile 20 MB cap for this small candidate.
if (paths.length > 1500 || bytes > 20_000_000) throw new Error('Upload package exceeded 1,500 files / 20 MB')
rmSync(output, { force: true })
execFileSync('zip', ['-q', '-r', '../' + output, '.'], { cwd: root })
console.log(`${output}: ${paths.length} files, ${bytes} uncompressed bytes, ${statSync(output).size} ZIP bytes`)
