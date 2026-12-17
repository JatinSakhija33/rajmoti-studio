import type { CSSProperties } from "react";

export type FrameFinish = "simple" | "acrylic" | "temple";

const SIZE_RATIO: Record<string, [number, number]> = {
  "8x12": [8, 12],
  "10x14": [10, 14],
  "12x18": [12, 18],
  "16x24": [16, 24],
  "18x24": [18, 24],
};

/**
 * A CSS-composed frame mockup around the real studio artwork / deity image.
 * It lets the unified PDP show a finish-specific preview (simple wood, glassless
 * acrylic or carved temple with canopy spotlights + brass ghanti) without
 * serving a separate page per size.
 */
export function FrameMockup({
  image,
  alt,
  finish,
  sizeCode = "12x18",
  label,
  nameplate,
  className = "",
}: {
  image: string;
  alt: string;
  finish: FrameFinish;
  sizeCode?: string;
  label?: string;
  nameplate?: string;
  className?: string;
}) {
  const [w, h] = SIZE_RATIO[sizeCode] || [12, 18];
  const ratio = `${w} / ${h}`;
  return (
    <div
      className={`frame-mockup frame-mockup--${finish} ${className}`}
      style={{ aspectRatio: ratio }}
      data-finish={finish}
      data-size={sizeCode}
    >
      {finish === "temple" && (
        <>
          <span className="frame-mockup__canopy" aria-hidden="true">
            <span className="frame-mockup__arch" />
            <span className="frame-mockup__spot frame-mockup__spot--left" />
            <span className="frame-mockup__spot frame-mockup__spot--right" />
            <span className="frame-mockup__beam frame-mockup__beam--left" />
            <span className="frame-mockup__beam frame-mockup__beam--right" />
            <span className="frame-mockup__chain frame-mockup__chain--left">
              <span className="frame-mockup__ghanti" />
            </span>
            <span className="frame-mockup__chain frame-mockup__chain--right">
              <span className="frame-mockup__ghanti" />
            </span>
          </span>
          <span className="frame-mockup__ledge" aria-hidden="true" />
        </>
      )}
      <div className="frame-mockup__body">
        <div className="frame-mockup__glass">
          <img src={image} alt={alt} loading="lazy" draggable={false} />
          {finish === "acrylic" && <span className="frame-mockup__gloss" aria-hidden="true" />}
        </div>
        {nameplate && finish === "temple" && (
          <span className="frame-mockup__plate">{nameplate}</span>
        )}
      </div>
      {label && <span className="frame-mockup__badge">{label}</span>}
    </div>
  );
}

type ScaleFrame = { code: string; short: number; long: number; label: string };

const SCALE_FRAMES: ScaleFrame[] = [
  { code: "8x12", short: 8, long: 12, label: "8×12" },
  { code: "12x18", short: 12, long: 18, label: "12×18" },
  { code: "18x24", short: 18, long: 24, label: "18×24" },
];

/**
 * Living-room / mandir wall scale scene. Frames are drawn to the same scale
 * (7 px per inch) beside a 190 cm three-seater sofa so families can judge
 * whether 8×12 or 18×24 Temple suits their wall.
 */
export function WallScalePreview({
  image,
  alt,
  activeSize,
  activeFinish,
  nameplate,
  onSelectSize,
}: {
  image: string;
  alt: string;
  activeSize: string;
  activeFinish: FrameFinish;
  nameplate?: string;
  onSelectSize?: (sizeCode: string) => void;
}) {
  const sizes = SCALE_FRAMES.some((frame) => frame.code === activeSize)
    ? SCALE_FRAMES
    : [...SCALE_FRAMES, { code: activeSize, short: SIZE_RATIO[activeSize]?.[0] || 12, long: SIZE_RATIO[activeSize]?.[1] || 18, label: activeSize.replace("x", "×") }].sort((a, b) => a.long - b.long);

  return (
    <div className="wall-scale" role="group" aria-label="Wall scale preview comparing frame sizes next to a sofa">
      <div className="wall-scale__scene">
        <div className="wall-scale__shelf" aria-hidden="true">
          <span className="wall-scale__diya" />
          <span className="wall-scale__diya wall-scale__diya--second" />
        </div>
        <div className="wall-scale__frames">
          {sizes.map((frame) => {
            const height = Math.round(frame.long * 7.2);
            const width = Math.round(frame.short * 7.2);
            const isActive = frame.code === activeSize;
            const style: CSSProperties = { height, width, ["--frame-img" as string]: `url(${image})` };
            return (
              <button
                key={frame.code}
                type="button"
                onClick={() => onSelectSize?.(frame.code)}
                aria-pressed={isActive}
                aria-label={`Preview ${frame.label} inch frame${isActive ? " (selected)" : ""}`}
                className={`wall-scale__frame ${isActive ? "is-active" : ""}`}
                style={style}
              >
                <span className="wall-scale__art">
                  <img src={image} alt="" draggable={false} />
                </span>
                {isActive && activeFinish === "temple" && (
                  <span className="wall-scale__mini-canopy" aria-hidden="true">
                    <span className="wall-scale__mini-spot wall-scale__mini-spot--l" />
                    <span className="wall-scale__mini-spot wall-scale__mini-spot--r" />
                    <span className="wall-scale__mini-bell wall-scale__mini-bell--l" />
                    <span className="wall-scale__mini-bell wall-scale__mini-bell--r" />
                  </span>
                )}
                <span className="wall-scale__frame-label">
                  {frame.label}
                  {isActive && activeFinish === "temple" ? " · Temple" : isActive && activeFinish === "acrylic" ? " · Acrylic" : ""}
                </span>
              </button>
            );
          })}
        </div>
        <div className="wall-scale__sofa" aria-hidden="true">
          <span className="wall-scale__sofa-back" />
          <span className="wall-scale__sofa-seat" />
          <span className="wall-scale__sofa-arm wall-scale__sofa-arm--left" />
          <span className="wall-scale__sofa-arm wall-scale__sofa-arm--right" />
          <span className="wall-scale__sofa-leg wall-scale__sofa-leg--left" />
          <span className="wall-scale__sofa-leg wall-scale__sofa-leg--right" />
        </div>
        <div className="wall-scale__floor" aria-hidden="true" />
      </div>
      <p className="wall-scale__caption">
        Approx. to scale · 3-seater sofa shown ≈ 190 cm wide · {nameplate || alt}
      </p>
    </div>
  );
}
