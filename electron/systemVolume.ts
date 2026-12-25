import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import fs from 'node:fs';

const execFileAsync = promisify(execFile);

function getVolumeExecutablePath(): string | null {
  const candidates = [
    // 1. Packaged Electron extraResources
    process.resourcesPath ? path.join(process.resourcesPath, 'bin', 'volume.exe') : '',
    // 2. Project dev root
    process.env.APP_ROOT ? path.join(process.env.APP_ROOT, 'electron', 'bin', 'volume.exe') : '',
    // 3. Current working directory fallback
    path.join(process.cwd(), 'electron', 'bin', 'volume.exe'),
    // 4. Release win-unpacked resources fallback
    path.join(process.cwd(), 'release', 'win-unpacked', 'resources', 'bin', 'volume.exe')
  ];

  for (const p of candidates) {
    if (p && fs.existsSync(p)) {
      return p;
    }
  }

  return null;
}

export async function getSystemVolume(): Promise<number> {
  const exePath = getVolumeExecutablePath();
  if (!exePath) {
    console.warn('Volume executable not found, returning 50');
    return 50;
  }

  try {
    const { stdout } = await execFileAsync(exePath, []);
    const parts = stdout.trim().split(' ');
    const vol = parseInt(parts[0], 10);
    return isNaN(vol) ? 50 : vol;
  } catch (err) {
    console.warn('Failed to get system volume:', err);
    return 50;
  }
}

export async function setSystemVolume(volume: number): Promise<boolean> {
  const exePath = getVolumeExecutablePath();
  if (!exePath) return false;

  try {
    const clamped = Math.max(0, Math.min(100, Math.round(volume)));
    await execFileAsync(exePath, [String(clamped)]);
    return true;
  } catch (err) {
    console.warn('Failed to set system volume:', err);
    return false;
  }
}

export async function getSystemMuted(): Promise<boolean> {
  const exePath = getVolumeExecutablePath();
  if (!exePath) return false;

  try {
    const { stdout } = await execFileAsync(exePath, []);
    const parts = stdout.trim().split(' ');
    return parts[1] === '1';
  } catch {
    return false;
  }
}

export async function setSystemMuted(muted: boolean): Promise<boolean> {
  const exePath = getVolumeExecutablePath();
  if (!exePath) return false;

  try {
    await execFileAsync(exePath, [muted ? 'mute' : 'unmute']);
    return true;
  } catch {
    return false;
  }
}
