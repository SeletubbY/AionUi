/**
 * @license
 * Copyright 2025 AionUi (aionui.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import { existsSync } from 'node:fs';
import * as path from 'node:path';

type EnvLike = NodeJS.ProcessEnv;

type SupplementPathOptions = {
  platform?: NodeJS.Platform;
  homeDir?: string;
  appDataDir?: string;
  localAppDataDir?: string;
  exists?: (dirPath: string) => boolean;
};

function getPathKey(env: EnvLike, platform: NodeJS.Platform): string {
  if (platform === 'win32') {
    return Object.keys(env).find((key) => key.toLowerCase() === 'path') || 'Path';
  }
  return 'PATH';
}

function splitPathList(value: string | undefined, delimiter: string): string[] {
  return (value || '')
    .split(delimiter)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function normalizeForCompare(value: string, platform: NodeJS.Platform): string {
  const normalized = path.normalize(value);
  return platform === 'win32' ? normalized.toLowerCase() : normalized;
}

function prependMissingPathEntries(
  currentPath: string | undefined,
  candidates: string[],
  platform: NodeJS.Platform,
  exists: (dirPath: string) => boolean
): string {
  const delimiter = platform === 'win32' ? ';' : ':';
  const currentEntries = splitPathList(currentPath, delimiter);
  const seen = new Set(currentEntries.map((entry) => normalizeForCompare(entry, platform)));
  const missing = candidates.filter((candidate) => {
    if (!candidate || !exists(candidate)) return false;
    const normalized = normalizeForCompare(candidate, platform);
    if (seen.has(normalized)) return false;
    seen.add(normalized);
    return true;
  });

  return [...missing, ...currentEntries].join(delimiter);
}

function getLikelyCliBinDirs(options: Required<Pick<SupplementPathOptions, 'platform'>> & SupplementPathOptions): string[] {
  const { platform, homeDir, appDataDir, localAppDataDir } = options;
  const home = homeDir || '';
  const dirs: string[] = [];

  if (platform === 'win32') {
    if (localAppDataDir) dirs.push(path.join(localAppDataDir, 'Microsoft', 'WindowsApps'));
    if (appDataDir) dirs.push(path.join(appDataDir, 'npm'));
  }

  if (home) {
    dirs.push(
      path.join(home, '.grok', 'bin'),
      path.join(home, '.codex', 'bin'),
      path.join(home, '.local', 'bin'),
      path.join(home, '.bun', 'bin'),
      path.join(home, '.cargo', 'bin'),
      path.join(home, '.deno', 'bin')
    );
  }

  return dirs;
}

/**
 * GUI-launched apps often inherit a stale or truncated PATH. On Windows this
 * can hide user-installed CLIs such as `grok` from the backend even though
 * they work in PowerShell. Patch the main process PATH before aioncore starts
 * so custom ACP command hydration sees the same common user bin locations.
 */
export function supplementCliToolPaths(env: EnvLike = process.env, options: SupplementPathOptions = {}): void {
  const platform = options.platform || process.platform;
  const pathKey = getPathKey(env, platform);
  const delimiter = platform === 'win32' ? ';' : ':';
  const homeDir = options.homeDir || env.USERPROFILE || env.HOME || '';
  const candidates = getLikelyCliBinDirs({
    platform,
    homeDir,
    appDataDir: options.appDataDir || env.APPDATA,
    localAppDataDir: options.localAppDataDir || env.LOCALAPPDATA,
  });
  const nextPath = prependMissingPathEntries(env[pathKey], candidates, platform, options.exists || existsSync);
  if (nextPath !== (env[pathKey] || '').split(delimiter).filter(Boolean).join(delimiter)) {
    env[pathKey] = nextPath;
  }
}
