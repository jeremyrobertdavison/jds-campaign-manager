// SPDX-License-Identifier: AGPL-3.0-only
// Temporary Electron Builder 26.18.0 workaround for NSIS 3.12 Windows wrapper quoting.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const URL = 'https://github.com/electron-userland/electron-builder-binaries/releases/download/nsis%401.2.1/nsis-bundle-3.12.tar.gz';
const SHA256 = '56997fdefe25e7928a1a68b4583d08b240b66cf660234053b20131a74cc082f4';
const BUILDER_VERSION = '26.18.0';
const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
function run(exe, args, options = {}) {
  const result = spawnSync(exe, args, { cwd: ROOT, stdio: 'inherit', shell: false, ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${path.basename(exe)} failed (${result.status ?? result.signal})`);
  return result.stdout;
}
async function main() {
  if (process.platform !== 'win32') throw new Error('This build requires Windows.');
  const args = process.argv.slice(2);
  if (args.length && !(args.length === 2 && args[0] === '--publish' && args[1] === 'never')) {
    throw new Error('Only the optional --publish never argument is supported. Publishing is always disabled.');
  }
  const npm = process.env.npm_execpath;
  if (!npm || !fs.existsSync(npm)) throw new Error('Run through npm run build:win.');
  const pkg = readJson(path.join(ROOT, 'package.json'));
  const builderRoot = path.join(ROOT, 'node_modules', 'electron-builder');
  const builder = readJson(path.join(builderRoot, 'package.json'));
  const builderLib = readJson(path.join(ROOT, 'node_modules', 'app-builder-lib', 'package.json'));
  if (builder.version !== BUILDER_VERSION || builderLib.version !== BUILDER_VERSION) {
    throw new Error('Electron Builder version changed; review the NSIS workaround before building.');
  }
  const cli = path.join(builderRoot, typeof builder.bin === 'string' ? builder.bin : builder.bin['electron-builder']);
  const local = process.env.LOCALAPPDATA;
  const systemRoot = process.env.SystemRoot;
  if (!local || !systemRoot) throw new Error('Windows environment is incomplete.');
  const tar = path.join(systemRoot, 'System32', 'tar.exe');
  if (!fs.existsSync(tar)) throw new Error('Windows built-in tar.exe is required.');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'JDCM-NSIS-'));
  try {
    const cache = path.join(local, 'JDCM-build-cache');
    fs.mkdirSync(cache, { recursive: true });
    const cached = path.join(cache, `nsis-1.2.1-${SHA256}.tar.gz`);
    let bytes;
    if (fs.existsSync(cached)) {
      bytes = fs.readFileSync(cached);
      if (hash(bytes) !== SHA256) throw new Error(`Cached NSIS archive failed checksum: ${cached}. Remove it manually and retry.`);
    } else {
      console.log('Downloading pinned NSIS toolset 1.2.1 from upstream...');
      const response = await fetch(URL, { signal: AbortSignal.timeout(180000) });
      if (!response.ok) throw new Error(`NSIS download failed: HTTP ${response.status}`);
      bytes = Buffer.from(await response.arrayBuffer());
      if (hash(bytes) !== SHA256) throw new Error('Downloaded NSIS archive failed SHA-256 verification.');
      try { fs.writeFileSync(cached, bytes, { flag: 'wx' }); }
      catch (err) { if (err.code !== 'EEXIST') throw err; }
    }
    const archive = path.join(temp, 'nsis.tar.gz');
    fs.writeFileSync(archive, bytes);
    console.log(`Verified NSIS archive SHA-256: ${SHA256}`);
    // Extract only the Windows subtree of the pinned, verified archive.
    const listing = run(tar, ['-tf', archive], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 8 * 1024 * 1024 });
    // Accept a Windows subtree at the archive root or inside a packaging directory.
    // Preserve the exact archive member spelling for tar; normalize only for checks.
    const entries = listing.split(/\r?\n/).filter(Boolean);
    const candidates = entries.filter(entry => /(?:^|[\\/])windows[\\/]Bin[\\/]makensis\.exe$/i.test(entry));
    if (candidates.length !== 1) {
      const relevant = entries.filter(entry => /makensis|windows/i.test(entry)).slice(0, 20);
      throw new Error(`Expected one Windows Bin/makensis.exe entry, found ${candidates.length}. Archive sample:\n${(relevant.length ? relevant : entries.slice(0, 20)).join('\n')}`);
    }
    const entry = candidates[0];
    const subtree = entry.replace(/[\\/]Bin[\\/]makensis\.exe$/i, '');
    const normalized = subtree.replace(/\\/g, '/').replace(/^\.\//, '');
    const parts = normalized.split('/');
    if (parts.some(part => !part || part === '.' || part === '..' || /[:\x00-\x1f]/.test(part))) {
      throw new Error(`Unsafe NSIS archive directory: ${subtree}`);
    }
    console.log(`Located NSIS Windows archive subtree: ${subtree}`);
    run(tar, ['-xf', archive, '-C', temp, subtree]);
    const nsis = path.join(temp, ...parts);
    const compiler = path.join(nsis, 'Bin', 'makensis.exe');
    for (const item of [compiler, path.join(nsis, 'nsisconf.nsh'), path.join(nsis, 'Plugins', 'x86-unicode'), path.join(nsis, 'Stubs')]) {
      if (!fs.existsSync(item)) throw new Error(`Missing required NSIS component: ${item}`);
    }
    const env = { ...process.env, NSISDIR: nsis, ELECTRON_BUILDER_NSIS_DIR: nsis, ELECTRON_BUILDER_NSIS_RESOURCES_DIR: nsis };
    const version = run(compiler, ['/VERSION'], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
    if (version !== 'v3.12') throw new Error(`Unexpected compiler version: ${version}`);
    console.log(`Verified compiler: ${version} (${compiler})`);
    run(process.execPath, [npm, 'run', 'build']);
    const installer = path.join(ROOT, 'dist', `JDCM-Setup-${pkg.version}-x64.exe`);
    // Avoid reporting an installer from an earlier build as a new success.
    if (fs.existsSync(installer)) fs.unlinkSync(installer);
    run(process.execPath, [cli, '--win', '--x64', '--publish', 'never', '-c.toolsets.nsis=0.0.0', '-c.nsis.packElevateHelper=false'], { env });
    const stat = fs.statSync(installer);
    if (!stat.isFile() || !stat.size) throw new Error('Expected installer was not generated.');
    const source = fs.readFileSync(path.join(ROOT, 'THIRD_PARTY_NOTICES.md'));
    const packaged = fs.readFileSync(path.join(ROOT, 'dist', 'win-unpacked', 'resources', 'THIRD_PARTY_NOTICES.md'));
    if (!source.equals(packaged)) throw new Error('Packaged third-party notices do not match the source.');
    if (fs.existsSync(path.join(ROOT, 'dist', 'win-unpacked', 'resources', 'elevate.exe'))) throw new Error('Unexpected elevation helper in unpacked application.');
    console.log(`\nInstaller: ${installer}\nBytes: ${stat.size}\nSHA-256: ${hash(fs.readFileSync(installer))}\nBUILD PASS (not release approval)`);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  }
}
main().catch(error => { console.error(`BUILD FAILED: ${error.message}`); process.exitCode = 1; });
