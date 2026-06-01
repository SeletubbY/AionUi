import { describe, expect, it } from 'vitest';

import { supplementCliToolPaths } from '@/process/utils/pathEnvironment';

describe('supplementCliToolPaths', () => {
  it('prepends existing Windows user CLI bins so GUI-launched backend can find custom commands', () => {
    const env = {
      Path: 'C:\\Windows\\System32',
      USERPROFILE: 'C:\\Users\\stan',
      APPDATA: 'C:\\Users\\stan\\AppData\\Roaming',
      LOCALAPPDATA: 'C:\\Users\\stan\\AppData\\Local',
    } as NodeJS.ProcessEnv;
    const existing = new Set(
      [
        'C:\\Users\\stan\\.grok\\bin',
        'C:\\Users\\stan\\AppData\\Roaming\\npm',
        'C:\\Users\\stan\\AppData\\Local\\Microsoft\\WindowsApps',
      ].map((p) => p.toLowerCase())
    );

    supplementCliToolPaths(env, {
      platform: 'win32',
      exists: (dirPath) => existing.has(dirPath.toLowerCase()),
    });

    expect(env.Path?.split(';').slice(0, 3)).toEqual([
      'C:\\Users\\stan\\AppData\\Local\\Microsoft\\WindowsApps',
      'C:\\Users\\stan\\AppData\\Roaming\\npm',
      'C:\\Users\\stan\\.grok\\bin',
    ]);
    expect(env.Path).toContain('C:\\Windows\\System32');
  });

  it('does not duplicate a path that already exists with different Windows casing', () => {
    const env = {
      Path: 'C:\\Users\\stan\\.GROK\\bin;C:\\Windows\\System32',
      USERPROFILE: 'C:\\Users\\stan',
    } as NodeJS.ProcessEnv;

    supplementCliToolPaths(env, {
      platform: 'win32',
      exists: (dirPath) => dirPath.toLowerCase() === 'c:\\users\\stan\\.grok\\bin',
    });

    expect(env.Path?.split(';').filter((entry) => entry.toLowerCase().includes('.grok\\bin'))).toHaveLength(1);
  });
});
