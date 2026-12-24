import { useEffect, useRef, useState } from "react";
import { Download, Image as ImageIcon, ScanLine } from "lucide-react";
import { formatBytes, processImage, type EncodedVariant, type VariantKey, validatePhoto } from "@/lib/images";

const LABELS: Record<VariantKey, string> = {
  thumbnail: "Thumbnail · up to 400px",
  medium: "Browsing · up to 800px",
  large: "Gallery viewer · up to 1600px",
  original: "Full-screen web copy · up to 2560px",
};
type Preview = EncodedVariant & { url: string };
type Result = { sourceName: string; sourceBytes: number; sourceUrl: string; variants: Preview[] };

export function WebpOptimizer() {
  const [result, setResult] = useState<Result>();
  const [selected, setSelected] = useState<VariantKey>("original");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const resultRef = useRef<Result | undefined>(undefined);
  const mounted = useRef(true);
  const input = useRef<HTMLInputElement>(null);

  function release(value?: Result) {
    if (!value) return;
    URL.revokeObjectURL(value.sourceUrl);
    value.variants.forEach(variant => URL.revokeObjectURL(variant.url));
  }
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; release(resultRef.current); };
  }, []);

  async function convert(file: File) {
    if (busy) return;
    setBusy(true);
    setError("");
    release(resultRef.current);
    resultRef.current = undefined;
    setResult(undefined);
    try {
      validatePhoto(file);
      const processed = await processImage(file);
      if (!mounted.current) return;
      const next = {
        sourceName: file.name, sourceBytes: file.size, sourceUrl: URL.createObjectURL(file),
        variants: processed.variants.map(variant => ({ ...variant, url: URL.createObjectURL(variant.blob) })),
      };
      resultRef.current = next;
      setResult(next);
      setSelected("original");
    } catch (cause) {
      if (mounted.current) setError(cause instanceof Error ? cause.message : "Could not convert this photo.");
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  const preview = result?.variants.find(variant => variant.key === selected);
  const savings = result && preview ? Math.round((1 - preview.blob.size / result.sourceBytes) * 100) : 0;

  return (
    <details className="studio-panel studio-webp-tool mb-6">
      <summary><ScanLine className="size-5 shrink-0 text-[#46604b]" aria-hidden /><span><strong>WebP converter & size optimizer</strong><small>Compare a local photo and its optimized web copy before uploading.</small></span></summary>
      <div className="mt-4">
        <p className="text-sm text-muted-foreground">Gallery uploads already use this same converter automatically. Images are processed on this device, with metadata removed and high-quality full-screen WebP copies preserved. This preview tool does not upload or modify your source file.</p>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label="Choose photo to convert" onChange={event => {
          const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (file) void convert(file);
        }} />
        <button type="button" className="studio-primary mt-3" disabled={busy} onClick={() => input.current?.click()}><ImageIcon className="size-4" aria-hidden /> {busy ? "Converting WebP…" : "Choose photo to compare"}</button>
        {busy && <p role="status" className="mt-2 text-sm text-muted-foreground">Preparing four sizes locally. Large photos may take a few seconds.</p>}
        {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
        {result && preview && <div className="mt-4 space-y-4">
          <label className="grid max-w-md gap-1 text-sm font-medium">WebP output size<select className="studio-field" value={selected} onChange={event => setSelected(event.target.value as VariantKey)}>{result.variants.map(variant => <option key={variant.key} value={variant.key}>{LABELS[variant.key]}</option>)}</select></label>
          <div className="studio-webp-comparison">
            <figure><img src={result.sourceUrl} alt="Source photograph preview" /><figcaption>Source · {formatBytes(result.sourceBytes)}</figcaption></figure>
            <figure><img src={preview.url} alt="Optimized WebP photograph preview" /><figcaption>WebP · {formatBytes(preview.blob.size)} · {preview.width} × {preview.height}</figcaption></figure>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium" aria-live="polite">{savings > 0 ? `${savings}% smaller than source` : savings < 0 ? "This copy is larger than the source; choose a smaller web size if appropriate." : "Approximately the same size as the source."}</p>
            <a className="studio-secondary" href={preview.url} download={result.sourceName.replace(/\.[^.]+$/, "") + "-" + selected + ".webp"}><Download className="size-4" aria-hidden /> Download WebP</a>
          </div>
          <p className="text-xs text-muted-foreground">Web copies are optimized for screens, not archival printing. WebP is lossy; compare faces and fine details before using a smaller version.</p>
        </div>}
      </div>
    </details>
  );
}
