# JDCM v0.0.1 — Testing foundation

The Vitest suite exercises the production storage module using temporary directories in the development Node runtime. It does not open the real application database. Keep the independent Electron compatibility and storage scripts as release gates; Node-only tests do not demonstrate Electron or packaged installer compatibility.

## Install and configure (Command Prompt, repository root)

```cmd
npm install --save-dev --save-exact vitest@latest
npm pkg set "scripts.test=vitest run" "scripts.test:watch=vitest" "scripts.test:sqlite=electron scripts/Test-JDCM-SQLite.cjs" "scripts.test:storage=electron scripts/Test-JDCM-Storage.cjs" "scripts.test:all=npm run typecheck && npm test && npm run test:sqlite && npm run test:storage"
```

Commit package.json and package-lock.json together after successful validation. Do not force peer dependency resolution if npm reports an incompatibility.

## Run

```cmd
npm test
npm run test:all
```

Initial expectation: five Vitest tests and both nine-check Electron suites pass, in addition to typechecking. The tests overlap intentionally to exercise the same storage logic under different runtimes. The prior UI and manual storage checks remain separate manual regression gates. GitHub Actions, installer creation and clean-machine testing are not part of this patch.
