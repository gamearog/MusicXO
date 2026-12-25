## What's in 1.1.0

This Windows x64 release includes the Normal and Casual layouts, playlist and queue controls, autoplay recommendations, Standard Lyrics, LineLyr and optional Study Mode. The installer includes third-party notices and builds its volume helper from source.

This is the stable snapshot from before Play Music in Calls. Experimental call audio routing is excluded.

## Installing or upgrading

1. Download **musicXO.Setup.1.1.0.exe** under Assets. The ZIP and TAR files contain source code.
2. In PowerShell, run `Get-FileHash .\musicXO.Setup.1.1.0.exe -Algorithm SHA256` and compare it with the published digest. This build is unsigned. Windows may display an unknown publisher warning.
3. Close MusicXO, run Setup and review the terms. Open MusicXO from the Start menu or desktop shortcut.

Targets Windows 10 and 11 x64. Streaming requires internet access. The installer includes Electron.

## Known limitations

- Providers may reject playback or seeking, particularly on long recordings. Word highlighting requires a matching timed lyrics source.
- Study Mode is off by default. When enabled, its local service can expose media status and titles to other software or web pages with local access. Leave it off if you need to keep that information private.
- The Windows checks cover silent installation, startup, shortcuts, removal and upgrade from the beta. Interactive setup, accessibility and live word synchronization have limited test coverage.
