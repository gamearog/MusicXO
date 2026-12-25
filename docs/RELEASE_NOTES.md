# MusicXO 1.1.0 for Windows x64

Proposed tag `MusicXO_V1.1` · Unreleased

This build uses the stable snapshot from before the experimental Play Music in Calls work. That feature and its audio routing are excluded.

The desktop player includes Normal and Casual layouts, queue recommendations, saved playlists and Study Mode. Choose Standard Lyrics for scrolling lines or LineLyr for a connected word display. The Windows package now includes dependency notices.

## Installation

Download **musicXO Setup 1.1.0.exe** from the release assets when published. Verify its SHA-256 using PowerShell before running it.

~~~powershell
Get-FileHash -Algorithm SHA256 -LiteralPath ".\musicXO Setup 1.1.0.exe"
~~~

Expected SHA-256 for this unsigned candidate is `1E6E4F8E08E627D32E127BAD89C0F40D1F2BADEFD460259FE15DB981F4687BF0`.

Review the terms, choose an installation folder and launch from the Start menu. The target is Windows 10 or 11 x64. Streaming requires internet access. Music and lyrics availability can vary, and some tracks lack synchronized words. The browser companion is optional.

Clean-machine installation, shortcuts, uninstall and live synchronized lyrics still require verification. Redistribution review is pending.
