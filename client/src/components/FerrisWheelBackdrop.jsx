import { useMemo } from "react";
import { getFerrisSliceColors, getThemeDefinition } from "../styles/themes.js";

function buildWedgePath(startAngleDeg, endAngleDeg, radius = 100) {
  const toRad = (deg) => ((deg - 90) * Math.PI) / 180;
  const x1 = (radius * Math.cos(toRad(startAngleDeg))).toFixed(3);
  const y1 = (radius * Math.sin(toRad(startAngleDeg))).toFixed(3);
  const x2 = (radius * Math.cos(toRad(endAngleDeg))).toFixed(3);
  const y2 = (radius * Math.sin(toRad(endAngleDeg))).toFixed(3);
  const largeArc = endAngleDeg - startAngleDeg > 180 ? 1 : 0;
  return `M 0 0 L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z`;
}

export default function FerrisWheelBackdrop({
  theme = "classic",
  divisions = 2,
  spinning = true
}) {
  const def = getThemeDefinition(theme);

  const slices = useMemo(() => {
    const colors = getFerrisSliceColors(divisions, def);
    const step = 360 / colors.length;
    return colors.map((color, idx) => ({
      color,
      d: buildWedgePath(idx * step, (idx + 1) * step, 100)
    }));
  }, [divisions, def]);

  return (
    <div
      className={`ferris-backdrop ${spinning ? "spinning" : "paused"}`}
      data-testid="ferris-backdrop"
      data-divisions={divisions}
      data-theme-id={def.id}
      aria-hidden="true"
    >
      <svg
        className="ferris-wheel"
        viewBox="-100 -100 200 200"
        preserveAspectRatio="xMidYMid slice"
        shapeRendering="geometricPrecision"
      >
        {slices.map((slice, idx) => (
          <path key={idx} d={slice.d} fill={slice.color} />
        ))}
      </svg>
      <div className="ferris-vignette" />
    </div>
  );
}
