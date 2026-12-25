import { spawn, ChildProcess } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';

let detectorProcess: ChildProcess | null = null;
let currentConflictState = false;

function getDetectorExecutablePath(): string | null {
  const candidates = [
    process.resourcesPath ? path.join(process.resourcesPath, 'bin', 'fullscreenDetector.exe') : '',
    process.env.APP_ROOT ? path.join(process.env.APP_ROOT, 'electron', 'bin', 'fullscreenDetector.exe') : '',
    path.join(process.cwd(), 'electron', 'bin', 'fullscreenDetector.exe'),
    path.join(process.cwd(), 'release', 'win-unpacked', 'resources', 'bin', 'fullscreenDetector.exe')
  ];

  for (const p of candidates) {
    if (p && fs.existsSync(p)) {
      return p;
    }
  }

  return null;
}

export function startFullscreenDetection(onConflictChange: (isConflicting: boolean) => void) {
  if (detectorProcess) return;

  const exePath = getDetectorExecutablePath();
  if (!exePath) {
    console.warn('[FullscreenDetector] Executable not found');
    return;
  }

  try {
    const child = spawn(exePath, ['--pid', String(process.pid)], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });

    detectorProcess = child;

    let buffer = '';
    child.stdout?.on('data', (data: Buffer) => {
      buffer += data.toString();
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed === 'CONFLICT:1') {
          if (!currentConflictState) {
            currentConflictState = true;
            onConflictChange(true);
          }
        } else if (trimmed === 'CONFLICT:0') {
          if (currentConflictState) {
            currentConflictState = false;
            onConflictChange(false);
          }
        }
      }
    });

    child.on('error', (err) => {
      console.warn('[FullscreenDetector] Process error:', err);
      detectorProcess = null;
    });

    child.on('exit', () => {
      detectorProcess = null;
    });
  } catch (err) {
    console.warn('[FullscreenDetector] Failed to spawn:', err);
  }
}

export function stopFullscreenDetection() {
  if (detectorProcess) {
    try {
      detectorProcess.kill();
    } catch {
      // Ignore
    }
    detectorProcess = null;
    currentConflictState = false;
  }
}

export function isCurrentlyConflicting(): boolean {
  return currentConflictState;
}
