# MusicXO documentation

Start with the [user guide](../README.md) for installation, controls and screenshots.

| Guide | Use it for |
| --- | --- |
| [Backend mechanics](BACKEND_MECHANICS.md) | Track resolution, queue, lyrics and storage |
| [Screenshot gallery](../screenshots/README.md) | Normal and Casual desktop views |
| [Architecture](ARCHITECTURE.md) | Renderer, Electron, playback, IPC and local storage |
| [Build and packaging](BUILD_AND_PACKAGING.md) | Development, production compilation and Windows setup |
| [Release checks](RELEASE_CHECKLIST.md) | Installer results, remaining tests and publication gates |
| [Production review](PRODUCTION_READINESS.md) | Security review and clean-machine acceptance tests |
| [Release notes](RELEASE_NOTES.md) | Windows 1.1.0 installation and limitations |
| [Third-party notices](THIRD_PARTY_NOTICES.md) | Dependency licences, adapted code and provider references |
| [Terms](TERMS_AND_CONDITIONS.md) | Current use restrictions |

## Where settings live

Normal and Casual change the whole application. In the main settings, Lyrics & LineLyr controls the default lyrics mode. Standard Lyrics and LineLyr share the provider pipeline. Word-level results can include romanized text while retaining timestamps.

Liked tracks, custom playlists, queue, history and settings use local storage. Test with a fresh profile to avoid changing personal listening data. The [Study Mode companion](../browser-extension/README.md) is optional and must be installed separately.
