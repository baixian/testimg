const devProxyPrefix = "/__ai_image_proxy__";

function appendApiPath(apiBaseUrl: string, leafPath: string) {
  const normalized = apiBaseUrl.trim().replace(/\/+$/, "");

  if (normalized.endsWith(`/${leafPath}`)) {
    return normalized;
  }

  if (/\/v\d+$/i.test(normalized)) {
    return `${normalized}/${leafPath}`;
  }

  return `${normalized}/v1/${leafPath}`;
}

function getWindowLocation() {
  if (typeof window === "undefined") {
    return null;
  }

  return window.location;
}

function isLocalDevHostname(hostname: string) {
  return hostname === "localhost" || hostname === "127.0.0.1";
}

function isCrossOriginFromPage(endpoint: string) {
  const location = getWindowLocation();

  if (!location) {
    return false;
  }

  try {
    const pageUrl = new URL(location.href);
    const endpointUrl = new URL(endpoint, pageUrl);
    return endpointUrl.origin !== pageUrl.origin;
  } catch {
    return false;
  }
}

export function resolveImagesEndpoint(apiBaseUrl: string) {
  return appendApiPath(apiBaseUrl, "images/generations");
}

export function resolveChatEndpoint(apiBaseUrl: string) {
  return appendApiPath(apiBaseUrl, "chat/completions");
}

export function getBrowserRequestUrl(endpoint: string) {
  const location = getWindowLocation();

  if (!location) {
    return endpoint;
  }

  try {
    const pageUrl = new URL(location.href);
    const endpointUrl = new URL(endpoint, pageUrl);

    if (isLocalDevHostname(pageUrl.hostname) && endpointUrl.origin !== pageUrl.origin) {
      return `${pageUrl.origin}${devProxyPrefix}/${encodeURIComponent(endpointUrl.toString())}`;
    }

    return endpointUrl.toString();
  } catch {
    return endpoint;
  }
}

export function normalizeBrowserFetchError(endpoint: string, error: Error) {
  const location = getWindowLocation();

  if (!(error instanceof TypeError) || !location || !isCrossOriginFromPage(endpoint)) {
    return error.message;
  }

  if (isLocalDevHostname(location.hostname)) {
    return "当前接口不允许浏览器跨域直连。请使用 `npm run dev` 本地开发代理，或把该接口反向代理到同源路径。";
  }

  return "当前接口不允许浏览器跨域直连。请把该接口反向代理到同源路径，或改用支持 CORS 的 OpenAI 兼容接口。";
}

export const imageStudioDevProxyPath = devProxyPrefix;
