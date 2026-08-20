import browserAction from '@/helpers/browserAction';
import { checkDomain } from '@/helpers/domain';
import { isLocalOrReservedIP } from '@/helpers/socksProxy/socksProxy';
import { ProxyDetails } from '@/helpers/socksProxy/socksProxy.types';
import { getActiveProxyDetails, getActiveTab } from '@/helpers/tabs';

export const updateCurrentTabProxyBadge = async () => {
  const activeTab = await getActiveTab();

  if (activeTab) {
    await updateTabProxyBadge(activeTab, await getActiveProxyDetails());
  }
};

export const updateTabProxyBadge = async (
  tab: browser.tabs.Tab,
  activeProxyDetails: ProxyDetails,
) => {
  const { id: tabId, url } = tab;
  const { excludedHosts } = await browser.storage.local.get('excludedHosts');
  const { hostProxiesDetails } = await browser.storage.local.get('hostProxiesDetails');
  const { globalProxyDetails } = await browser.storage.local.get('globalProxyDetails');
  const { randomProxyMode } = await browser.storage.local.get('randomProxyMode');

  const hostProxiesDetailsParsed = JSON.parse(hostProxiesDetails);
  const excludedHostsParsed = JSON.parse(excludedHosts);
  const globalProxyDetailsParsed = JSON.parse(globalProxyDetails);
  const randomProxyModeParsed = JSON.parse(randomProxyMode);

  const tabHost = new URL(url!).hostname;
  const { domain, fullHost, hasSubdomain } = checkDomain(tabHost);

  // Block for local/reserved IPs
  if (isLocalOrReservedIP(tabHost)) {
    browserAction.setTitle({ tabId, title: 'Local/Reserved IP - No proxy needed' });
    await setTabExtBadge(tab, false, false);
    return;
  }

  // 0. Check for random proxy mode
  if (randomProxyModeParsed) {
    // If it's random proxy mode, we show a shuffle icon on the badge
    const title = `Random proxy`;
    browserAction.setTitle({ tabId, title });
    await setTabExtBadge(tab, true, false, '🔀', true);
    return;
  }

  // 1. Check subdomain level
  if (hasSubdomain) {
    if (excludedHostsParsed.includes(fullHost)) {
      browserAction.setTitle({ tabId, title: `${fullHost} is set to never be proxied` });
      await setTabExtBadge(tab, false, true);
      return;
    }

    if (hostProxiesDetailsParsed[fullHost]?.socksEnabled) {
      const proxyDNSMessage = activeProxyDetails.proxyDNS ? 'DNS proxied' : 'DNS not proxied';
      const title = `${activeProxyDetails.city}, ${activeProxyDetails.country}\nServer: ${activeProxyDetails.server}\n${proxyDNSMessage}`;
      browserAction.setTitle({ tabId, title });
      await setTabExtBadge(tab, true, false, activeProxyDetails.countryCode);
      return;
    }
  }

  // 2. Check domain level
  if (excludedHostsParsed.includes(domain)) {
    browserAction.setTitle({ tabId, title: `${domain} is set to never be proxied` });
    await setTabExtBadge(tab, false, true);
    return;
  }

  if (hostProxiesDetailsParsed[domain]?.socksEnabled) {
    const proxyDNSMessage = activeProxyDetails.proxyDNS ? 'DNS proxied' : 'DNS not proxied';
    const title = `${activeProxyDetails.city}, ${activeProxyDetails.country}\nServer: ${activeProxyDetails.server}\n${proxyDNSMessage}`;
    browserAction.setTitle({ tabId, title });
    await setTabExtBadge(tab, true, false, activeProxyDetails.countryCode);
    return;
  }

  // 3. Check global proxy
  if (globalProxyDetailsParsed.socksEnabled) {
    const proxyDNSMessage = activeProxyDetails.proxyDNS ? 'DNS proxied' : 'DNS not proxied';
    const title = `${activeProxyDetails.city}, ${activeProxyDetails.country}\nServer: ${activeProxyDetails.server}\n${proxyDNSMessage}`;
    browserAction.setTitle({ tabId, title });
    await setTabExtBadge(tab, true, false, activeProxyDetails.countryCode);
    return;
  }

  // 4. Default: no proxy
  browserAction.setTitle({ tabId, title: 'Proxy not in use' });
  await setTabExtBadge(tab, false, false);
};

const setTabExtBadge = async (
  tab: browser.tabs.Tab,
  proxy = true,
  isExcluded = false,
  countryCode = 'P',
  randomProxyMode = false,
) => {
  const { id: tabId } = tab;

  if (isExcluded) {
    browserAction.setBadgeText({ text: '🚫', tabId });
    browserAction.setBadgeBackgroundColor({ color: '#ffd524', tabId });
    browserAction.setBadgeTextColor({ color: 'black', tabId });
  } else if (proxy) {
    browserAction.setBadgeText({ text: countryCode.toUpperCase(), tabId });
    browserAction.setBadgeBackgroundColor({ color: '#ffd524', tabId });
    browserAction.setBadgeTextColor({ color: 'black', tabId });
  } else if (randomProxyMode) {
    browserAction.setBadgeText({ text: countryCode, tabId });
  } else {
    browserAction.setBadgeText({ text: '', tabId });
  }
};
