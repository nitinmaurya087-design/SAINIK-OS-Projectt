export type Vec3 = [number, number, number];

const DEG2RAD = Math.PI / 180;

export function toVec(lon: number, lat: number): Vec3 {
  const phi = lat * DEG2RAD;
  const lam = lon * DEG2RAD;
  const cosPhi = Math.cos(phi);
  return [cosPhi * Math.sin(lam), Math.sin(phi), cosPhi * Math.cos(lam)];
}

export function rotate(v: Vec3, yaw: number, tilt: number): Vec3 {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const x1 = v[0] * cy - v[2] * sy;
  const z1 = v[0] * sy + v[2] * cy;

  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const y2 = v[1] * ct - z1 * st;
  const z2 = v[1] * st + z1 * ct;
  return [x1, y2, z2];
}

export function slerp(a: Vec3, b: Vec3, t: number): Vec3 {
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const omega = Math.acos(dot);
  if (omega < 1e-4) {
    return [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ];
  }
  const sinOmega = Math.sin(omega);
  const s0 = Math.sin((1 - t) * omega) / sinOmega;
  const s1 = Math.sin(t * omega) / sinOmega;
  return [s0 * a[0] + s1 * b[0], s0 * a[1] + s1 * b[1], s0 * a[2] + s1 * b[2]];
}

// Simplified continental & India landmass polygons (lon, lat) for crisp dotted-globe sampling
const LAND_POLYGONS: [number, number][][] = [
  // India & South Asia
  [
    [68, 24], [70, 29], [74, 34], [78, 35], [81, 31], [88, 28], [97, 28],
    [95, 22], [90, 22], [86, 20], [80, 13], [77.5, 8], [75, 12], [72.5, 19], [69, 22],
  ],
  // Eurasia
  [
    [-9, 37], [-9, 43], [-2, 48], [4, 52], [10, 56], [22, 60], [32, 69],
    [60, 70], [100, 74], [140, 70], [170, 66], [160, 55], [140, 48],
    [130, 38], [122, 31], [116, 22], [106, 12], [100, 14], [96, 22],
    [78, 35], [66, 36], [56, 26], [48, 30], [36, 34], [28, 41], [18, 40], [6, 43],
  ],
  // Arabian Peninsula
  [
    [35, 30], [48, 30], [59, 23], [54, 16], [44, 12.5], [39, 20],
  ],
  // Africa
  [
    [-17, 15], [-12, 28], [10, 37], [32, 31], [43, 12], [51, 12],
    [41, -2], [40, -15], [32, -26], [20, -35], [14, -22], [12, -6], [4, 5], [-8, 5],
  ],
  // North America
  [
    [-168, 66], [-140, 70], [-95, 72], [-65, 62], [-55, 48], [-70, 42],
    [-81, 26], [-90, 29], [-97, 22], [-88, 15], [-82, 9], [-95, 16],
    [-110, 24], [-124, 40], [-135, 58],
  ],
  // South America
  [
    [-78, 9], [-62, 10], [-50, 1], [-35, -6], [-40, -22], [-54, -34],
    [-67, -54], [-74, -52], [-72, -32], [-80, -5],
  ],
  // Australia
  [
    [114, -22], [130, -12], [143, -12], [153, -26], [149, -37], [136, -35], [116, -34],
  ],
  // Greenland
  [
    [-55, 62], [-42, 60], [-20, 72], [-30, 82], [-60, 80],
  ],
];

function pointInPoly(lon: number, lat: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function isLand(lon: number, lat: number): boolean {
  for (const poly of LAND_POLYGONS) {
    if (pointInPoly(lon, lat, poly)) return true;
  }
  return false;
}

export function landDots(sampleCount = 24000): Vec3[] {
  const dots: Vec3[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < sampleCount; i++) {
    const y = 1 - (i / (sampleCount - 1)) * 2;
    const radius = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    const x = Math.cos(theta) * radius;
    const z = Math.sin(theta) * radius;
    const lat = Math.asin(y) / DEG2RAD;
    const lon = Math.atan2(x, z) / DEG2RAD;
    if (isLand(lon, lat)) {
      dots.push([x, y, z]);
    }
  }
  return dots;
}

export function drawGlobe(
  ctx: CanvasRenderingContext2D,
  dots: Vec3[],
  cam: { cx: number; cy: number; r: number; yaw: number; tilt: number },
  landColor: string,
  dotSize: number,
  glowColor: string,
) {
  const { cx, cy, r, yaw, tilt } = cam;

  // Outer atmospheric glow
  const grad = ctx.createRadialGradient(cx, cy, r * 0.72, cx, cy, r * 1.18);
  grad.addColorStop(0, "transparent");
  grad.addColorStop(0.65, glowColor);
  grad.addColorStop(1, "transparent");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.18, 0, Math.PI * 2);
  ctx.fill();

  // Subtle sphere rim
  ctx.strokeStyle = glowColor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  // Landmass dots
  ctx.fillStyle = landColor;
  for (let i = 0; i < dots.length; i++) {
    const [x, y, z] = rotate(dots[i], yaw, tilt);
    if (z <= 0) continue;
    ctx.globalAlpha = 0.25 + 0.7 * z;
    ctx.fillRect(cx + x * r - dotSize * 0.5, cy - y * r - dotSize * 0.5, dotSize, dotSize);
  }
  ctx.globalAlpha = 1;
}
