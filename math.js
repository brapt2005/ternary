// Equilateral Triangle Geometry inside 600x540 viewBox
const side = 460;
const h = side * Math.sqrt(3) / 2;
const vA = { x: 300, y: 72 };               // Top (100% A)
const vB = { x: 300 - side / 2, y: 72 + h }; // Bottom-Left (100% B)
const vC = { x: 300 + side / 2, y: 72 + h }; // Bottom-Right (100% C)

// Convert barycentric (a, b, c summing to 1) to SVG (x, y)
function ternToXY(a, b, c) {
  return {
    x: a * vA.x + b * vB.x + c * vC.x,
    y: a * vA.y + b * vB.y + c * vC.y
  };
}

// Convert SVG (x, y) to barycentric (a, b, c)
function xyToTern(x, y) {
  const det = (vB.y - vC.y) * (vA.x - vC.x) + (vC.x - vB.x) * (vA.y - vC.y);
  const a = ((vB.y - vC.y) * (x - vC.x) + (vC.x - vB.x) * (y - vC.y)) / det;
  const b = ((vC.y - vA.y) * (x - vC.x) + (vA.x - vC.x) * (y - vC.y)) / det;
  const c = 1 - a - b;
  return { a, b, c };
}

function isInside(t) {
  return t.a >= -0.005 && t.b >= -0.005 && t.c >= -0.005;
}

function clampTern(t) {
  let a = Math.max(0, t.a);
  let b = Math.max(0, t.b);
  let c = Math.max(0, t.c);
  const sum = a + b + c;
  return { a: a / sum, b: b / sum, c: c / sum };
}

function getSVGCoords(svg, evt) {
  const pt = svg.createSVGPoint();
  pt.x = evt.clientX;
  pt.y = evt.clientY;
  return pt.matrixTransform(svg.getScreenCTM().inverse());
}

function createSVGEl(tag, attrs) {
  const ns = document.getElementById('diagram').namespaceURI;
  const el = document.createElementNS(ns, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
  return el;
}

// Convert an array of {x, y} points into a smooth SVG cubic Bezier path
function pointsToSmoothPath(pts, tension = 0.5) {
  if (pts.length < 2) return '';
  if (pts.length === 2) return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y}`;

  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i === 0 ? i : i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2 < pts.length ? i + 2 : i + 1];

    const cp1x = p1.x + (p2.x - p0.x) * tension / 3;
    const cp1y = p1.y + (p2.y - p0.y) * tension / 3;
    const cp2x = p2.x - (p3.x - p1.x) * tension / 3;
    const cp2y = p2.y - (p3.y - p1.y) * tension / 3;

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

// Project point P onto line segment AB; returns { dist, t, tern }
function projectOntoTieLine(pTern, aTern, bTern) {
  const P = ternToXY(pTern.a, pTern.b, pTern.c);
  const A = ternToXY(aTern.a, aTern.b, aTern.c);
  const B = ternToXY(bTern.a, bTern.b, bTern.c);

  const dx = B.x - A.x;
  const dy = B.y - A.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return { dist: Infinity, t: 0, tern: aTern };

  let t = ((P.x - A.x) * dx + (P.y - A.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t)); // Clamp between endpoints P1 and P2

  const projX = A.x + t * dx;
  const projY = A.y + t * dy;
  const dist = Math.hypot(P.x - projX, P.y - projY);

  const tern = {
    a: aTern.a * (1 - t) + bTern.a * t,
    b: aTern.b * (1 - t) + bTern.b * t,
    c: aTern.c * (1 - t) + bTern.c * t
  };
  return { dist, t, tern };
}


