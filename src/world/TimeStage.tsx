import { memo, useEffect, useId, useRef, useState } from "react";
export type ClockReading = {
  hour: string;
  minute: string;
  second: string;
  date: string;
  offset: string;
};

type Style = "float" | "digital" | "analog";

export const styleOptions: { value: Style; label: string }[] = [
  { value: "float", label: "待机叠色" },
  { value: "digital", label: "精密数字" },
  { value: "analog", label: "极简表盘" },
];

const Digit = memo(function Digit({
  value,
  index,
}: {
  value: string;
  index: number;
}) {
  const last = useRef(value);
  const [previous, setPrevious] = useState<string | null>(null);

  useEffect(() => {
    if (last.current === value) return;
    const old = last.current;
    last.current = value;
    if (
      old === "-" ||
      document.hidden ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setPrevious(null);
      return;
    }
    setPrevious(old);
    const id = setTimeout(() => setPrevious(null), 680);
    return () => clearTimeout(id);
  }, [value]);

  return (
    <span
      className="standby-digit-slot"
      data-index={index}
      data-digit={value}
      data-rolling={previous !== null}
      aria-hidden="true"
    >
      <span className="standby-glyph-clip">
        {previous !== null && (
          <span className="standby-digit digit-out" key={"old" + previous}>
            {previous}
          </span>
        )}
        <span
          className={"standby-digit" + (previous !== null ? " digit-in" : "")}
          key={value}
        >
          {value}
        </span>
      </span>
    </span>
  );
});

