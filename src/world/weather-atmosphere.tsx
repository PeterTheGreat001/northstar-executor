"use client";
import { useEffect, useRef } from "react";
import { skyRenderer } from "./weather-renderer";
export default function WeatherAtmosphere({
  scene,
  night,
  moving,
  code = 0,
}: {
  scene: string;
  night: boolean;
  moving: boolean;
  code?: number;
}) {
  const sky = useRef<HTMLCanvasElement>(null),
    particles = useRef<HTMLCanvasElement>(null),
    motion = useRef(moving),
    elapsed = useRef(0),
    control = useRef<(run: boolean) => void>(() => {});
  useEffect(() => {
    motion.current = moving;
    control.current(moving);
  }, [moving]);
  useEffect(() => {
    const canvas = sky.current,
      overlay = particles.current,
      host = canvas?.parentElement;
    if (!canvas || !overlay || !host) return;
    const ctx = overlay.getContext("2d");
    if (!ctx) return;
    let renderer = skyRenderer(canvas),
      frame = 0,
      w = 1,
      h = 1,
      last = 0,
      started = 0,
      offset = elapsed.current,
      dirty = true,
      lost = false;
    const rain = ["rain", "storm"].includes(scene),
      snow = scene === "snow",
      kind =
        {
          clear: 0,
          partly: 1,
          cloudy: 2,
          rain: 3,
          storm: 4,
          snow: 5,
          fog: 6,
          unknown: 7,
        }[scene] ?? 7;
    const random = (n: number) => {
      const v = Math.sin(n * 127.1 + 31.7) * 43758.5453;
      return v - Math.floor(v);
    };
    let surfaces: { left: number; right: number; top: number }[] = [];
    const paint = () => {
      if (!lost)
        renderer?.draw(
          canvas!.width,
          canvas!.height,
          elapsed.current,
          night,
          kind,
        );
      ctx.clearRect(0, 0, w, h);
      const t = elapsed.current;
      if (rain || snow) {
        const count = snow
          ? 42
          : [51, 53, 55, 56, 57].includes(code)
            ? 55
            : code === 65 || code === 82 || scene === "storm"
              ? 170
              : 105;
        for (let i = 0; i < count; i++) {
          const z = 0.2 + random(i + 21) * 0.8,
            speed = snow ? 13 + z * 22 : 250 + z * 380;
          let y = ((random(i + 5) * (h + 60) + t * speed) % (h + 60)) - 30,
            x =
              (((random(i + 74) * w -
                y * (snow ? 0.04 : 0.12) +
                Math.sin(t * 0.3 + i) * (snow ? 12 : 0)) %
                w) +
                w) %
              w;
          const hit = surfaces.find(
            (s) => x > s.left && x < s.right && y > s.top && y < s.top + 14,
          );
          if (hit && rain) {
            const age = (y - hit.top) / 14;
            ctx.strokeStyle = `rgba(215,237,255,${(1 - age) * 0.4 * z})`;
            ctx.lineWidth = 0.6;
            ctx.beginPath();
            ctx.moveTo(x - 4 * age, hit.top - age * 4);
            ctx.lineTo(x, hit.top);
            ctx.lineTo(x + 5 * age, hit.top - age * 3);
            ctx.stroke();
            continue;
          }
          if (surfaces.some((s) => x > s.left && x < s.right && y > s.top))
            continue;
          ctx.globalAlpha = snow ? 0.3 + z * 0.6 : 0.12 + z * 0.28;
          ctx.fillStyle = "#f3f8ff";
          ctx.strokeStyle = "#e0edfa";
          ctx.lineWidth = 0.3 + z * 0.8;
          ctx.beginPath();
          if (snow) {
            ctx.ellipse(x, y, 0.5 + z * 1.8, 0.5 + z * 1.2, 0, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.moveTo(x, y);
            ctx.lineTo(x - 1 - z, y + 5 + z * 11);
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
        for (const s of surfaces) {
          if (snow) {
            ctx.fillStyle = "#edf6fb99";
            ctx.beginPath();
            ctx.moveTo(s.left, s.top + 1);
            for (let x = s.left; x < s.right; x += 3)
              ctx.lineTo(x, s.top - 1.2 - Math.sin(x * 0.15) * 0.9);
            ctx.lineTo(s.right, s.top + 1);
            ctx.fill();
          } else {
            ctx.strokeStyle = "#d1eafb44";
            ctx.lineWidth = 0.65;
            ctx.beginPath();
            ctx.moveTo(s.left + 9, s.top);
            ctx.lineTo(s.right - 9, s.top);
            ctx.stroke();
          }
        }
      }
    };
    const resize = () => {
      w = host.clientWidth;
      h = host.clientHeight;
      const ratio = Math.min(
        1,
        (matchMedia("(pointer:coarse)").matches ? 224 : 360) / w,
      );
      canvas.width = Math.max(1, Math.round(w * ratio));
      canvas.height = Math.max(1, Math.round(h * ratio));
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      overlay.width = Math.round(w * dpr);
      overlay.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const r = host.getBoundingClientRect();
      surfaces = Array.from(
        host.querySelectorAll("[data-weather-surface]"),
      ).map((e) => {
        const b = e.getBoundingClientRect();
        return {
          left: b.left - r.left,
          right: b.right - r.left,
          top: b.top - r.top,
        };
      });
      dirty = true;
      paint();
    };
    const tick = (now: number) => {
      if (!motion.current) return;
      if (now - last >= 50) {
        elapsed.current = offset + (now - started) / 1000;
        last = now;
        paint();
        dirty = false;
      } else if (dirty) {
        paint();
        dirty = false;
      }
      frame = requestAnimationFrame(tick);
    };
    const contextLost = (e: Event) => {
        e.preventDefault();
        lost = true;
        host.dataset.sky = "fallback";
      },
      restore = () => {
        renderer = skyRenderer(canvas);
        lost = false;
        dirty = true;
        host.dataset.sky = renderer ? "volume" : "fallback";
        paint();
      };
    control.current = (run: boolean) => {
      cancelAnimationFrame(frame);
      last = 0;
      offset = elapsed.current;
      started = performance.now();
      if (run) frame = requestAnimationFrame(tick);
    };
    host.dataset.sky = renderer ? "volume" : "fallback";
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();
    control.current(motion.current);
    canvas.addEventListener("webglcontextlost", contextLost);
    canvas.addEventListener("webglcontextrestored", restore);
    return () => {
      control.current = () => {};
      cancelAnimationFrame(frame);
      ro.disconnect();
      renderer?.destroy();
      canvas.removeEventListener("webglcontextlost", contextLost);
      canvas.removeEventListener("webglcontextrestored", restore);
    };
  }, [scene, night, code]);
  return (
    <>
      <canvas ref={sky} className="weather-atmosphere" aria-hidden="true" />
      <canvas
        ref={particles}
        className="weather-precipitation"
        aria-hidden="true"
      />
    </>
  );
}
