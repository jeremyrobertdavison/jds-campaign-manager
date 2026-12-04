// Read-only inventory of installed package metadata and available license notices.
// No dependency installation, network requests or application-data access.
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const root = path.resolve(__dirname, '..')
const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'))
if (!lock.packages) throw new Error('Expected npm package-lock with packages metadata')
const report = { purpose: 'Evidence only; not a distribution-license determination', lockfileVersion: lock.lockfileVersion, packages: [], packagedRuntimeFiles: [] }
const hash = b => crypto.createHash('sha256').update(b).digest('hex')
const licensePattern = /^(licen[sc]e(s)?|copying|copyright|notice(s)?|third[-_ ]party[-_ ](notices|licen[sc]es))(?:[._ -].*)?$/i
for (const [rel, entry] of Object.entries(lock.packages)) {
  if (!rel || !rel.startsWith('node_modules/')) continue
  const full = path.resolve(root, rel)
  const relative = path.relative(root, full)
  if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Invalid package path in lockfile')
  const manifestPath = path.join(full, 'package.json')
  const record = { path: rel, version: entry.version, license: entry.license ?? null, dev: !!entry.dev, optional: !!entry.optional, installed: fs.existsSync(manifestPath), notices: [] }
  if (record.installed) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    record.name = manifest.name ?? null
    record.installedVersion = manifest.version ?? null
    record.license = manifest.license ?? entry.license ?? null
    for (const item of fs.readdirSync(full, { withFileTypes: true })) {
      if (!item.isFile() || !licensePattern.test(item.name)) continue
      const buffer = fs.readFileSync(path.join(full, item.name))
      record.notices.push({ file: item.name, bytes: buffer.length, sha256: hash(buffer), ...(buffer.length <= 1024 * 1024 ? { text: buffer.toString('utf8') } : { textOmitted: 'File exceeds 1 MiB; inspect original separately' }) })
    }
  }
  report.packages.push(record)
}
const runtimeDir = path.join(root, 'dist', 'win-unpacked')
if (fs.existsSync(runtimeDir)) {
  for (const item of fs.readdirSync(runtimeDir, { withFileTypes: true })) {
    if (!item.isFile() || !licensePattern.test(item.name)) continue
    const data = fs.readFileSync(path.join(runtimeDir, item.name))
    report.packagedRuntimeFiles.push({ file: item.name, bytes: data.length, sha256: hash(data) })
  }
}
const output = path.join(root, 'dist', 'JDCM-LICENSE-INVENTORY.json')
fs.mkdirSync(path.dirname(output), { recursive: true })
fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n')
console.log(`Inventoried ${report.packages.length} lockfile entries, ${report.packages.filter(p => p.installed).length} installed packages.`)
console.log(`Found ${report.packagedRuntimeFiles.length} top-level packaged license/notice files.`)
console.log('Report: dist/JDCM-LICENSE-INVENTORY.json')
console.log('Manual review is required; no licenses have been automatically approved.')
