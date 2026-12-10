// SPDX-License-Identifier: AGPL-3.0-only
// Read-only release integrity check; no external dependencies or PDF parser.
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '..')
const expected = { armor:13, background:4, class:12, condition:15, creature:330, 'equipment-reference':15, feat:17, gear:79, 'magic-item':258, rule:187, species:9, spell:339, weapon:38 }
const attribution = 'This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.'
const sourceHash = '8974902d109d6e63672d7c490bde9ccf052410503d9cfa768237154fbc5e3d87'
const catalogHash = '12203acde4f2881194ec9c5b1872156a3b134ce9def1962929f396c3fa0f1d08'
const sha256 = data => crypto.createHash('sha256').update(data).digest('hex')
const read = p => fs.readFileSync(path.join(root,p),'utf8').replace(/\r\n/g,'\n')
const pass = s => console.log('PASS: '+s)
function uuid5(key) {
  const bytes = crypto.createHash('sha1').update(Buffer.from('a6e661f2e7fb5ca3a697a48698039d7a','hex')).update(key,'utf8').digest().subarray(0,16)
  bytes[6] = (bytes[6] & 0x0f) | 0x50
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = bytes.toString('hex')
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-')
}
try {
  assert(process.argv.length<=3,'Usage: node scripts/Verify-JDCM-SRD.cjs [original-source.pdf]')
  const text = read('src/shared/srd/catalog.generated.ts')
  assert.equal(sha256(text),catalogHash,'Generated catalog differs from the v0.4.0 reference (LF normalized)')
  pass('SRD-01 - Exact release catalog SHA-256')
  const lines = text.split('\n')
  const metadataLine = lines.find(line=>line.startsWith('export const metadata: SrdMetadata = '))
  assert(metadataLine,'Missing metadata')
  const meta = JSON.parse(metadataLine.slice('export const metadata: SrdMetadata = '.length))
  assert.equal(meta.version,'5.2.1'); assert.equal(meta.license,'CC-BY-4.0'); assert.equal(meta.pageCount,364)
  assert.equal(meta.sourceSha256,sourceHash); assert.equal(meta.attribution,attribution); assert.deepEqual(meta.counts,expected)
  pass('SRD-02 - Version, source fingerprint, metadata and license')
  const records = lines.filter(line=>line.startsWith('entry(')).map(line=>{
    assert(line.endsWith('),'),'Invalid generated entry boundary')
    return JSON.parse(line.slice(6,-2))
  })
  assert.equal(records.length,1316)
  const counts = Object.fromEntries(Object.keys(expected).map(k=>[k,0]))
  const ids = new Set(), keys = new Set()
  for(const r of records) {
    assert(Object.hasOwn(expected,r.kind),`Unknown category ${r.kind}`); counts[r.kind]++
    assert(typeof r.name==='string'&&r.name.trim()&&typeof r.text==='string'&&r.text.trim(),`Empty record ${r.id}`)
    const key = `${r.kind}:${r.name.toLowerCase()}`
    assert.equal(r.id,uuid5(key),`Unstable ID ${r.name}`); assert(!ids.has(r.id)&&!keys.has(key),`Duplicate record ${r.name}`)
    ids.add(r.id); keys.add(key)
    assert(Number.isInteger(r.pageStart)&&Number.isInteger(r.pageEnd)&&r.pageStart>=1&&r.pageStart<=r.pageEnd&&r.pageEnd<=meta.pageCount,`Invalid pages ${r.name}`)
    assert(r.fields&&typeof r.fields==='object'&&!Array.isArray(r.fields)&&Object.values(r.fields).every(v=>typeof v==='string'),`Invalid fields ${r.name}`)
    assert(Array.isArray(r.layout)&&r.layout.length>0,`Missing layout ${r.name}`)
    for(const b of r.layout) {
      if(b.type==='table') {
        assert(Array.isArray(b.rows)&&b.rows.length>0&&b.rows.every(row=>Array.isArray(row)&&row.every(v=>typeof v==='string')),`Invalid table ${r.name}`)
        assert(Number.isInteger(b.headerRows)&&b.headerRows>=0&&b.headerRows<=b.rows.length,`Invalid table header ${r.name}`)
      } else assert(['paragraph','heading','fact'].includes(b.type)&&typeof b.text==='string',`Invalid block ${r.name}`)
    }
    if(r.kind==='spell') for(const f of ['level','school','castingTime','range','components','duration']) assert(r.fields[f],`Missing ${f}: ${r.name}`)
    if(r.kind==='creature') for(const f of ['armorClass','hitPoints','challengeRating']) assert(r.fields[f],`Missing ${f}: ${r.name}`)
  }
  assert.deepEqual(counts,expected)
  pass('SRD-03 - 1,316 records and exact counts across 13 categories')
  pass('SRD-04 - Unique deterministic UUIDv5 identities')
  pass('SRD-05 - Source page ranges, layouts and core metadata')
  const routing = read('src/shared/srd/catalog.ts')
  const pageBlock = routing.match(/export const compendiumPages = \{([\s\S]*?)\} as const satisfies/)
  assert(pageBlock,'Missing compendium routing')
  const routed = [...pageBlock[1].matchAll(/\[([^\]]+)\]/g)].flatMap(m=>[...m[1].matchAll(/'([^']+)'/g)].map(v=>v[1]))
  assert.deepEqual(routed.sort(),Object.keys(expected).sort(),'Every SRD category must be routed exactly once')
  pass('SRD-06 - All categories routed exactly once')
  for(const file of ['README.md','docs/SRD-5.2.1.md']) assert(read(file).includes(attribution),`Missing attribution in ${file}`)
  pass('SRD-07 - Exact attribution in README and SRD documentation')
  if(process.argv[2]) {
    assert.equal(sha256(fs.readFileSync(path.resolve(process.argv[2]))),sourceHash,'Source PDF differs from the original')
    pass('SRD-08 - Original source PDF SHA-256')
  } else console.log('SKIP: SRD-08 - Optional original PDF not provided')
  console.log(`RESULT: ${process.argv[2]?'8/8':'7/7 (+1 optional skipped)'} passed; ${records.length} records`)
} catch(error) { console.error('FAIL:',error.message); process.exitCode=1 }
