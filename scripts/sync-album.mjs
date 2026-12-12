import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

function fail(message) {
  console.error(message)
  process.exit(1)
}
const id = process.argv[2]
const { albums } = JSON.parse(readFileSync('docs/gallery/albums.json', 'utf8'))
if (!/^[a-z0-9-]{1,64}$/.test(id || '') || !albums.some(a => a.protected && a.id === id)) {
  fail('请指定已登记的受保护相册 ID')
}
const file = join(homedir(), '.cheatsheet', 'albums', id + '.json')
let album
try {
  album = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
} catch { fail('请检查本地相册配置文件及 JSON 格式：' + file) }
if (typeof album?.code !== 'string' || !album.code.trim()) fail('提取码为空，未上传。请填写 ' + file)
if (!/^https:\/\/disk\.pku\.edu\.cn\/link\/[A-Za-z0-9_-]+$/.test(album.url)) fail('请填写北大网盘分享链接')
if (!(Date.parse(album.expiresAt) > Date.now())) fail('请检查有效期')

// Only the file path is passed to Wrangler. Never put the code in shell arguments.
const result = spawnSync(process.execPath, [
  process.env.npm_execpath, 'exec', '--yes', '--package=wrangler@4.173.1', '--',
  'wrangler', 'kv', 'key', 'put', 'album:' + id, '--binding', 'CLASS_KV',
  '--remote', '--path', file
], { cwd: 'worker', stdio: 'inherit' })
if (result.status !== 0) fail('同步失败，请检查 Wrangler 登录状态')
