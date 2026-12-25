# Windows 1.1.0 release verification

[Published build](https://github.com/gamearog/MusicXO/actions/runs/51806160956) · [Windows test run](https://github.com/gamearog/MusicXO/actions/runs/51805717200) · [Installer checks](../build/test-installer.ps1) · [Release notes](RELEASE_NOTES.md)

## Installer

- [x] Build Windows x64 with Node 24, Electron 44.5.1 and NSIS. Compile the volume helper from [source](../build/Volume.cs). Check read-only volume and mute reporting and invalid input handling.
- [x] Verify per-user silent installation to a custom folder on a fresh GitHub-hosted Windows runner. Check all 88 installed files against the unpacked build, both shortcut targets, registration, application process startup and removal.
- [x] Verify the SHA-256 of the published 1.0 beta, install it on the disposable runner and repeat the checks after upgrading to 1.1.0.
- [x] Check the saved source, dependency notices and existing distribution terms. The installer is unsigned. The release job verified the transferred artifact. A separate download from the public release matched the GitHub digest, release notes and SHA256SUMS.txt.

## Player

- [x] Exercise search, Play All in Liked Songs, next, previous, pause, seek, automatic advancement and queue expansion with ambient recordings in an isolated profile.
- [x] Create a playlist and reopen the library. Inspect Normal and Casual, including Casual at 900 × 600. Check the [eight desktop views](../screenshots/README.md).
- [x] Exercise the Standard Lyrics and LineLyr controls and unavailable-lyrics state. Test both timing algorithms at four positions, including backward seeking, using the existing Hindi romanization fixture. Run the three Study Mode state-machine checks.

## Limits

- Silent setup does not verify every interactive wizard page. Screen reader support, keyboard-only operation across all pages and separate Windows 10 and 11 installations need further coverage.
- Live synchronized lyrics on a provider track were not verified. The timing checks use the existing test fixture.
- An upstream server returned HTTP 403 for a range request during playback testing. The player retried with a different stream. Availability and seeking can vary by recording.
- See [security notes](../SECURITY.md) for the optional Study Mode listener and renderer settings.
