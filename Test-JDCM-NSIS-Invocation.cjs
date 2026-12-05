'use strict';
// Diagnostic only. Does not run generated executables or modify JDCM or its toolsets.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createRequire } = require('node:module');

if (process.platform !== 'win32' || !process.env.LOCALAPPDATA) {
  throw new Error('Run on Windows from the JDCM repository.');
}
const projectRequire = createRequire(path.join(process.cwd(), 'package.json'));
const crossSpawn = projectRequire('cross-spawn');
const bundle = path.join(process.env.LOCALAPPDATA, 'electron-builder', 'Cache', 'nsis@1.2.1', 'nsis-bundle-3.12-wfwns');
const nsisDir = path.join(bundle, 'windows');
const native = path.join(nsisDir, 'makensis.exe');
const wrapper = path.join(bundle, 'makensis.cmd');
for (const p of [native, wrapper]) if (!fs.existsSync(p)) throw new Error('Not found: ' + p);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'JDCM-NSIS-Probe-'));
const env = { ...process.env, NSISDIR: nsisDir };
const input = 'Name "JDCM diagnostic only"\nSection\n  DetailPrint "Diagnostic only"\nSectionEnd\n';
console.log('Node:', process.version, '\nNSIS bundle:', bundle, '\nTemporary output:', temp);
function probe(label, launch, command) {
  const output = path.join(temp, label + '.exe');
  const args = [
    '-V4', '-INPUTCHARSET', 'UTF8',
    '-DPRODUCT_NAME=JD\'s Campaign Manager',
    `-XOutFile "${output}"`,
    '-XVIProductVersion 0.0.1.0',
    '-XVIAddVersionKey /LANG=1033 ProductName "JD\'s Campaign Manager"',
    '-XVIAddVersionKey /LANG=1033 ProductVersion "0.0.1"',
    '-XVIAddVersionKey /LANG=1033 LegalCopyright "Copyright 2026 JDCM diagnostic"',
    '-XVIAddVersionKey /LANG=1033 FileDescription "A free, open-source campaign management application for Dungeon Masters."',
    '-XVIAddVersionKey /LANG=1033 FileVersion "0.0.1"',
    '-XVIAddVersionKey /LANG=1033 CompanyName "JDCM diagnostic"',
    '-XUnicode true', '-XSetCompressor zlib', '-'
  ];
  const result = launch(command, args, { cwd: temp, env, input, encoding: 'utf8', timeout: 30000, windowsHide: true });
  console.log('\n=== ' + label + ' ===');
  console.log('Exit code:', result.status, 'Signal:', result.signal);
  if (result.error) console.log('Process error:', result.error.message);
  if (result.stdout) console.log(result.stdout);
  if (result.stderr) console.log(result.stderr);
  const passed = result.status === 0 && fs.existsSync(output);
  console.log(label + ': ' + (passed ? 'PASS' : 'FAIL'));
  return passed;
}
try {
  const direct = probe('DIRECT', spawnSync, native);
  const shim = probe('WRAPPER', crossSpawn.sync, wrapper);
  console.log('\nSUMMARY: DIRECT=' + (direct ? 'PASS' : 'FAIL') + ' WRAPPER=' + (shim ? 'PASS' : 'FAIL'));
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
