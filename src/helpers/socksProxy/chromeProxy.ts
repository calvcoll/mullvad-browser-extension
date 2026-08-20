import {
  ProxyDetailsMap,
  ProxyInfo,
  ProxyInfoMap,
  ProxyDetails,
} from '@/helpers/socksProxy/socksProxy.types';
import { SocksProxy } from '@/helpers/socksProxy/socksProxies.types';

// Chrome (MV3) has no `browser.proxy.onRequest` blocking hook (that's Firefox-only), so
// per-request routing can't be decided live from `browser.storage` the way
// `helpers/socksProxy/socksProxy.ts#handleProxyRequest` does it for Firefox. Instead, the
// same routing rules are compiled into a PAC script (`chrome.proxy.settings` with
// `mode: 'pac_script'`), regenerated whenever the relevant storage keys change
// (see helpers/proxyListeners.ts).
//
// Known differences from the Firefox implementation, inherent to the PAC approach:
// - No request-type information is available, so speculative/prefetch requests can't be
//   singled out and blocked the way `handleProxyRequest` does.
// - There's no way to know which tab/document a request belongs to, so the "match the
//   active tab's proxy" special-casing for the extension's own connectivity-check
//   requests doesn't apply; those requests are just routed by the normal host rules.
// - Domain matching walks the host's dot-separated suffixes rather than using a public
//   suffix list, so a configured entry for e.g. "example.co.uk" still matches
//   "www.example.co.uk", but an entry for "co.uk" itself (which Firefox's eTLD+1 lookup
//   would never produce anyway) would incorrectly match every ".co.uk" site.
// - Only literal IPv4 hosts are checked against private/reserved ranges; IPv6 literals
//   fall through to the normal host rules instead of always bypassing the proxy.

export interface ChromeProxyState {
  excludedHosts: string[];
  globalProxy: ProxyInfo;
  globalProxyDetails: ProxyDetails;
  hostProxies: ProxyInfoMap;
  hostProxiesDetails: ProxyDetailsMap;
  randomProxyMode: boolean;
  flatProxiesList: SocksProxy[];
}

function parseOr<T>(value: string | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

async function getProxyState(): Promise<ChromeProxyState> {
  const data = await browser.storage.local.get([
    'excludedHosts',
    'globalProxy',
    'globalProxyDetails',
    'hostProxies',
    'hostProxiesDetails',
    'randomProxyMode',
    'flatProxiesList',
  ]);

  return {
    excludedHosts: parseOr(data.excludedHosts, []),
    globalProxy: parseOr(data.globalProxy, {} as ProxyInfo),
    globalProxyDetails: parseOr(data.globalProxyDetails, { socksEnabled: false }),
    hostProxies: parseOr(data.hostProxies, {}),
    hostProxiesDetails: parseOr(data.hostProxiesDetails, {}),
    randomProxyMode: parseOr(data.randomProxyMode, false),
    flatProxiesList: parseOr(data.flatProxiesList, []),
  };
}

export function buildPacScript(state: ChromeProxyState): string {
  const randomList = state.randomProxyMode
    ? state.flatProxiesList.map((proxy) => ({
        host: proxy.ipv4_address,
        port: proxy.port,
      }))
    : [];

  // Only proxies that are actually enabled are worth shipping to the PAC script.
  const enabledHostProxies: ProxyInfoMap = {};
  for (const [host, details] of Object.entries(state.hostProxiesDetails)) {
    if (details.socksEnabled && state.hostProxies[host]) {
      enabledHostProxies[host] = state.hostProxies[host];
    }
  }

  const globalProxy = state.globalProxyDetails.socksEnabled ? state.globalProxy : null;

  // Data is baked into the script as JSON literals; FindProxyForURL below is plain,
  // sandboxed PAC JS with no access to extension APIs.
  return `
const DIRECT = "DIRECT";
const EXCLUDED = ${JSON.stringify(Object.fromEntries(state.excludedHosts.map((h) => [h, true])))};
const HOST_PROXIES = ${JSON.stringify(enabledHostProxies)};
const GLOBAL_PROXY = ${JSON.stringify(globalProxy)};
const RANDOM_MODE = ${JSON.stringify(state.randomProxyMode)};
const RANDOM_LIST = ${JSON.stringify(randomList)};
const randomAssignments = {};

function proxyInfoToPacString(proxy) {
  if (!proxy || !proxy.host || !proxy.port) return DIRECT;
  if (proxy.type === "socks4") return "SOCKS " + proxy.host + ":" + proxy.port + "; " + DIRECT;
  if (proxy.type === "https") return "HTTPS " + proxy.host + ":" + proxy.port + "; " + DIRECT;
  if (proxy.type === "http") return "PROXY " + proxy.host + ":" + proxy.port + "; " + DIRECT;
  // Default/expected case for Mullvad proxies: SOCKS5.
  return "SOCKS5 " + proxy.host + ":" + proxy.port + "; " + DIRECT;
}

function hostSuffixes(host) {
  const parts = host.split(".");
  const suffixes = [host];
  for (let i = 1; i < parts.length; i++) {
    suffixes.push(parts.slice(i).join("."));
  }
  return suffixes;
}

function isLocalOrReservedIPv4(host) {
  if (host === "localhost") return true;
  if (!/^\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}$/.test(host)) return false;
  return (
    isInNet(host, "10.0.0.0", "255.0.0.0") ||
    isInNet(host, "172.16.0.0", "255.240.0.0") ||
    isInNet(host, "192.168.0.0", "255.255.0.0") ||
    isInNet(host, "127.0.0.0", "255.0.0.0") ||
    isInNet(host, "169.254.0.0", "255.255.0.0") ||
    isInNet(host, "224.0.0.0", "240.0.0.0")
  );
}

function FindProxyForURL(url, host) {
  host = host.toLowerCase();

  if (host === "::1" || isLocalOrReservedIPv4(host)) {
    return DIRECT;
  }

  const suffixes = hostSuffixes(host);

  for (let i = 0; i < suffixes.length; i++) {
    if (EXCLUDED[suffixes[i]]) return DIRECT;
  }

  if (RANDOM_MODE) {
    if (RANDOM_LIST.length === 0) return DIRECT;
    if (!randomAssignments[host]) {
      randomAssignments[host] = RANDOM_LIST[Math.floor(Math.random() * RANDOM_LIST.length)];
    }
    return proxyInfoToPacString(randomAssignments[host]);
  }

  for (let i = 0; i < suffixes.length; i++) {
    if (HOST_PROXIES[suffixes[i]]) {
      return proxyInfoToPacString(HOST_PROXIES[suffixes[i]]);
    }
  }

  if (GLOBAL_PROXY) {
    return proxyInfoToPacString(GLOBAL_PROXY);
  }

  return DIRECT;
}
`;
}

export async function applyChromeProxySettings() {
  const state = await getProxyState();
  const pacScript = buildPacScript(state);

  await browser.proxy.settings.set({
    value: {
      mode: 'pac_script',
      pacScript: { data: pacScript },
    },
  });
}

export async function clearChromeProxySettings() {
  await browser.proxy.settings.clear({});
}
