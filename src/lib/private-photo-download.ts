export type PhotoDownloadOptions = {
  expectedBytes?: number;
  signal?: AbortSignal;
  fetcher?: (url: string, init: RequestInit) => Promise<Response>;
  onProgress?: (progress: {
    loaded: number;
    total: number;
    requests: number;
    retries: number;
  }) => void;
};
export async function downloadPrivatePhoto(
  url: string,
  options: PhotoDownloadOptions = {},
): Promise<{ blob: Blob; etag: string | null; requests: number; retries: number; bytes: number }> {
  const moduleUrl = new URL("/guest/photo-download.js", window.location.origin).href;
  const module = await import(/* @vite-ignore */ moduleUrl);
  return module.downloadPrivatePhoto(url, options);
}