const ChronometerDial = memo(function ChronometerDial({
  time,
  night,
}: {
  time: ClockReading | null;
  night: boolean;
}) {
  const uid = "ios-dial-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const h = Number(time?.hour || 0);
  const m = Number(time?.minute || 0);
  const s = Number(time?.second || 0);
  const dayMatch = time?.date.match(/(\d+)\s*日/);
  const dayNum = dayMatch ? dayMatch[1].padStart(2, "0") : "--";
  const accent = night ? "#ff6961" : "#ff9f0a";
  const numeralColor = night ? "#ff8a80" : "#f4f7fc";
  const majorTick = night
    ? "rgba(255, 130, 118, 0.85)"
    : "rgba(240, 245, 255, 0.88)";
  const minorTick = night
    ? "rgba(255, 110, 98, 0.28)"
    : "rgba(200, 214, 238, 0.28)";

  return (
    <svg className="ios-chronometer" viewBox="0 0 220 220" aria-hidden="true">
      <defs>
        <radialGradient id={`${uid}-face`} cx="36%" cy="26%" r="78%">
          <stop offset="0%" stopColor={night ? "#1c1114" : "#1b2232"} />
          <stop offset="58%" stopColor={night ? "#100a0d" : "#0f131d"} />
          <stop offset="100%" stopColor="#07090e" />
        </radialGradient>
        <linearGradient id={`${uid}-rim`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="rgba(255,255,255,0.34)" />
          <stop offset="45%" stopColor="rgba(255,255,255,0.08)" />
          <stop offset="100%" stopColor="rgba(100,210,255,0.18)" />
        </linearGradient>
      </defs>

      {/* Outer titanium glass ring & dial face */}
      <circle
        cx="110"
        cy="110"
        r="103"
        fill={`url(#${uid}-face)`}
        stroke={`url(#${uid}-rim)`}
        strokeWidth="1.5"
      />
      <circle
        cx="110"
        cy="110"
        r="96.5"
        fill="none"
        stroke="rgba(255,255,255,0.06)"
        strokeWidth="0.75"
      />

      {/* 60 precision rounded minute/hour ticks */}
      {Array.from({ length: 60 }, (_, i) => {
        const major = i % 5 === 0;
        return (
          <line
            key={i}
            x1="110"
            y1="18"
            x2="110"
            y2={major ? "28.5" : "23.5"}
            transform={`rotate(${i * 6} 110 110)`}
            stroke={major ? majorTick : minorTick}
            strokeWidth={major ? 2.1 : 1.1}
            strokeLinecap="round"
          />
        );
      })}

      {/* Sub-caption */}
      <text
        x="110"
        y="76"
        textAnchor="middle"
        fill={night ? "rgba(255,138,128,0.55)" : "rgba(225,234,248,0.46)"}
        fontSize="7.5"
        fontWeight="600"
        letterSpacing="2.2"
      >
        NORTHSTAR
      </text>

      {/* Apple Watch bold cardinal numerals (12, 6, 9) + pill date window at 3 */}
      <text
        x="110"
        y="53"
        textAnchor="middle"
        fill={numeralColor}
        fontSize="20"
        fontWeight="680"
      >
        12
      </text>
      <text
        x="110"
        y="180"
        textAnchor="middle"
        fill={numeralColor}
        fontSize="20"
        fontWeight="680"
      >
        6
      </text>
      <text
        x="46"
        y="117"
        textAnchor="middle"
        fill={numeralColor}
        fontSize="20"
        fontWeight="680"
      >
        9
      </text>

      {/* Date pill window at 3 o'clock */}
      <rect
        x="151"
        y="100.5"
        width="26"
        height="19"
        rx="6"
        fill="rgba(255,255,255,0.07)"
        stroke="rgba(255,255,255,0.14)"
        strokeWidth="0.8"
      />
      <text
        x="164"
        y="114"
        textAnchor="middle"
        fill={accent}
        fontSize="11.5"
        fontWeight="700"
        style={{ fontVariantNumeric: "tabular-nums" }}
      >
        {dayNum}
      </text>

      {/* Sculpted Apple Watch Hour Hand */}
      <g transform={`rotate(${(h % 12) * 30 + m * 0.5} 110 110)`}>
        <line
          x1="110"
          y1="110"
          x2="110"
          y2="96"
          stroke={numeralColor}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <rect
          x="106.4"
          y="60"
          width="7.2"
          height="38"
          rx="3.6"
          fill={numeralColor}
        />
        <rect
          x="108.4"
          y="65"
          width="3.2"
          height="22"
          rx="1.6"
          fill={night ? "#361315" : "#182030"}
          opacity="0.35"
        />
      </g>

      {/* Sculpted Apple Watch Minute Hand */}
      <g transform={`rotate(${m * 6 + s * 0.1} 110 110)`}>
        <line
          x1="110"
          y1="110"
          x2="110"
          y2="96"
          stroke={numeralColor}
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <rect
          x="107.2"
          y="34"
          width="5.6"
          height="64"
          rx="2.8"
          fill={numeralColor}
        />
      </g>

      {/* Signature International Orange Sweep Second Hand */}
      <g transform={`rotate(${s * 6} 110 110)`}>
        <line
          x1="110"
          y1="128"
          x2="110"
          y2="25"
          stroke={accent}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx="110" cy="110" r="4.4" fill={accent} />
        <circle cx="110" cy="110" r="1.8" fill="#090b10" />
      </g>
    </svg>
  );
});

export function TimeStage({
  time,
  style,
  night,
}: {
  time: ClockReading | null;
  style: Style;
  night: boolean;
}) {
  return (
    <div
      className={
        "clock-time standby-time" + (style === "analog" ? " is-analog" : "")
      }
      aria-label={
        time ? `${time.hour}:${time.minute}:${time.second}` : "时钟加载中"
      }
    >
      {style === "analog" ? (
        <ChronometerDial time={time} night={night} />
      ) : (
        <>
          {[time?.hour || "--", time?.minute || "--"].map((part, group) => (
            <span className="standby-pair" key={group}>
              {group === 1 && (
                <i className="standby-colon" aria-hidden="true">
                  <em />
                  <em />
                </i>
              )}
              <b className="standby-digits">
                {part.split("").map((n, i) => (
                  <Digit key={i} value={n} index={i} />
                ))}
              </b>
            </span>
          ))}
        </>
      )}
    </div>
  );
}
