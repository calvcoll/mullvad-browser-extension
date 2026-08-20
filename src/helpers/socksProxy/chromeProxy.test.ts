import { describe, expect, it } from 'vitest';
import { buildPacScript, ChromeProxyState } from '@/helpers/socksProxy/chromeProxy';
import { ProxyInfoType } from '@/helpers/socksProxy/socksProxy.types';
import { SocksProxy } from '@/helpers/socksProxy/socksProxies.types';

// Minimal PAC sandbox: only the built-ins the generated script actually calls.
function isInNet(ip: string, netAddr: string, mask: string): boolean {
  const toInt = (addr: string) =>
    addr.split('.').reduce((acc, part) => (acc << 8) + Number(part), 0);
  const ipInt = toInt(ip) >>> 0;
  const netInt = toInt(netAddr) >>> 0;
  const maskInt = toInt(mask) >>> 0;
  return (ipInt & maskInt) === (netInt & maskInt);
}

function findProxyForURLFromScript(script: string): (url: string, host: string) => string {
  const factory = new Function('isInNet', `${script}\nreturn FindProxyForURL;`) as (
    isInNetFn: typeof isInNet,
  ) => (url: string, host: string) => string;
  return factory(isInNet);
}

const socksProxy = (overrides: Partial<SocksProxy> = {}): SocksProxy => ({
  online: true,
  hostname: 'se1-wg.mullvad.net',
  ipv4_address: '9.9.9.9',
  ipv6_address: '',
  port: 1234,
  location: {
    city: 'Stockholm',
    code: 'sto',
    country: 'Sweden',
    countryCode: 'se',
    longitude: 0,
    latitude: 0,
  },
  ...overrides,
});

const baseState: ChromeProxyState = {
  excludedHosts: [],
  globalProxy: { type: ProxyInfoType.socks, host: '', port: 0 },
  globalProxyDetails: { socksEnabled: false },
  hostProxies: {},
  hostProxiesDetails: {},
  randomProxyMode: false,
  flatProxiesList: [],
};

describe('buildPacScript', () => {
  it('bypasses the proxy for local and reserved IPs', () => {
    const findProxy = findProxyForURLFromScript(buildPacScript(baseState));

    expect(findProxy('http://localhost/', 'localhost')).toBe('DIRECT');
    expect(findProxy('http://x/', '127.0.0.1')).toBe('DIRECT');
    expect(findProxy('http://x/', '192.168.1.5')).toBe('DIRECT');
    expect(findProxy('http://x/', '10.0.0.1')).toBe('DIRECT');
  });

  it('routes direct when no proxy is configured', () => {
    const findProxy = findProxyForURLFromScript(buildPacScript(baseState));
    expect(findProxy('http://example.com/', 'example.com')).toBe('DIRECT');
  });

  it('routes to the global proxy when enabled', () => {
    const state: ChromeProxyState = {
      ...baseState,
      globalProxy: { type: ProxyInfoType.socks, host: '1.2.3.4', port: 1080 },
      globalProxyDetails: { socksEnabled: true },
    };
    const findProxy = findProxyForURLFromScript(buildPacScript(state));
    expect(findProxy('http://example.com/', 'example.com')).toBe('SOCKS5 1.2.3.4:1080; DIRECT');
  });

  it('prefers a per-host proxy over the global proxy, including for subdomains', () => {
    const state: ChromeProxyState = {
      ...baseState,
      globalProxy: { type: ProxyInfoType.socks, host: '1.2.3.4', port: 1080 },
      globalProxyDetails: { socksEnabled: true },
      hostProxies: { 'example.com': { type: ProxyInfoType.socks, host: '5.6.7.8', port: 1081 } },
      hostProxiesDetails: { 'example.com': { socksEnabled: true } },
    };
    const findProxy = findProxyForURLFromScript(buildPacScript(state));
    expect(findProxy('http://example.com/', 'example.com')).toBe('SOCKS5 5.6.7.8:1081; DIRECT');
    expect(findProxy('http://www.example.com/', 'www.example.com')).toBe(
      'SOCKS5 5.6.7.8:1081; DIRECT',
    );
  });

  it('ignores a per-host proxy that is disabled', () => {
    const state: ChromeProxyState = {
      ...baseState,
      hostProxies: { 'example.com': { type: ProxyInfoType.socks, host: '5.6.7.8', port: 1081 } },
      hostProxiesDetails: { 'example.com': { socksEnabled: false } },
    };
    const findProxy = findProxyForURLFromScript(buildPacScript(state));
    expect(findProxy('http://example.com/', 'example.com')).toBe('DIRECT');
  });

  it('excludes a host and its subdomains even when a global proxy is enabled', () => {
    const state: ChromeProxyState = {
      ...baseState,
      globalProxy: { type: ProxyInfoType.socks, host: '1.2.3.4', port: 1080 },
      globalProxyDetails: { socksEnabled: true },
      excludedHosts: ['example.com'],
    };
    const findProxy = findProxyForURLFromScript(buildPacScript(state));
    expect(findProxy('http://example.com/', 'example.com')).toBe('DIRECT');
    expect(findProxy('http://sub.example.com/', 'sub.example.com')).toBe('DIRECT');
  });

  it('assigns a sticky random proxy per host in random mode', () => {
    const state: ChromeProxyState = {
      ...baseState,
      randomProxyMode: true,
      flatProxiesList: [socksProxy()],
    };
    const findProxy = findProxyForURLFromScript(buildPacScript(state));
    const first = findProxy('http://example.com/', 'example.com');
    const second = findProxy('http://example.com/', 'example.com');
    expect(first).toBe('SOCKS5 9.9.9.9:1234; DIRECT');
    expect(second).toBe(first);
  });
});
