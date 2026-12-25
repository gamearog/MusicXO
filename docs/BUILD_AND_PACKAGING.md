# Build MusicXO for Windows

Use a clean Windows x64 checkout with Node.js 24 and npm on PATH. Run commands at the repository root. The lockfile records the dependency versions. The local candidate used the saved dependency tree with Electron 44.5.1 and Electron Builder 26.15.3.

~~~powershell
npm ci
./build/prepare-volume.ps1
npm run build
npx --no-install electron-builder --win nsis --x64 --publish never
~~~

The setup-only command produces `release/musicXO Setup 1.1.0.exe`. To start a development session use `npm run dev`. For the full configured target set use `npm run dist -- --publish never`. Run the build before using `npm run pack` for an unpacked app.

The PowerShell preparation script verifies a local helper or extracts a checksum-pinned copy from loudness 0.4.2. Its embedded debug path and distribution rights remain under review. Keep this build local until cleared.

## What gets packaged

1. TypeScript checks the project. Vite bundles the renderer into `dist` and the main process into `dist-electron`. The preload plugin copies the CommonJS bridge and icons. Start with empty output directories to avoid stale code.
2. [package.json](../package.json) selects ASAR contents and copies the Windows helpers, optional browser extension, notices and licence texts into resources. The application ID is `com.musicxo.desktop`. Keep the helper binaries with the matching source snapshot.
3. [installer.nsh](../build/installer.nsh) adds the welcome and terms pages. The assisted installer allows a custom folder and requests Desktop and Start menu shortcuts. [Terms in RTF](../build/terms.rtf) and [plain text](../build/terms.txt) must stay aligned with the release terms.

## Verification

Check [release readiness](PRODUCTION_READINESS.md) before distribution. The current build is unsigned. Keep certificate material out of the repository. The blockmap, update metadata, portable output, intermediate archives and unpacked directory are local build products.

If npm cannot find node, check `Get-Command node,npm` and make sure the Node.js installation directory is on the current shell's PATH. If preload features fail, verify that the packaged preload file matches `electron/preload.cjs`.
