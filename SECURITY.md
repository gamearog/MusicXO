# Security reporting

Use **Security → Report a vulnerability** on [the repository](https://github.com/gamearog/MusicXO/security) if private reporting is enabled. If unavailable, open a public issue asking the maintainer for a private channel without disclosing the vulnerability.

In private, include the affected version, Windows build, relevant settings, impact and minimal reproduction steps. Remove credentials, cookies, signed media URLs, listening history and local paths. Never attach a complete user profile.

The desktop app makes external media requests and uses local IPC and loopback services. The optional Study Mode extension can observe playback in browser tabs. Review its [instructions](browser-extension/README.md) before enabling it. The current renderer disables web security for streaming. This needs separate security review before wider distribution.

## Desktop security notes

Study Mode is off by default. When enabled, its local listener accepts browser events and exposes playback status, including media titles. It binds to the loopback interface but does not authenticate callers and has permissive cross-origin headers. Leave it disabled when handling private media or browsing untrusted sites.

The stream proxy uses a per-process token and restricts upstream hosts. The renderer uses context isolation with Node integration disabled, but web security is disabled for streaming. A full security audit is outstanding. Avoid sharing playback logs or signed URLs.
