const escapeXml = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

export function xmpSidecarFilename(originalFilename) {
  const base = String(originalFilename || "photo").replace(/\.[^/.]+$/, "");
  return `${base}.xmp`;
}

export function buildLightroomXmp({
  filename,
  assetId,
  sha256,
  rating = 5,
  label = "Green",
  subjects = [],
}) {
  const safeRating = Number.isInteger(rating) && rating >= 0 && rating <= 5 ? rating : 5;
  const tagLines = [...new Set(["Rajmoti-Genesis", ...subjects])]
    .filter(Boolean)
    .map((tag) => `          <rdf:li>${escapeXml(tag)}</rdf:li>`)
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="Rajmoti Genesis XMP Exporter 1.0">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description rdf:about=""
      xmlns:xmp="http://ns.adobe.com/xap/1.0/"
      xmlns:dc="http://purl.org/dc/elements/1.1/"
      xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/"
      xmp:Rating="${safeRating}"
      xmp:Label="${escapeXml(label)}"
      photoshop:Instructions="${escapeXml(`assetId=${assetId}; sha256=${sha256}; file=${filename}`)}">
      <dc:subject>
        <rdf:Bag>
${tagLines}
        </rdf:Bag>
      </dc:subject>
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>
`;
}
