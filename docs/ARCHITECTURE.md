# Desktop architecture

MusicXO uses one Electron main process and a React renderer for the desktop window. A second, optional window displays compact playback controls. Both windows share a single playback session.

~~~mermaid
flowchart TD
    App["App.tsx · Normal or Casual"] --> Player["PlayerContext · queue and audio"]
    App --> Catalog["Catalog and search"]
    Player --> Lyrics["Lyrics providers and timing"]
    Player --> Store["Local profile"]
    Player <--> Bridge["preload.cjs · window.electronAPI"]
    Bridge <--> Main["Electron main process"]
    Main --> Resolver["Stream resolver and local proxy"]
    Main --> Windows["Windows helpers"]
    Main <--> Overlay["Floating overlay"]
~~~

## Process boundaries

| Component | Responsibility |
| --- | --- |
| [Main process](../electron/main.ts) | Creates windows, registers IPC handlers, manages the session and stops helpers on exit |
| [Preload](../electron/preload.cjs) | Exposes selected operations to the renderer through the Electron context bridge |
| [Application shell](../src/App.tsx) | Selects pages and layouts, including the separate overlay window |
| [Player context](../src/context/PlayerContext.tsx) | Owns the audio element, playback state, volume, queue and autoplay |
| [Local storage](../src/services/storage.ts) | Reads settings and restores library data and the queue |

The main window uses context isolation with Node integration disabled. Its web security setting is disabled for streaming. See the [security review](PRODUCTION_READINESS.md) before changing network handling or the preload bridge.

## Two layouts, one session

The Normal layout uses the [floating navigation bar](../src/components/FloatingNavPill.tsx), [mini player](../src/components/PlayerBar.tsx) and [full player](../src/components/FullScreenPlayer.tsx). The [Casual layout](../src/components/CasualTheme.tsx) places the library, current page and queue beside each other. Switching layouts changes which controls render while the player context retains the listening session.

The audio element supplies duration and position. The seek bar converts a pointer position into a fraction of the track. [Standard Lyrics](../src/components/SyncedLyricsView.tsx) and the [LineLyr timing adapter](../src/features/linelyr/timing/timingAdapter.ts) use the playback position to select lines or words. See [backend mechanics](BACKEND_MECHANICS.md) for provider selection and cache behavior.

## Floating controls

~~~mermaid
sequenceDiagram
    participant Player as Main window
    participant Main as Electron
    participant Island as Overlay
    Player->>Main: Playback state, position and duration
    Main->>Island: Update artwork and controls
    Island->>Main: Play, pause, seek or change track
    Main->>Player: Forward action
    Player->>Main: Updated playback state
~~~

The [overlay](../src/components/DynamicIslandOverlay.tsx) can remain visible while the main window is minimized. The main process controls placement and expansion. The overlay sends actions back to the main window instead of starting another audio element.

## Windows integration

[Fullscreen detection](../electron/fullscreenDetector.ts) observes foreground window state. [Study Mode](../electron/studyModeManager.ts) processes media events from the Windows watcher and the optional browser companion. [System volume](../electron/systemVolume.ts) invokes the native volume helper when synchronization is enabled.

## Build outputs

Vite builds the renderer into `dist` and the main process into `dist-electron`. The [Vite configuration](../vite.config.ts) copies the preload and icons. The [packaging configuration](../package.json) selects the ASAR contents and external resources. Follow the [Windows build guide](BUILD_AND_PACKAGING.md) to reproduce the package.
