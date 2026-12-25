<div align="center">
  <img src="public/logo.png" width="88" alt="">
  <h1>MusicXO</h1>
  <p>A desktop music player for Windows with a live queue, synced lyrics and two ways to browse.</p>
  <p><a href="https://github.com/gamearog/MusicXO/releases/latest"><strong>Download MusicXO for Windows</strong></a> &nbsp; · &nbsp; <a href="screenshots/README.md">Screenshots</a> &nbsp; · &nbsp; <a href="docs/README.md">Documentation</a> &nbsp; · &nbsp; <a href="CHANGELOG.md">Changelog</a></p>
</div>

![Normal Home with mood filters, Trending Hits and album covers](screenshots/normal.png)

## Listen

Pick a mood on Home or search for a song, artist, album or playlist. The small player stays at the bottom while you browse. Open the artwork to see the full player, then use **Up Next** to check what follows. Autoplay can fill the queue with recommendations as it runs low.

![The full Normal player with album artwork, a waveform and playback controls](screenshots/player.png)

### Keep the queue in sight

Choose **Settings → Application Theme → Casual** for a three-column view. Your playlists stay on the left and the queue stays on the right. Drag a track to a playlist, or click the heart to save it to Liked Songs.

![Casual Home with the playlist sidebar, browsing area and queue](screenshots/casual.png)

### Follow the lyrics

In **Settings → Lyrics & LineLyr**, choose **Standard Lyrics** for scrolling lines or **LineLyr** for a connected word display. Adjust the motion, line opacity and border glow there. Word-by-word highlighting depends on the timing data available for each track. Some recordings have only plain text or no lyrics.

| Search | Settings |
| --- | --- |
| [![Search results for ocean waves](screenshots/results.png)](screenshots/results.png) | [![Normal theme appearance settings](screenshots/settings.png)](screenshots/settings.png) |

[See all eight views, including the queue, library and LineLyr controls →](screenshots/README.md)

## Install on Windows

**[MusicXO 1.1.0](https://github.com/gamearog/MusicXO/releases/tag/MusicXO_V1.1)** runs on Windows x64. The installer is unsigned. Check its SHA-256 against the checksum on the release page before you run it.

1. On Windows 10 or 11 x64, download [musicXO.Setup.1.1.0.exe](https://github.com/gamearog/MusicXO/releases/download/MusicXO_V1.1/musicXO.Setup.1.1.0.exe) and [SHA256SUMS.txt](https://github.com/gamearog/MusicXO/releases/download/MusicXO_V1.1/SHA256SUMS.txt).
2. Close MusicXO if it is running. Run Setup, review the terms and choose an installation folder. Launch MusicXO from Start or the desktop shortcut.
3. Use an internet connection for search, playback, artwork and lyrics. The installer includes Electron. You only need Node.js to build from source.

To uninstall, open Windows **Settings → Apps**, find MusicXO and choose **Uninstall**.

## Build from source

Use Windows x64, Node.js 24, npm and PowerShell. From the repository root, run the following commands.

~~~powershell
npm ci
./build/prepare-volume.ps1
npm run dev
~~~

The preparation script compiles the Windows volume helper from source. Run `npm run build` to type-check and bundle the app. See the [Windows packaging guide](docs/BUILD_AND_PACKAGING.md) for installer instructions.

| Project guide | What it covers |
| --- | --- |
| [Architecture](docs/ARCHITECTURE.md) | Electron, React, TypeScript, Tailwind CSS and Vite |
| [Backend mechanics](docs/BACKEND_MECHANICS.md) | Search, playback, stream delivery, storage and lyrics |
| [Study Mode](browser-extension/README.md) | Optional browser companion for lecture playback |
| [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) | Bug reports, proposals and private disclosures |

## Licence and content

The source is public. **A project licence is pending.** See the [current terms](build/terms.txt) and [third-party notices](docs/THIRD_PARTY_NOTICES.md). Music, lyrics and artwork remain subject to their respective rights and provider terms.
