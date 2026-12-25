# Security reporting

Use **Security → Report a vulnerability** on [the repository](https://github.com/gamearog/MusicXO/security) if private reporting is enabled. If unavailable, open a public issue asking the maintainer for a private channel without disclosing the vulnerability.

In private, include the affected version, Windows build, relevant settings, impact and minimal reproduction steps. Remove credentials, cookies, signed media URLs, listening history and local paths. Never attach a complete user profile.

The desktop app makes external media requests and uses local IPC and loopback services. The optional Study Mode extension can observe playback in browser tabs. Review its [instructions](browser-extension/README.md) before enabling it. The current renderer disables web security for streaming. This needs separate security review before wider distribution.
