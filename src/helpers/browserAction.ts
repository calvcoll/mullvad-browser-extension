import { action, browserAction } from 'webextension-polyfill';

// Chrome (MV3) renamed `browserAction` to `action`; Firefox (MV2) keeps `browserAction`.
// webextension-polyfill only wraps whichever of the two the current browser implements,
// so pick whichever is actually available instead of hardcoding one name.
export default (browserAction ?? action) as typeof browserAction;
