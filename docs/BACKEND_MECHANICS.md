# Backend mechanics

MusicXO runs on the desktop. There is no separate application server to deploy. The renderer requests catalog data and owns the playback session. The Electron main process resolves streams and talks to Windows. External services supply search results, audio, artwork and lyrics.

## From a search to a playing track

1. [SearchPage](../src/pages/SearchPage.tsx) sends the query and active filter to the [catalog service](../src/services/innertube.ts). The service converts provider results into the [track and collection types](../src/types/music.ts) used by Home, Search and Library.
2. [PlayerContext](../src/context/PlayerContext.tsx) selects the track and updates the queue position. A collection provides an ordered list. A single selection can seed an autoplay session.
3. The [preload bridge](../electron/preload.cjs) sends a stream request to [main.ts](../electron/main.ts). The [resolver](../electron/innertubeMain.ts) checks the stream cache, requests metadata through youtubei.js and selects an audio format. The cache distinguishes format and proxy options. Expired URLs need fresh resolution.
4. The renderer receives a stream location and media metadata. The audio element in the main window handles playback. Changes in its position drive the scrubber and timed lyrics. The overlay receives state updates and sends control actions back through IPC.

## Delivery and seeking

The resolver checks whether the upstream service can serve the requested byte range. Audio can reach the player directly or through the [local stream proxy](../electron/streamProxy.ts). The proxy registers temporary URLs in memory and serves bounded requests on the loopback interface. The proxy token and signed provider URLs are session data. Omit both from bug reports.

A result in Search only confirms that catalog metadata was available. Playback can still fail if the service rejects a range request, the URL expires or a track is unavailable in the listener's region. Report whether failure occurred on selection, during playback or after seeking.

## Queue and autoplay

The queue has an ordered list and a current index. The [recommendation engine](../src/services/recommendationEngine.ts) uses the selected track as a seed and filters repeat candidates against session history. As the remaining queue shrinks, PlayerContext can request another batch. Check the autoplay setting, current index and outstanding request when investigating missing recommendations.

## Lyrics

[The lyrics service](../src/services/lyrics.ts) checks a [track-specific cache](../src/services/lyrics/cache.ts) before contacting LRCLIB. A line-timed result can still be eligible for a word-timed match through the [YouLy+ adapter](../src/services/lyrics/youlyPlusProvider.ts). If neither supplies a usable match, the app can request plain text from Lyrics.ovh.

The [matcher](../src/services/lyrics/matcher.ts) considers track metadata. The [romanization module](../src/services/lyrics/romanizer/index.ts) processes supported scripts while retaining timings. Standard Lyrics and [LineLyr](../src/features/linelyr/index.ts) use the selected result. To diagnose a mismatch, compare title, artist, version and duration before checking the animation.

## Local data and Windows integration

- [Storage](../src/services/storage.ts) saves settings, liked tracks, custom playlists, queue state, playback history and searches in the local profile. The lyrics cache has a separate lifetime.
- [System volume](../electron/systemVolume.ts) uses a Windows helper. The [build preparation script](../build/prepare-volume.ps1) compiles [Volume.cs](../build/Volume.cs) locally. The executable is excluded from Git.
- [Study Mode](../electron/studyModeManager.ts) combines native media observations with optional browser events. The [state machine](../src/features/studyMode/engine/studyModeStateMachine.ts) tracks when the app paused playback and when a manual action should prevent automatic resume.

For details of the earlier implementation, see the [October 2026 technical audit](../BACKEND_MECHANICS.txt). It predates the current proxy, lyrics and Study Mode paths. Use the linked source for current behavior.
