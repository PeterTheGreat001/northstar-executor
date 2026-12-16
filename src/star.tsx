import type { SVGProps } from "react";

export interface SFIconProps extends SVGProps<SVGSVGElement> {
  size?: number;
  filled?: boolean;
}

function baseProps(
  size: number,
  props: SVGProps<SVGSVGElement>,
): SVGProps<SVGSVGElement> {
  return {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    "aria-hidden": true,
    ...props,
  };
}

/** Northstar emblem shared with the original planner. */
export function SFNorthstar({
  size = 24,
  filled = true,
  ...props
}: SFIconProps) {
  return (
    <svg {...baseProps(size, props)}>
      <circle
        cx="12"
        cy="12"
        r="9.5"
        fill={filled ? "currentColor" : "none"}
        fillOpacity={filled ? 0.14 : 0}
        stroke="currentColor"
        strokeOpacity={0.38}
        strokeWidth="1.35"
      />
      <path
        d="M12 3.6C12.55 8.1 15.9 11.45 20.4 12C15.9 12.55 12.55 15.9 12 20.4C11.45 15.9 8.1 12.55 3.6 12C8.1 11.45 11.45 8.1 12 3.6Z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <circle
        cx="12"
        cy="12"
        r="1.8"
        fill={filled ? "var(--canvas, #07080c)" : "currentColor"}
      />
    </svg>
  );
}
