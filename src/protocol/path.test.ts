import { awayReason, parsePath, pathDetail, pathLabel, remoteOn } from './path';

describe('MOB-CONN-04 the path is shown', () => {
  it('mob-conn-04 names each path the link reports, and not connected', () => {
    expect(pathLabel('local')).toBe('On this network');
    expect(pathLabel('direct')).toBe('Direct');
    expect(pathLabel('relay')).toBe('Through the AIOS relay');
    expect(pathLabel(null)).toBe('Not connected');
    expect(pathLabel(undefined)).toBe('Not connected');
  });

  it('mob-conn-04 anything but the three paths is not connected', () => {
    expect(parsePath('local')).toBe('local');
    expect(parsePath('direct')).toBe('direct');
    expect(parsePath('relay')).toBe('relay');
    for (const bad of ['vpn', '', 'LOCAL', 1, null, undefined, {}]) {
      expect(parsePath(bad)).toBeNull();
      expect(pathLabel(parsePath(bad))).toBe('Not connected');
    }
  });

  it('mob-conn-04 the longer line never promises more than the path', () => {
    expect(pathDetail('relay')).toMatch(/relay cannot read/);
    expect(pathDetail('local')).not.toMatch(/relay/);
    expect(pathDetail(null)).toBe('Not connected to the computer.');
  });
});

describe('MOB-CONN-01 remote access as the computer says in hello (DEV-10)', () => {
  it('mob-conn-01 on only when hello names a relay', () => {
    expect(remoteOn({ api: 1, relays: ['https://relay-1.example.eu'] })).toBe(true);
    expect(remoteOn({ api: 1, relays: [] })).toBe(false);
    expect(remoteOn({ api: 1 })).toBe(false); // an older computer
    expect(remoteOn(null)).toBe(false);
    expect(remoteOn({ relays: 'https://relay-1.example.eu' })).toBe(false);
  });

  it('mob-conn-07 away and remote off says so; remote on gives the likely reasons', () => {
    expect(awayReason(false)).toMatch(/remote access is off/);
    expect(awayReason(true)).toMatch(/asleep, off or offline/);
    expect(awayReason(true)).not.toMatch(/remote access is off/);
  });
});
