export const providerError = (message, status = 502, retryAfter) =>
  Object.assign(new Error(message), { status, retryAfter });
export function fileId(value) {
  if (typeof value !== "string" || !value || value.length > 300 || /[\x00-\x20/\\?#]/.test(value))
    throw providerError("Invalid provider file identifier", 400);
  return encodeURIComponent(value);
}
export function retrySeconds(value, now = Date.now()) {
  const seconds = /^\d+$/.test(value || "")
    ? Number(value)
    : Math.ceil((Date.parse(value) - now) / 1000);
  return Number.isSafeInteger(seconds) && seconds > 0 ? seconds : 30;
}
export function privateTransferUrl(value, provider) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw providerError("Provider transfer address is invalid");
  }
  const host = url.hostname.toLowerCase();
  const permitted =
    provider === "drive"
      ? host === "www.googleapis.com" || host === "content.googleapis.com"
      : [
          "1drv.com",
          "files.1drv.com",
          "up.1drv.com",
          "onedrive.live.com",
          "storage.live.com",
          "sharepoint.com",
          "sharepoint-df.com",
        ].some((domain) => host === domain || host.endsWith("." + domain));
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.hash ||
    (url.port && url.port !== "443") ||
    !permitted
  )
    throw providerError("Provider transfer address is not permitted");
  return url.href;
}
export class ProviderHttp {
  constructor({
    provider,
    token,
    fetcher = fetch,
    onRequest = () => {},
    onThrottle = async () => {},
    readRetries = 1,
    retryBudgetMs = 1500,
    sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
  }) {
    this.provider = provider;
    this.token = token;
    this.fetcher = fetcher;
    this.onRequest = onRequest;
    this.onThrottle = onThrottle;
    this.readRetries = Math.min(2, Math.max(0, Number(readRetries) || 0));
    this.retryBudgetMs = Math.min(5000, Math.max(0, Number(retryBudgetMs) || 0));
    this.sleep = sleep;
  }
  async request(url, options = {}) {
    const safe =
      !options.method ||
      options.method === "GET" ||
      options.method === "HEAD" ||
      options.retrySafe === true;
    let waited = 0;
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.requestOnce(url, options);
      } catch (error) {
        const milliseconds = error.retryAfter ? error.retryAfter * 1000 : 250 * 2 ** attempt;
        if (
          !safe ||
          attempt >= this.readRetries ||
          ![429, 503].includes(error.status) ||
          waited + milliseconds > this.retryBudgetMs
        )
          throw error;
        waited += milliseconds;
        await this.sleep(milliseconds);
      }
    }
  }
  async requestOnce(
    url,
    { operation = "read", authenticated = true, acceptable = [], retrySafe, ...init } = {},
  ) {
    const headers = new Headers(init.headers);
    if (authenticated) headers.set("Authorization", "Bearer " + (await this.token()));
    const started = performance.now();
    let response;
    try {
      response = await this.fetcher(url, { ...init, headers, redirect: "manual" });
    } catch {
      throw providerError("Storage provider is unavailable. Retry later.", 503, 5);
    }
    this.onRequest({
      provider: this.provider,
      operation,
      status: response.status,
      headerMs: performance.now() - started,
    });
    if (response.status === 429 || response.status === 503) {
      const after = retrySeconds(response.headers.get("Retry-After"));
      await response.body?.cancel();
      await this.onThrottle(after);
      throw providerError("Storage provider is busy. Retry after the indicated delay.", 429, after);
    }
    if (response.status === 507) {
      await response.body?.cancel();
      throw providerError("Storage account quota is exhausted. Free space before retrying.", 507);
    }
    if (response.status === 403 && this.provider === "drive") {
      const error = await response.json().catch(() => ({}));
      if (
        error.error?.errors?.some((item) =>
          [
            "rateLimitExceeded",
            "userRateLimitExceeded",
            "downloadQuotaExceeded",
            "dailyLimitExceeded",
          ].includes(item.reason),
        )
      ) {
        const after = retrySeconds(response.headers.get("Retry-After"));
        await this.onThrottle(after);
        throw providerError("Drive is throttling delivery. Retry later.", 429, after);
      }
      if (
        error.error?.errors?.some((item) =>
          [
            "storageQuotaExceeded",
            "teamDriveFileLimitExceeded",
            "activeItemCreationLimitExceeded",
          ].includes(item.reason),
        )
      )
        throw providerError(
          "Google Drive storage quota is exhausted. Free space before retrying.",
          507,
        );
      throw providerError("Drive access was denied. Ask the studio to check the connection.", 403);
    }
    if (!response.ok && !acceptable.includes(response.status)) {
      await response.body?.cancel();
      throw providerError(
        response.status === 401
          ? "Reconnect the storage account."
          : "Storage provider rejected this operation.",
        response.status === 404
          ? 404
          : response.status === 412
            ? 409
            : response.status === 401
              ? 401
              : response.status >= 500
                ? 503
                : response.status,
      );
    }
    return response;
  }
  async json(url, options) {
    return (await this.request(url, options)).json();
  }
}
export function checkedMetadata(item) {
  const size = Number(item.size);
  if (!item.id || !Number.isSafeInteger(size) || size < 0)
    throw providerError("Provider returned invalid metadata");
  return {
    id: item.id,
    bytes: size,
    name: item.name,
    mime: item.mimeType || item.file?.mimeType || "application/octet-stream",
    version: String(item.version || item.eTag || ""),
    etag: item.eTag || null,
    parents: item.parents || (item.parentReference?.id ? [item.parentReference.id] : []),
    folder: !!item.folder || item.mimeType === "application/vnd.google-apps.folder",
    trashed: !!item.trashed,
  };
}
export function checkReadVersion(metadata, location) {
  if (
    metadata.trashed ||
    metadata.folder ||
    metadata.bytes !== Number(location.bytes) ||
    (location.provider_version && metadata.version !== location.provider_version)
  )
    throw providerError("This stored photograph changed. Ask the studio to verify it again.", 409);
}
