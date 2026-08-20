import browserAction from '@/helpers/browserAction';
import { getProxyPermissions } from '@/helpers/permissions';
import { updateCurrentTabProxyBadge, updateTabProxyBadge } from '@/helpers/proxyBadge';
import { handleProxyRequest } from '@/helpers/socksProxy/socksProxy';
import {
  applyChromeProxySettings,
  clearChromeProxySettings,
} from '@/helpers/socksProxy/chromeProxy';
import { getActiveProxyDetails } from '@/helpers/tabs';

// Chrome (MV3) has no equivalent of Firefox's per-request `browser.proxy.onRequest` hook,
// so proxy routing is expressed as a PAC script instead - see helpers/socksProxy/chromeProxy.ts.
const needsPacProxy = !browser.proxy?.onRequest;

export const initProxyListeners = () => {
  // Will init listeners on extension start if permissions are granted
  initListeners();

  // Will monitor permissions changes and update proxy accordingly
  browser.permissions.onAdded.addListener(initListeners);
  browser.permissions.onRemoved.addListener(cleanListeners);

  if (needsPacProxy) {
    // Storage is the only source of truth for proxy routing on Chrome, since there's no
    // per-request hook to read it live from - regenerate the PAC script on every change.
    browser.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') return;
      const proxyRelevantKeys = [
        'excludedHosts',
        'globalProxy',
        'globalProxyDetails',
        'hostProxies',
        'hostProxiesDetails',
        'randomProxyMode',
      ];
      if (proxyRelevantKeys.some((key) => key in changes)) {
        initListeners();
      }
    });
  }
};

const initListeners = async () => {
  const proxyPermissionsGranted = await getProxyPermissions();

  if (proxyPermissionsGranted) {
    updateCurrentTabProxyBadge();

    // Initialize tab listeners
    browser.tabs.onActivated.addListener(handleActivedTab);
    browser.tabs.onUpdated.addListener(handleUpdatedTab);

    if (needsPacProxy) {
      await applyChromeProxySettings();
    } else {
      // Initialize proxy request listener
      browser.proxy.onRequest.addListener(handleProxyRequest, { urls: ['<all_urls>'] });
    }
  }
};

const cleanListeners = async () => {
  const proxyPermissionsGranted = await getProxyPermissions();

  if (!proxyPermissionsGranted) {
    // Clear the badge for all tabs
    // TODO Add a notification to warn the user the proxy has been deactivated
    const tabs = await browser.tabs.query({});
    for (const tab of tabs) {
      if (tab.id !== undefined) {
        browserAction.setBadgeText({ text: '', tabId: tab.id });
      }
    }

    // Remove tab listeners
    browser.tabs.onActivated.removeListener(handleActivedTab);
    browser.tabs.onUpdated.removeListener(handleUpdatedTab);

    if (needsPacProxy) {
      await clearChromeProxySettings();
    } else {
      // Remove proxy request listener
      browser.proxy.onRequest.removeListener(handleProxyRequest);
    }
  }
};

const handleActivedTab = async (activeInfo: browser.tabs._OnActivatedActiveInfo) => {
  const tab = await browser.tabs.get(activeInfo.tabId);
  updateTabProxyBadge(tab, await getActiveProxyDetails());
};

const handleUpdatedTab = async (
  _tabId: number,
  _changeInfo: browser.tabs._OnUpdatedChangeInfo,
  tab: browser.tabs.Tab,
) => {
  updateTabProxyBadge(tab, await getActiveProxyDetails());
};
