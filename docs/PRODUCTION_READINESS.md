# Production review

Use the [candidate checklist](RELEASE_CHECKLIST.md) for recorded results. These steps describe the review process.

## Desktop security

- Check that the renderer has context isolation enabled and Node integration disabled. Review methods exposed by the CommonJS preload and validate IPC senders and arguments. Confirm packaged DevTools behavior with no development server URL.
- Review the explicit `webSecurity: false` setting, request and response header handling, remote artwork and navigation restrictions. Treat provider responses as untrusted. Disabled DevTools alone do not ensure security.
- Review the local media proxy, token handling and Study Mode event listener. Verify shutdown stops the watcher and closes listeners. Exclude signed URLs, profile data, private keys and session logs from release material.
- Compare the helper executables with reviewed sources. Record origin, licence and integrity information. Review extension permissions and tab data before enabling it.

## Windows acceptance test

Use a clean, disposable Windows x64 environment with a snapshot. Record the OS build and setup hash.

1. Check the icon, publisher, file version and signing status. Confirm cancellation leaves the machine unchanged. Verify the terms check box gates installation.
2. Install into a custom directory. Test Desktop and Start menu shortcuts and the displayed app name. Confirm the app starts without Node or development tools installed.
3. Exercise the [release checklist](RELEASE_CHECKLIST.md), including an authorized timed-lyrics track. Check keyboard navigation, display scaling, window resizing and media keys. Verify persisted preferences after restart.
4. Close MusicXO, remove it through Windows Settings and check shortcuts, uninstall registration, running helpers and remaining profile data. Restore the snapshot before testing upgrade behavior.

## Distribution

The saved configuration disables signing. Windows may warn about an unknown publisher. If signing is approved, use a secure signing environment and verify the resulting signatures. Recheck the final installer and regenerate checksums after any rebuild or signing step.
