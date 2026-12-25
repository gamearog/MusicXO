# Windows 1.1.0 release checklist

## Completed

- [x] Compare the desktop source with the saved snapshot and check that experimental call playback and routing code are absent.
- [x] Build TypeScript, Vite and the unsigned x64 NSIS package. Verify the version, bundled uninstaller and all 88 extracted files against the unpacked application.
- [x] Launch the packaged app in an isolated profile. Compare the installed renderer, stylesheet and main process with the candidate. Capture eight [desktop views](../screenshots/README.md) from the installed app using a separate profile.
- [x] Search for ambient recordings, play, pause and seek. Check the queue and confirm that autoplay added ten recommendations.
- [x] Save a favorite, create a playlist and reopen the library. Check both layouts, including Casual at 900 × 600.
- [x] Check the Standard Lyrics and LineLyr controls and the no-lyrics state. Run the saved Hindi timing and romanization check and three Study Mode state-machine checks.
- [x] Match the Windows volume helper to loudness 0.4.2. Test checksum-based restoration and exclude the executable from Git.

## Before uploading an installer

- [ ] Check live synchronized words in both modes, including a seek. Verify next, previous, automatic advancement and playlist playback. Investigate the rejected range request observed during a long recording.
- [ ] Complete the [Windows acceptance and security review](PRODUCTION_READINESS.md), including installation, upgrade, uninstall, shortcuts, accessibility and display scaling.
- [ ] Review standalone redistribution of the volume helper and its embedded development path. Check third-party notices and provider terms for binary distribution.
- [ ] Confirm distribution terms and signing status. Rebuild and regenerate the final digest if any packaged files change.
- [ ] Confirm the release tag, filename and notes before uploading. Preserve the existing beta release.
