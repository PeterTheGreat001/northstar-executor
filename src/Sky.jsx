import { useEffect, useRef } from "react";

// Deterministic alpine panorama. Draw once at each size. No remote imagery.
export default function Sky({ compact = false }) {
  const canvas = useRef(null);
  useEffect(() => {
    const node = canvas.current;
    let timer;
    const draw = () => {
      let seed = 8194;
      const r = () =>
        (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
      const ratio = Math.min(2, window.devicePixelRatio || 1),
        w = (node.width = Math.round(node.clientWidth * ratio)),
        h = (node.height = Math.round(node.clientHeight * ratio));
      if (!w || !h) return;
      const c = node.getContext("2d"),
        unit = Math.min(w, h),
        sx = w * (compact ? 0.73 : w < h ? 0.51 : 0.3),
        sy = h * (compact ? 0.26 : 0.27);
      const gradient = (y, y2, stops) => {
        const g = c.createLinearGradient(0, y, 0, y2);
        stops.forEach(([v, k]) => g.addColorStop(v, k));
        return g;
      };
      const glow = (x, y, size, col) => {
        let g = c.createRadialGradient(x, y, 0, x, y, size);
        g.addColorStop(0, col);
        g.addColorStop(1, "transparent");
        c.fillStyle = g;
        c.fillRect(x - size, y - size, 2 * size, 2 * size);
      };
      const dot = (x, y, s, k) => {
        c.fillStyle = k;
        c.beginPath();
        c.arc(x, y, s, 0, Math.PI * 2);
        c.fill();
      };
      const path = (pts, k, fill = true) => {
        c.beginPath();
        for (let [x, y] of pts) c.lineTo(x, y);
        if (fill) {
          c.fillStyle = k;
          c.fill();
        } else {
          c.strokeStyle = k;
          c.stroke();
        }
      };
      c.fillStyle = gradient(0, h, [
        [0, "#030b21"],
        [0.32, "#163763"],
        [0.52, "#576ca5"],
        [0.64, "#d6919c"],
        [0.73, "#ffb77e"],
        [1, "#0b1832"],
      ]);
      c.fillRect(0, 0, w, h);
      c.globalCompositeOperation = "screen";
      glow(sx, h * 0.61, w * 0.41, "#3679c688");
      glow(sx - w * 0.13, h * 0.63, unit * 0.33, "#ff87508a");
      for (let i = 0; i < w * 1.3; i++) {
        let x = r() * w,
          y = r() * h * 0.6;
        dot(
          x,
          y,
          (0.18 + r() ** 4 * 0.85) * ratio,
          "rgba(217,235,255," + r() * (1 - y / h) + ")",
        );
      }
      for (let i = 0; i < 8000; i++) {
        const u = r(),
          off = r() + r() + r() - 1.5,
          x = sx + (u - 0.5) * w * 0.8,
          y = h * (0.23 - u * 0.42 + off * 0.24);
        dot(x, y, r() * ratio * 0.58, "rgba(190,217,255," + r() * 0.38 + ")");
        if (i % 120 === 0) glow(x, y, r() * unit * 0.16, "#526c9d23");
      }
      const lines = [
        [-0.19, 0.05],
        [-0.12, -0.016],
        [-0.092, -0.13],
        [0, 0],
        [0.069, 0.023],
        [0.139, -0.035],
        [0.205, 0.086],
        [0.29, 0.067],
      ];
      const constellation = lines.map(([x, y]) => [
        sx + x * unit,
        sy + y * unit,
      ]);
      c.lineWidth = ratio * 0.7;
      path(constellation, "#9ccef957", false);
      constellation.forEach(([x, y]) => {
        dot(x, y, ratio * 1.55, "#ccedff");
        glow(x, y, ratio * 9, "#83b5fc99");
      });
      glow(sx, sy, unit * 0.135, "#6ca4ff9f");
      glow(sx, sy, unit * 0.035, "#b6e6ff");
      const s = Math.max(15 * ratio, unit * 0.038);
      path(
        [
          [sx - s * 0.8, sy],
          [sx - s * 0.08, sy - s * 0.07],
          [sx, sy - s * 1.35],
          [sx + s * 0.08, sy - s * 0.07],
          [sx + s * 0.8, sy],
          [sx + s * 0.08, sy + s * 0.07],
          [sx, sy + s * 1.35],
          [sx - s * 0.08, sy + s * 0.07],
        ],
        "#f7fcff",
      );
      c.globalCompositeOperation = "source-over";
      const ridge = (level, a, points, base, lit, snow) => {
        const heights = [];
        function segment(left, right, y1, y2, amp) {
          if (right - left <= 1) {
            heights[left] = y1;
            return;
          }
          const m = (left + right) >> 1,
            v = (y1 + y2) / 2 + (r() - 0.5) * amp;
          segment(left, m, y1, v, amp * 0.61);
          segment(m, right, v, y2, amp * 0.61);
        }
        for (let i = 1; i < points.length; i++)
          segment(
            Math.floor(points[i - 1][0] * w),
            Math.floor(points[i][0] * w),
            h * (level + points[i - 1][1] * a),
            h * (level + points[i][1] * a),
            a * h * 0.3,
          );
        const verts = heights.map((v, x) => [x, v]);
        path([...verts, [w, h], [0, h]], base);
        if (!lit) return;
        c.save();
        c.clip();
        for (
          let x = w - 1;
          x >= 0;
          x -= Math.max(1, Math.floor(r() * ratio * 2))
        ) {
          const y = heights[x],
            tilt = heights[Math.max(0, (x - 6 * ratio) | 0)] - y;
          if (tilt <= 0) continue;
          let dy = (0.04 + r() * 0.51) * a * h;
          c.globalAlpha = 0.14 + r() * 0.39;
          path(
            [
              [x, y],
              [x + 2 * ratio, y],
              [x - dy * (r() * 0.86 + 0.24), y + dy],
              [x - dy * 0.77, y + dy * 1.1],
            ],
            lit,
          );
          if (snow && y < h * (level - a * 0.3 + r() * 0.22 * a)) {
            c.globalAlpha = r() * 0.82;
            path(
              [
                [x, y],
                [x + 3 * ratio, y],
                [x - dy * 0.26, y + dy * 0.68],
                [x - dy * 0.31, y + dy * 0.22],
              ],
              snow,
            );
          }
        }
        c.restore();
      };
      ridge(
        0.7,
        0.13,
        [
          [0, -0.4],
          [0.12, -0.12],
          [0.2, -0.58],
          [0.3, -0.31],
          [0.38, -0.75],
          [0.48, -0.45],
          [0.56, -0.8],
          [0.8, -0.2],
          [1, -0.4],
        ],
        "#76678a",
        "#ffb698",
      );
      ridge(
        0.76,
        0.27,
        [
          [0, -0.6],
          [0.06, -0.48],
          [0.14, -0.73],
          [0.205, -0.42],
          [0.251, -0.67],
          [0.286, -0.85],
          [0.305, -0.77],
          [0.36, -1.11],
          [0.42, -0.69],
          [0.46, -0.77],
          [0.5, -0.54],
          [0.58, -0.28],
          [0.71, -0.85],
          [0.8, -0.46],
          [0.88, -0.91],
          [1, -0.35],
        ],
        gradient(h * 0.44, h * 0.79, [
          [0, "#23345b"],
          [0.8, "#353559"],
          [1, "#847a91"],
        ]),
        "#979abe",
        "#ffcfb9",
      );
      ridge(
        0.777,
        0.145,
        [
          [0, -0.95],
          [0.16, -0.5],
          [0.22, -0.33],
          [0.35, -0.18],
          [0.47, -0.6],
          [0.56, -0.45],
          [0.8, -0.88],
          [1, -0.3],
        ],
        "#242b4a",
        "#52577c",
      );
      const lake = Math.round(0.785 * h);

      c.fillStyle = gradient(lake, h, [
        [0, "#776a85"],
        [0.32, "#354369"],
        [1, "#08162c"],
      ]);
      c.fillRect(0, lake, w, h - lake);
      c.save();
      c.translate(0, lake * 2);
      c.scale(1, -1);
      c.globalAlpha = 0.36;
      c.drawImage(
        node,
        0,
        2 * lake - h,
        w,
        h - lake,
        0,
        2 * lake - h,
        w,
        h - lake,
      );
      c.restore();
      for (let i = 0; i < w * 1.5; i++) {
        const x = r() * w,
          y = r() ** 1.4;
        c.fillStyle = "rgba(200,208,250," + r() * 0.23 * (1 - y) + ")";
        c.fillRect(x, lake + y * (h - lake), r() * unit * 0.06, ratio * 0.55);
      }
      function shore(left, width, top, color) {
        const coords = [];
        for (let x = 0; x < width * w; x += ratio) {
          const t = x / (width * w),
            y = h * (top + (1 - t) ** 1.5 * -0.18 + Math.sin(t * 19) * 0.006),
            X = left ? x : w - x;
          const tree = (r() ** 2 * 0.091 + 0.006) * (1 - t) * unit;
          coords.push([X, y]);
          path(
            [
              [X - tree * 0.16, y + ratio],
              [X, y - tree],
              [X + tree * 0.16, y + ratio],
            ],
            color,
          );
        }
        path([...coords, [left ? 0 : w, h]], color);
      }
      shore(false, 0.54, 0.8, "#111e38");
      shore(true, 0.27, 0.825, "#0b172f");
      shore(false, 0.35, 0.95, "#081326");
      shore(true, 0.175, 0.94, "#071122");
    };
    draw();
    const obs = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(draw, 100);
    });
    obs.observe(node);
    return () => {
      obs.disconnect();
      clearTimeout(timer);
    };
  }, [compact]);
  return <canvas className="sky" ref={canvas} aria-hidden="true" />;
}
