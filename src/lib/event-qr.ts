import QRCode from "qrcode";
const escape = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export async function eventQrArtwork(
  code: string,
  name: string,
  date: string,
  origin = window.location.origin,
) {
  if (!/^[a-f0-9]{32}$/.test(code)) throw Error("Invalid permanent event code");
  const production = origin === "https://rajmotistudio.in";
  const publicUrl = (production ? "https://rajmotistudio.in" : origin) + "/e/" + code;
  const qr = await QRCode.toString(publicUrl, {
    type: "svg",
    margin: 4,
    errorCorrectionLevel: "M",
    color: { dark: "#203e2c", light: "#ffffff" },
  });
  const embedded = qr.replace("<svg ", '<svg x="80" y="150" width="440" height="440" ');
  const label = production ? "RAJMOTI STUDIO" : "TEST QR · PREVIEW ENVIRONMENT";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="730" viewBox="0 0 600 730"><rect width="600" height="730" fill="#faf7f1"/><text x="300" y="48" text-anchor="middle" font-family="Georgia,serif" font-size="26" fill="#203e2c">${label}</text><text x="300" y="93" text-anchor="middle" font-family="sans-serif" font-size="22" fill="#203e2c"${name.length > 36 ? ' textLength="500" lengthAdjust="spacingAndGlyphs"' : ""}>${escape(name)}</text><text x="300" y="126" text-anchor="middle" font-family="sans-serif" font-size="16">${escape(date)}</text>${embedded}<text x="300" y="633" text-anchor="middle" font-family="sans-serif" font-size="15">Scan to open the event</text><text x="300" y="665" text-anchor="middle" font-family="monospace" font-size="${publicUrl.length > 70 ? 8 : 11}">${escape(publicUrl)}</text></svg>`;
  return { svg, publicUrl, production };
}
export function downloadQrSvg(svg: string) {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "rajmoti-event-qr.svg";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export function printQrPdf(svg: string) {
  const popup = window.open("", "_blank");
  if (!popup) throw Error("Allow the print window to export vector PDF artwork.");
  popup.addEventListener("load", () => popup.print(), { once: true });
  popup.document.write(
    "<!doctype html><html><head><title>Rajmoti event QR</title><style>@page{size:A4;margin:15mm}body{margin:0;text-align:center}svg{width:150mm;height:auto}</style></head><body>" +
      svg +
      "</body></html>",
  );
  popup.document.close();
  // Browser Print → Save as PDF preserves the SVG QR paths and the quiet zone.
}

export async function downloadQrPng(svg: string) {
  const source = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(Error("QR rendering failed."));
      image.src = source;
    });
    const canvas = document.createElement("canvas");
    canvas.width = 1800;
    canvas.height = 2190;
    const context = canvas.getContext("2d");
    if (!context) throw Error("PNG rendering unavailable. Use SVG.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (value) => (value ? resolve(value) : reject(Error("QR export failed."))),
        "image/png",
      ),
    );
    const url = URL.createObjectURL(blob),
      anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "rajmoti-event-qr.png";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } finally {
    URL.revokeObjectURL(source);
  }
}
