/* =====================================================================
   How the hardware works (#hardware, one at #hardware=<id>, both under the Catalogue): hinges, runners, wheels, shelf fixings,
   joints, handles and lights, each with a drawing that moves (hw-guide.js has the words and the makers' numbers).
   The drawings are cut through or seen from the side, in millimetres, from the part's own published sizes; what goes on inside a
   mechanism is simplified, and the page says so. A drawing is a function of the part (p) and how far its slider is (t, 0 to 1).
   ===================================================================== */
const HW_ICONS = { doors: DoorOpenIcon, drawers: GripHorizontalIcon, wheels: CircleDotIcon, shelves: RulerDimensionLineIcon, frames: FrameIcon, joints: BoltIcon, pulls: LightbulbIcon };
const HW_INK = { wood: '#e6d3b1', woodLine: '#a58a5c', door: '#d3b988', metal: '#c3cac7', dark: '#7d8884', wall: '#e3e1dc', wallLine: '#aaa69c', hole: '#fffdf8' };
const hwMix = (a, b, t) => a + (b - a) * t, hwPart = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));      // how far t is from a to b
const hwRad = (d) => d * Math.PI / 180;
/* Where the elbow of two bars, a long from A and b long from B, is: on side s of the line from A to B. Too far apart, they're straight. */
function hwElbow(A, B, a, b, s = 1) {
  const dx = B[0] - A[0], dy = B[1] - A[1], d = Math.max(1e-6, Math.hypot(dx, dy)), k = Math.min(d, a + b - 1e-6), x = (a * a - b * b + k * k) / (2 * k), h = Math.sqrt(Math.max(0, a * a - x * x));
  return [A[0] + (dx * x - s * dy * h) / d, A[1] + (dy * x + s * dx * h) / d];
}
/* A drawing's frame, w × h mm, and its pens, sized so they look alike whatever the drawing's scale: u is one 360th of its width. */
function HwSvg({ w, h, label, children }) {
  return <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} style={{ display: 'block' }}>{children}</svg>;
}
function hwPens(w) {
  const u = w / 360, line = { strokeWidth: 1.2 * u, strokeLinejoin: 'round' };
  const box = (fill, stroke) => (x, y, bw, bh, more = {}) => <rect x={x} y={y} width={bw} height={bh} fill={fill} stroke={stroke} {...line} {...more} />;
  const text = (x, y, s, more = {}) => <text x={x} y={y} fontSize={11.5 * u} fontFamily={K.font} fill={K.muted} textAnchor="middle" {...more}>{s}</text>;
  return {
    u, line, text,
    wood: box(HW_INK.wood, HW_INK.woodLine), door: box(HW_INK.door, HW_INK.woodLine), metal: box(HW_INK.metal, HW_INK.dark), hole: box(HW_INK.hole, HW_INK.woodLine), wall: box(HW_INK.wall, HW_INK.wallLine),
    dot: (x, y, r, more = {}) => <circle cx={x} cy={y} r={r} fill={HW_INK.metal} stroke={HW_INK.dark} {...line} {...more} />,
    bar: (pts, bw, col = HW_INK.dark) => <polyline points={pts.map(q => q.join(',')).join(' ')} fill="none" stroke={col} strokeWidth={bw} strokeLinecap="round" strokeLinejoin="round" />,
    // a size, from (x1, y1) to (x2, y2), with a tick at each end and its number beside its middle
    size: (x1, y1, x2, y2, s) => {
      const up = Math.abs(x2 - x1) < Math.abs(y2 - y1), k = 3.5 * u;
      return (
        <g>
          <path d={`M${x1} ${y1}L${x2} ${y2}M${x1 - k} ${y1 + k}l${2 * k} ${-2 * k}M${x2 - k} ${y2 + k}l${2 * k} ${-2 * k}`} stroke={K.accent} strokeWidth={1.1 * u} fill="none" />
          <text x={up ? x1 + 7 * u : (x1 + x2) / 2} y={up ? (y1 + y2) / 2 + 4 * u : y1 - 6 * u} fontSize={11.5 * u} fontFamily={K.mono} fontWeight="600" fill={K.accent} textAnchor={up ? 'start' : 'middle'}>{s}</text>
        </g>
      );
    },
    // which way something goes: an arrow from (x, y), dx and dy long
    arrow: (x, y, dx, dy) => {
      const d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, k = 6 * u, X = x + dx, Y = y + dy;
      return <path d={`M${x} ${y}L${X} ${Y}M${X - (ux * k - uy * k * 0.6)} ${Y - (uy * k + ux * k * 0.6)}L${X} ${Y}L${X - (ux * k + uy * k * 0.6)} ${Y - (uy * k - ux * k * 0.6)}`} fill="none" stroke={K.clay} strokeWidth={1.8 * u} strokeLinecap="round" strokeLinejoin="round" />;
    },
    // a countersunk screw pointing right from its head at (x, y): its length, thickness and head's width
    screw: (x, y, len, d, head, turn = 0, key) => (
      <g key={key} transform={`translate(${x} ${y}) rotate(${turn})`}>
        <path d={`M0 ${-head / 2}V${head / 2}L${head * 0.3} ${d * 0.32}H${len - d}L${len} 0L${len - d} ${-d * 0.32}H${head * 0.3}Z`} fill={HW_INK.metal} stroke={HW_INK.dark} {...line} />
        <path d={Array.from({ length: Math.max(3, Math.round((len * 0.68) / (d * 0.6))) }, (_, i) => { const X = len * 0.3 + i * d * 0.6; return X > len - d ? '' : `M${X} ${-d / 2}l${d * 0.3} ${d}`; }).join('')} stroke={HW_INK.dark} strokeWidth={1.1 * u} fill="none" />
      </g>
    ),
  };
}

/* ---------- The drawings ---------- */
/* A door's corner from above, its front towards you: the cabinet's side, the door turning on its hinge. */
function HwCupHinge({ p, t, label }) {
  const W = 260, H = 260, P = hwPens(W), F = 120, sx = 60, st = 18, sit = p.type === 'full' || p.type === 'half' ? p.type : 'inset', dt = 18;
  const a = hwRad(p.angle * t), x0 = { full: sx + 2, half: sx + st / 2 + 1, inset: sx + st + 2 }[sit], y0 = sit === 'inset' ? F : F + 2 + dt;
  const C = [x0, y0 - 12 * t], at = (u, v) => [C[0] + u * Math.cos(a) + v * Math.sin(a), C[1] + u * Math.sin(a) - v * Math.cos(a)];      // u along the door from its hinge edge, v in from its front
  const cup = (p.boring ? (p.boring[0] + p.boring[1]) / 2 : 0.005) * 1000, cw = p.cup * 1000, cd = (hwNum(p.cupDepth) || 0.012) * 1000, set = sit === 'inset' ? dt : 0;
  const A = [sx + st + 13, F - set - 14], B = at(cup + 13, dt - 6), E = hwElbow(A, B, 23, 23, -1), A2 = [A[0] + 5, A[1] - 9], B2 = at(cup + 24, dt - 7), E2 = hwElbow(A2, B2, 27, 27, -1);
  const turn = `translate(${C[0]} ${C[1]}) rotate(${p.angle * t})`, len = 150;
  return (
    <HwSvg w={W} h={H} label={label}>
      {P.wood(sx, 14, st, F - 14)}
      {sit === 'half' && <g transform={`translate(${2 * sx + st} 0) scale(-1 1)`} opacity=".45">{P.door(x0, F + 2, 60, dt)}</g>}
      <g transform={turn}>{P.door(0, -dt, len, dt)}{P.hole(cup, -dt, cw, cd)}{P.metal(cup, -dt - 1, cw, 2)}</g>
      {P.metal(sx + st, F - set - 62, 5, 50)}
      <path d={`M${sx + st + 5} ${F - set - 60}H${sx + st + 15}L${A[0] + 7} ${A[1] - 6}L${A[0]} ${A[1] + 3}H${sx + st + 5}Z`} fill={HW_INK.metal} stroke={HW_INK.dark} {...P.line} />
      {P.bar([A2, E2, B2], 3.2)}{P.bar([A, E, B], 3.2)}{[A, B, A2, B2].map((q, i) => <g key={i}>{P.dot(q[0], q[1], 2)}</g>)}
      {t < 0.02 && P.size(x0 + cup, F + (sit === 'inset' ? 0 : 20) + 22, x0 + cup + cw, F + (sit === 'inset' ? 0 : 20) + 22, hwMm(p.cup))}
      {P.text(sx - 6, 40, 'Side', { textAnchor: 'end' })}{t < 0.02 && P.text(x0 + 110, F - (sit === 'inset' ? dt : -2) - 7, 'Door')}
      {P.text(W - 8, 22, 'Inside, from above', { textAnchor: 'end' })}
    </HwSvg>
  );
}
function HwCentreHinge({ p, t, label }) {
  const W = 300, H = 232, P = hwPens(W), J = [150, 176], dt = 18, L = 128, a = 88 * t, cw = p.cup * 1000, cd = p.cupDepth * 1000, b = p.boring[0] * 1000;
  const leaf = (s) => <g transform={`translate(${J[0]} ${J[1]}) scale(${s} 1) rotate(${-a})`}>{P.door(1, 0, L, dt)}{P.hole(b, 0, cw, cd)}{P.metal(b, -1, cw, 2.5)}</g>;
  return (
    <HwSvg w={W} h={H} label={label}>
      {leaf(1)}{leaf(-1)}{P.bar([[J[0] - 12 * (1 - t), J[1] - 5 - 9 * t], [J[0], J[1] - 5 * (1 - t) - 4], [J[0] + 12 * (1 - t), J[1] - 5 - 9 * t]], 4)}
      {t < 0.02 && <>{P.text(60, J[1] - 10, 'First leaf')}{P.text(240, J[1] - 10, 'Second leaf')}{P.size(J[0] + b, J[1] + 42, J[0] + b + cw, J[1] + 42, hwMm(p.cup))}</>}
      {P.text(W - 6, 16, 'Inside, from above', { textAnchor: 'end' })}
    </HwSvg>
  );
}
function HwPiano({ p, t, label }) {
  const W = 240, H = 190, P = hwPens(W), y = 128, x = 86, bt = 18, k = p.knuckle * 1000, leaf = (p.width * 1000 - k) / 2, a = -95 * t;
  return (
    <HwSvg w={W} h={H} label={label}>
      {P.wood(14, y, x - 14.5, bt)}{P.wood(14, y + bt, bt, 38)}
      <g transform={`translate(${x} ${y - k / 2}) rotate(${a})`}>{P.door(0.5, k / 2, 112, bt)}{P.metal(1, k / 2 - 1.6, leaf, 1.6)}{P.screw(leaf * 0.55, k / 2 - 2, 15, 2.5, 5, 90)}</g>
      {P.metal(x - leaf - 1, y - 1.6, leaf, 1.6)}{P.screw(x - leaf * 0.55, y - 2, 15, 2.5, 5, 90)}{P.dot(x, y - k / 2, k / 2 + 0.6)}
      {t < 0.02 && <>{P.size(x - leaf - 1, y - 14, x + leaf + 1, y - 14, hwMm(p.width))}{P.text(168, y - 8, 'Lid')}</>}
      {P.text(50, y + bt + 14, 'Fixed strip', { textAnchor: 'start' })}
    </HwSvg>
  );
}
function HwLatch({ p, t, label }) {
  const W = 230, H = 130, P = hwPens(W), L = p.len * 1000, gap = p.gap * 1000, press = t < 0.25 ? t / 0.25 : 1 - hwPart(t, 0.25, 0.4), out = 34 * hwPart(t, 0.4, 1), x = 132 + gap - gap * press + out;
  return (
    <HwSvg w={W} h={H} label={label}>
      {P.wood(16, 14, 116, 18)}{P.metal(132 - L - 2, 32, L, 14)}{(p.holes || []).map(h => <g key={h}>{P.dot(132 - h * 1000, 39, 2.2, { fill: HW_INK.hole })}</g>)}
      {P.metal(130, 35, Math.max(1, x - 130), 8)}{P.door(x, 12, 18, 104)}{P.metal(x - 1, 33, 1.5, 12)}
      {t < 0.25 && P.arrow(x + 46, 39, -20, 0)}{t > 0.4 && P.arrow(x + 22, 39, 20, 0)}
      {t < 0.02 && P.size(130 - L, 62, 130, 62, hwMm(p.len))}{P.text(20, 27, 'Cabinet', { textAnchor: 'start' })}{P.text(x + 24, 108, 'Door', { textAnchor: 'start' })}
    </HwSvg>
  );
}
function HwFlapStay({ p, t, label }) {
  const W = 700, H = 460, P = hwPens(W), Fh = 330, x = 290, y = 400, a = hwRad(90 * t), A = [x - 90, y - 235], at = (u, v) => [x + u * Math.sin(a) - v * Math.cos(a), y - u * Math.cos(a) - v * Math.sin(a)];
  const B = at(170, 6), E = hwElbow(A, B, 152, 152, 1);
  return (
    <HwSvg w={W} h={H} label={label}>
      {P.wood(40, y - Fh - 18, x - 40, 18)}{P.wood(40, y, x - 40, 18)}{P.wood(40, y - Fh, 8, Fh)}
      <g transform={`translate(${x} ${y}) rotate(${90 * t})`}>{P.door(0, -Fh, 18, Fh)}</g>
      {P.bar([A, E], 11)}{P.bar([E, B], 7, HW_INK.metal)}{P.dot(A[0], A[1], 13)}{P.dot(E[0], E[1], 7)}{P.dot(B[0], B[1], 7)}
      {t < 0.98 && P.arrow(x + 40 + 40 * t, y - Fh * 0.9 * Math.cos(a * 0.9) - 10, 50, 40)}
      {P.text(150, y + 40, 'Cabinet, from the side')}{t > 0.9 && P.text(x + 190, y + 50, 'Level')}
    </HwSvg>
  );
}
function HwLidStay({ p, t, label }) {
  const W = 440, H = 400, P = hwPens(W), x = 80, y = 250, bt = 18, mid = (q) => (q[0] + q[1]) * 500, S = [x + mid(p.sideHoles), y + bt + p.pivotDown * 1000], u = mid(p.lidHoles), a = 90 * t;
  const L = [x + u * Math.cos(hwRad(a)) + 9 * Math.sin(hwRad(a)), y + bt - bt * Math.cos(hwRad(a)) + 9 * Math.cos(hwRad(a)) - u * Math.sin(hwRad(a)) + bt * Math.cos(hwRad(a)) * 1];
  const far = Math.hypot(S[0] - (x + 9), S[1] - (y + bt - u)), arm = far / 2 + 3, E = hwElbow(S, L, arm, arm, 1);
  return (
    <HwSvg w={W} h={H} label={label}>
      {P.wood(x - 60, y, 58, bt)}{P.wood(x - 60, y + bt, bt, 110)}<rect x={x - 42} y={y + bt} width={300} height={110} fill={HW_INK.wood} opacity=".35" />
      <g transform={`translate(${x} ${y}) rotate(${-a})`}>{P.door(0, 0, 236, bt)}</g>{P.dot(x, y, 4)}
      {P.metal(x + p.sideHoles[0] * 1000 - 8, S[1] - 6, (p.sideHoles[1] - p.sideHoles[0]) * 1000 + 16, 34)}
      {P.bar([S, E, L], 8)}{P.dot(S[0], S[1], 6)}{P.dot(L[0], L[1], 6)}{P.dot(E[0], E[1], 11)}
      {t < 0.02 && P.size(x, y - 14, x + p.lidHoles[0] * 1000, y - 14, hwMm(p.lidHoles[0]))}{P.text(x - 30, y - 10, 'Hinge')}{P.text(x + 215, y + bt + 100, 'Inside the side')}
    </HwSvg>
  );
}
/* Sliding doors: from the front, not to scale, and cut from front to back at the head and the foot, to scale (k: how many units a mm). */
function HwSliding({ p, t, label }) {
  const W = 400, H = 226, P = hwPens(W), hung = p.type === 'hung', bt = 18, k = 1.5, pitch = Math.max(p.pitch[0], p.pitch[1] === null ? 0 : p.pitch[1] + bt / 1000) * 1000;
  const X = 14, Y = 34, w = 170, h = 122, dw = w / 2 + 6, run = (w - dw - 12) * t, F = 232, top = 42, foot = 180, d = [0, 1].map(i => F + (p.front * 1000 + i * pitch) * k), th = bt * k, y1 = top + p.above * 1000 * k, y0 = foot - p.below * 1000 * k;
  const R = p.rail, rw = R.w * 1000 * k, rh = R.h * 1000 * k, far = d[1] + th, back = (i) => d[i] + th;
  // the big kit's flat rails: each one's front edge and where its track stands on it
  const flat = hung ? [] : [back(0) + R.behind * 1000 * k, back(0) + R.behind * 1000 * k + rw], track = hung ? [] : [flat[0] + R.track * 1000 * k, flat[1] + rw - R.track * 1000 * k], wr = hung ? 0 : p.wheels.dia * 500 * k;
  return (
    <HwSvg w={W} h={H} label={label}>
      {P.wood(X - 7, Y - 7, w + 14, h + 14)}<rect x={X} y={Y} width={w} height={h} fill={HW_INK.dark} opacity=".5" />
      {P.door(X + w - dw, Y + 5, dw, h - 7)}{P.metal(X, Y, w, 4)}{!hung && P.metal(X, Y + h - 3, w, 3)}
      <g transform={`translate(${run} 0)`}>{P.door(X, Y + 5, dw, h - 7)}{P.dot(X + 10, Y + h / 2, 5)}{t < 0.9 && P.arrow(X + 26, Y + h / 2, 30, 0)}</g>{t < 0.75 && P.dot(X + w - 10, Y + h / 2, 5)}
      {P.text(X + w / 2, Y + h + 26, 'From the front')}
      {P.wood(F - 6, top - 24, far - F + 60, 24)}{P.wood(F - 6, foot, far - F + 60, 24)}
      {d.map((x, i) => <g key={i}>{P.door(x, y1, th, 50)}{P.door(x, y0 - 50, th, 50)}<path d={`M${x} ${y1 + 50}v${y0 - y1 - 100}M${x + th} ${y1 + 50}v${y0 - y1 - 100}`} stroke={HW_INK.woodLine} strokeDasharray={`${3 * P.u} ${3 * P.u}`} {...P.line} /></g>)}
      {hung ? d.map((x, i) => <g key={i}>{P.metal(x + (th - rw) / 2, top, rw, rh)}{P.metal(x + th / 2 - p.glider.w * 500 * k, top + rh * 0.4, p.glider.w * 1000 * k, y1 - top - rh * 0.4)}{P.metal(back(i) + 1, foot - 21, 4, 21)}</g>)
        : d.map((x, i) => <g key={i}>{P.metal(flat[i], top, rw, R.flat * 1000 * k)}{P.metal(track[i] - 3, top, 6, rh)}{P.metal(back(i), y1 + 7, 3, 42)}{P.metal(back(i) + 3, y1 - 1, track[i] - back(i), 9)}
          {P.metal(flat[i], foot - R.flat * 1000 * k, rw, R.flat * 1000 * k)}{P.metal(track[i] - 3, foot - rh, 6, rh)}{P.metal(back(i), y0 - 50, 3, 44)}{P.metal(track[i] - 8, foot - 5 - 2 * wr, 16, 2 * wr - 2, { rx: 3 })}</g>)}
      {hung && <>{P.metal(d[0] - 7, foot - 21, 4, 21)}{P.metal(d[0] - 7, foot - 4, back(1) - d[0] + 12, 4)}</>}
      {P.size(d[0], top - 28, d[1], top - 28, hwMm(pitch / 1000))}{P.text((F + far) / 2 + 20, H - 4, 'Cut through, front on the left')}
    </HwSvg>
  );
}
function HwRecessed({ p, t, label }) {
  const W = 130, H = 76, P = hwPens(W), x = W / 2, y = 34, a = p.hole * 1000, b = p.dia * 1000, d = p.deep * 1000, o = p.out * 1000, s = hwMix(16, 0, t);
  return (
    <HwSvg w={W} h={H} label={label}>
      {P.door(4, y, W - 8, 18)}{P.hole(x - a / 2, y, a, d)}
      <path transform={`translate(0 ${-s})`} d={`M${x - b / 2} ${y - o}H${x - a / 2 + 4}V${y + d - 1.4}H${x + a / 2 - 4}V${y - o}H${x + b / 2}V${y}H${x + a / 2 - 0.4}V${y + d}H${x - a / 2 + 0.4}V${y}H${x - b / 2}Z`} fill={HW_INK.metal} stroke={HW_INK.dark} {...P.line} />
      {P.size(x - a / 2, H - 8, x + a / 2, H - 8, hwMm(p.hole))}{P.text(20, y + 11, 'Door', { fill: K.fg })}
    </HwSvg>
  );
}
/* Runners from the side, over a view from the front of one corner: where the rail is and the gap it needs. */
function HwRunner({ p, t, label }) {
  const under = p.type === 'hidden' || p.type === 'hiddenPush', roll = p.type === 'rollers', L0 = p.lengths.includes(0.45) ? 0.45 : p.lengths[0], i = p.lengths.indexOf(L0), L = L0 * 1000;
  const W = 1030, H = 770, P = hwPens(W), x = 40, y = 30, h = (p.railH || 0.036) * 1000, out = L * (p.extension === 'full' ? 1 : 0.72) * t, dh = 170, dy = y + 26, ry = under ? dy + dh - 4 : roll ? dy + dh - h : dy + (dh - h) / 2, rh = under ? 28 : h, foot = y + dh + 70;
  const holes = (p.cabinetHoles || [])[i] || [], gap = hwNum(p.gap) !== null ? p.gap * 1000 : 0, k = 3.4;
  return (
    <HwSvg w={W} h={H} label={label}>
      <rect x={x} y={y} width={L + 30} height={foot - y} fill={HW_INK.wood} opacity=".35" />{P.wood(x, foot, L + 30, 18)}
      <g transform={`translate(${out} 0)`} opacity={under ? 1 : 0.62}>{P.door(x + 26, dy, L - 26, dh)}{P.door(x + L + 12, y + 6, 18, dh + 46)}</g>
      {P.metal(x + 30, ry, L - 20, rh)}
      {!roll && <g transform={`translate(${out / 2} 0)`}>{P.metal(x + 30, ry + rh * 0.16, L - 20, rh * 0.68)}</g>}
      <g transform={`translate(${out} 0)`}>{P.metal(x + 30, ry + rh * 0.3, L - 20, rh * 0.4)}{roll && P.dot(x + 44, ry + rh * 0.42, 14)}</g>
      {roll && P.dot(x + L - 6, ry + rh * 0.62, 14)}
      {holes.map(d => { const X = x + L + 10 - d * 1000; return <g key={d}><path d={`M${X} ${ry + rh / 2}V${foot + 34}`} stroke={K.accent} strokeWidth={1.1 * P.u} strokeDasharray={`${3 * P.u} ${3 * P.u}`} />{P.dot(X, ry + rh / 2, 7, { fill: HW_INK.hole })}</g>; })}
      {!!holes.length && P.text(x, foot + 66, 'Its screws', { textAnchor: 'start', fill: K.accent })}
      {P.size(x + 30, foot + 112, x + L + 10, foot + 112, uLen(L0, 'in'))}{P.text(x, foot + 156, 'From the side', { textAnchor: 'start' })}
      <g transform="translate(640 380)">
        {P.wood(-18 * k, 0, 18 * k, 270)}{P.text(60, 330, 'From the front, closer')}
        {under ? <>{P.door(4 * k, 0, 16 * k, 176)}{P.door(20 * k, 130, 170, 10 * k)}{P.metal(0, 178, 30 * k, 12 * k)}</>
          : <>{P.metal(0, roll ? 150 : 70, gap * k, roll ? 50 : h * 1.7)}{P.metal(gap * k * 0.3, roll ? 162 : 88, gap * k * 0.7, roll ? 26 : h * 0.9)}{P.door(gap * k, 0, 16 * k, 200)}{P.door((gap + 16) * k, 150, 170, 8 * k)}{P.size(0, -22, gap * k, -22, hwMm(p.gap))}</>}
      </g>
    </HwSvg>
  );
}
function HwTray({ p, t, label }) {
  const W = 820, H = 300, P = hwPens(W), x = 40, y = 60, L = 400, out = L * p.out * t, d = p.drop[0] * 1000, h = p.railH * 1000, by = y + 25;
  return (
    <HwSvg w={W} h={H} label={label}>
      {P.wood(x - 20, y, L + 60, 25)}{[50, 372].map(X => <g key={X}>{P.metal(x + X, by, 38, 4)}{P.metal(x + X, by, 38, d - 4)}{[14, 28, 42].map(q => <g key={q}>{P.dot(x + X + 19, by + q, 2.6, { fill: HW_INK.hole })}</g>)}</g>)}
      {P.metal(x, by + d - h, L, h)}<g transform={`translate(${out} 0)`}>{P.metal(x, by + d - h * 0.72, L, h * 0.44)}{P.door(x - 4, by + d - 6, L + 24, 18)}{P.metal(x + 210, by + d - 18, 170, 12, { rx: 3 })}</g>
      {P.size(x + 112, by, x + 112, by + d - h - 2, `${Math.round(p.drop[0] * 1000)} to ${hwMm(p.drop[1])}`)}{P.text(x + 60, y - 12, 'Desk')}{P.text(x + 120 + out, by + d + 44, 'Tray')}{t < 0.9 && P.arrow(x + L + 40 + out, by + d + 40, 46, 0)}
    </HwSvg>
  );
}
function HwCastor({ p, t, label }) {
  const W = 500, H = 270, P = hwPens(W), h = p.h * 1000, r = p.wheel * 500, off = (hwNum(p.offset) || p.wheel * 0.4) * 1000, pl = typeof p.plate === 'string' ? p.plate.split(/\s*x\s*/).map(Number) : [60, 60], k = 150 / h, a = Math.PI * t;
  const cx = 188, top = 50, wx = off * Math.cos(a), sq = Math.abs(Math.cos(a)), hs = Array.isArray(p.plateHoles) ? p.plateHoles : [p.plateHoles, p.plateHoles], px = 388, py = 125, K2 = 150 / (2 * (off + r));
  return (
    <HwSvg w={W} h={H} label={label}>
      {P.wood(cx - 90, top - 24, 180, 24)}
      <g transform={`translate(${cx} ${top}) scale(${k})`}>
        {P.metal(-pl[0] / 2, 0, pl[0], 4)}{P.metal(-14, 4, 28, 8)}
        <path d={`M-16 12H16L${wx + 8} ${h - r}A8 8 0 0 1 ${wx - 8} ${h - r}Z`} fill={HW_INK.metal} stroke={HW_INK.dark} {...P.line} />
        <ellipse cx={wx} cy={h - r} rx={Math.max(r * 0.3, r * sq)} ry={r} fill="#4c5451" opacity=".92" />{P.dot(wx, h - r, 6)}
      </g>
      <line x1={cx - 95} x2={cx + 95} y1={top + h * k + 1} y2={top + h * k + 1} stroke={HW_INK.wallLine} strokeWidth={1.5 * P.u} />
      {P.size(14, top, 14, top + h * k, hwMm(p.h))}{P.text(cx, top + h * k + 22, 'From the side')}
      <circle cx={px} cy={py} r={(off + r) * K2} fill="none" stroke={K.clay} strokeDasharray={`${4 * P.u} ${4 * P.u}`} strokeWidth={1.3 * P.u} />
      <g transform={`translate(${px} ${py}) scale(${K2})`}>
        <g transform={`rotate(${180 * t})`}><rect x={off - r} y={-13} width={2 * r} height={26} rx={7} fill="#4c5451" opacity=".85" /></g>
        <rect x={-pl[0] / 2} y={-pl[1] / 2} width={pl[0]} height={pl[1]} rx={4} fill={HW_INK.metal} fillOpacity=".6" stroke={HW_INK.dark} {...P.line} />
        {hs.every(v => hwNum(v) !== null) && [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([i, j]) => <g key={i + '' + j}>{P.dot(i * hs[0] * 500, j * hs[1] * 500, p.holeDia * 500, { fill: HW_INK.hole })}</g>)}
      </g>
      {P.text(px, py + 97, 'From above: the room')}{P.text(px, py + 112, 'it needs to turn')}
    </HwSvg>
  );
}
function HwLeg({ p, label }) {
  if (p.type === 'plinth') {
    const W = 260, H = 200, P = hwPens(W);
    return (
      <HwSvg w={W} h={H} label={label}>
        {P.wood(30, 24, 180, 18)}{P.metal(85, 42, 70, 6)}{P.metal(104, 48, 32, 66)}{P.metal(110, 114, 20, 14, { fill: HW_INK.dark })}{P.metal(94, 128, 52, 12)}
        {P.wood(36, 52, 14, 86, { opacity: 0.55 })}<line x1="20" x2="230" y1="141" y2="141" stroke={HW_INK.wallLine} strokeWidth={1.4 * P.u} />
        {P.size(176, 42, 176, 140, hwRange(p.adjust, hwMm))}{P.text(43, 158, 'Plinth')}{P.text(120, 158, 'Foot')}
      </HwSvg>
    );
  }
  const h = p.h * 1000, vee = p.type === 'vee', W = vee ? 740 : 640, H = h + (vee ? 210 : 170), P = hwPens(W), y = 60, pw = p.plate[0] * 1000, pd = p.plate[1] * 1000, x = vee ? 210 : 150, px = vee ? 620 : 470, rod = vee ? 14 : p.rod * 1000, foot = vee ? p.foot * 1000 : 0;
  return (
    <HwSvg w={W} h={H} label={label}>
      {P.wood(20, y - 24, vee ? 390 : 300, 24)}{P.metal(x - pw / 2, y, pw, 5)}
      {vee ? P.bar([[x - foot / 2 + 10, y + h - 7], [x, y + 10], [x + foot / 2 - 10, y + h - 7]], rod) : P.bar([[x - 42, y + 8], [x - 6, y + h - 12], [x, y + h - 7], [x + 6, y + h - 12], [x + 42, y + 8]], rod)}
      <line x1="14" x2={vee ? 416 : 330} y1={y + h + 1} y2={y + h + 1} stroke={HW_INK.wallLine} strokeWidth={1.4 * P.u} />
      {P.size(vee ? 424 - 14 : 250, y, vee ? 424 - 14 : 250, y + h, uLen(p.h, 'in'))}
      <g transform={`translate(${px} ${y + 30})`}>{P.metal(-pw / 2, 0, pw, pd, { rx: 5 })}{P.size(-pw / 2, pd + 34, pw / 2, pd + 34, hwMm(p.plate[0]))}{P.text(0, pd + 64, 'Its plate')}</g>
    </HwSvg>
  );
}
function HwPin({ p, t, label }) {
  const W = 130, H = 96, P = hwPens(W), d = p.dia * 1000, deep = (hwNum(p.deep) || 0.008) * 1000, y = 62, s = hwMix(-26, 0, t);
  return (
    <HwSvg w={W} h={H} label={label}>
      {P.wood(16, 6, 18, 82)}{P.hole(34 - deep, y, deep, d)}{[-32, 16].map(q => <g key={q}>{P.hole(34 - deep, y + q, deep, d)}</g>)}
      {P.metal(34 - deep + 0.5, y + 0.2, deep + 8, d - 0.4, { rx: 0.8 })}{P.metal(34, y - 1, 1.2, d + 3)}
      <g transform={`translate(0 ${s})`}>{P.door(35.5, y - 18, 78, 18)}</g>{t < 0.98 && P.arrow(92, y - 42 + s + 12, 0, 9)}
      {P.text(25, 94.5, 'Side')}{P.text(74, y + 14, 'Loose shelf')}{P.text(8, y + d - 0.8, hwMm(p.dia), { fill: K.accent, fontFamily: K.mono, fontWeight: 600 })}
    </HwSvg>
  );
}
function HwRod({ p, t, label }) {
  const W = 300, H = 150, P = hwPens(W), d = p.dia * 1000, th = Math.max(24, p.minShelf * 1000), y = 70, x = 70, s = hwMix(66, 0, t);
  return (
    <HwSvg w={W} h={H} label={label}>
      {P.wall(8, 6, x - 8, 134)}{P.hole(x - 46, y - d / 2 - 1.5, 46, d + 3)}{P.metal(x - 44, y - d / 2, 44 + 92, d, { rx: 2 })}
      <g transform={`translate(${s} 0)`}>{P.door(x, y - th / 2, 150, th, { fillOpacity: 0.82 })}{P.hole(x, y - d / 2 - 0.6, 97, d + 1.2, { fillOpacity: 0.55, strokeDasharray: `${3 * P.u} ${3 * P.u}` })}</g>
      {t < 0.98 && P.arrow(x + 210 - (66 - s) * 0.3, y + 30, -28, 0)}{P.text(36, 24, 'Wall')}{P.text(x + 110 + s, y - th / 2 - 7, 'Shelf')}{P.text(x + 46, y + 34, `Rod ${hwMm(p.dia)}`, { fill: K.accent, fontWeight: 600 })}
    </HwSvg>
  );
}
function HwBracket({ p, label }) {
  const [a, b] = p.legs.map(v => v * 1000), W = 230, H = 196, P = hwPens(W), x = 60, y = 68;
  return (
    <HwSvg w={W} h={H} label={label}>
      {P.wall(14, 8, x - 14, 180)}{P.door(x, y - 18, 130, 18)}
      <path d={`M${x} ${y}H${x + b}V${y + 3}H${x + b - 6}L${x + 3} ${y + a - 8}V${y + a}H${x}Z`} fill={HW_INK.metal} stroke={HW_INK.dark} {...P.line} />
      {[14, a - 14].map(q => <g key={q}>{P.screw(x + 3.2, y + q, 40, 5, 9, 180)}</g>)}{[24, b - 14].map(q => <g key={q}>{P.screw(x + q, y + 3.2, 15, 3.5, 7, -90)}</g>)}
      {P.arrow(x + 58, y - 44, 0, 20)}{P.arrow(x + 12, y + 12, 26, 0)}{P.text(x + 50, y + 54, 'Pulls out', { textAnchor: 'start', fill: K.clayInk })}{P.text(x + 50, y + 63, 'at the top', { textAnchor: 'start', fill: K.clayInk })}
      {P.size(x + b + 34, y, x + b + 34, y + a, hwMm(p.legs[0]))}{P.text(36, 26, 'Wall')}{P.text(x + 64, y - 48, 'What’s on it', { textAnchor: 'start' })}
    </HwSvg>
  );
}
function HwUpright({ p, t, label }) {
  const W = 700, H = 560, P = hwPens(W), n = 13, step = 36, x = 70, y = 30, at = Math.round(hwMix(9, 3, t)), up = [x + 25, y + at * step], x2 = 420, lift = Math.abs(hwMix(9, 3, t) - at);
  return (
    <HwSvg w={W} h={H} label={label}>
      {P.wall(20, 14, 50, 510)}{P.metal(x, y, 25, 480)}{Array.from({ length: n }, (_, i) => <g key={i}>{P.hole(x + 14, y + i * step + 12, 11, 14)}</g>)}
      <g transform={`translate(${lift * 40} ${-lift * 26})`}>
        <path d={`M${up[0]} ${up[1] + 4}h-9v12h9v22h-9v12h9v10l170 -52v-10Z`} fill={HW_INK.metal} stroke={HW_INK.dark} {...P.line} />{P.door(up[0] + 4, up[1] - 16, 200, 18)}
      </g>
      {[0, 170].map(q => <g key={q}>{P.metal(x2 + q, y, 30, 480)}{Array.from({ length: n }, (_, i) => <g key={i}>{P.hole(x2 + q + 7, y + i * step + 12, 5, 14)}{P.hole(x2 + q + 18, y + i * step + 12, 5, 14)}</g>)}</g>)}
      {P.door(x2 - 40, up[1] - 16 - lift * 26, 280, 18)}
      {P.text(150, 546, 'From the side')}{P.text(x2 + 100, 546, 'From the front')}
    </HwSvg>
  );
}
function HwRail({ p, t, label }) {
  const W = 800, H = 300, P = hwPens(W), x = 20, w = 520, y = 110, sec = (p.section || [0.03, 0.015]).map(v => v * 1000), short = hwNum(p.shorter) ?? (p.end ? 2 * p.end.plate : null), less = (short || 0.007) * 1000, up = hwMix(-46, 0, t);
  return (
    <HwSvg w={W} h={H} label={label}>
      {P.wood(x, 20, w + 36, 18)}{P.wood(x, 38, 18, 250)}{P.wood(x + 18 + w, 38, 18, 250)}
      <g transform={`translate(0 ${up})`}>{P.metal(x + 18 + less / 2, y, w - less, sec[0])}</g>
      {[x + 18, x + 18 + w - 12].map((X, i) => <path key={i} d={`M${X} ${y - 6}v44h12v-44Z`} fill={HW_INK.dark} opacity=".75" />)}
      {t > 0.98 && [0.3, 0.42, 0.55].map(f => <path key={f} d={`M${x + 18 + w * f} ${y + 34}v-34a13 13 0 1 0 -13 -13M${x + 18 + w * f} ${y + 34}l-46 42h92Z`} fill="none" stroke={K.muted} strokeWidth={2 * P.u} strokeLinejoin="round" />)}
      {P.size(x + 18, 262, x + 18 + w, 262, short ? `Space: cut the rail ${hwMm(short)} shorter` : 'The space between the sides')}
      <g transform={`translate(700 ${y})`}><rect x={-sec[1]} y={-sec[0]} width={sec[1] * 2} height={sec[0] * 2} rx={sec[1]} fill={HW_INK.metal} stroke={HW_INK.dark} {...P.line} /><rect x={-sec[1] + 3} y={-sec[0] + 3} width={sec[1] * 2 - 6} height={sec[0] * 2 - 6} rx={sec[1] - 3} fill={HW_INK.hole} />{P.text(0, sec[0] + 32, 'Its end')}{p.section && P.text(0, sec[0] + 60, p.section.map(hwMm).join(' × '), { fill: K.accent, fontWeight: 600 })}</g>
    </HwSvg>
  );
}
function HwHook({ p, t, label }) {
  if (p.holeStep) {
    const W = 230, H = 140, P = hwPens(W), [h, , d] = p.size.map(v => v * 1000), [pw, ph] = p.plate.map(v => v * 1000), x = 52, y = 88, s = hwMix(34, 0, t), low = y + ph / 2 + 12, top = low - h, cx = 172;
    return (
      <HwSvg w={W} h={H} label={label}>
        {P.wood(x - 18, 8, 18, 124)}{P.hole(x - 13, y - 1.4, 13, 2.8)}
        <g transform={`translate(${s} 0)`}>{P.metal(x, y - ph / 2, 4, ph)}<path d={`M${x + d - 4} ${low - 20}Q${x + d - 4} ${low - 4} ${x + d * 0.5} ${low - 4}Q${x + 6} ${low - 6} ${x + 4} ${y}Q${x + d * 0.4} ${y - h * 0.3} ${x + d - 5} ${top + 4}`} fill="none" stroke={HW_INK.dark} strokeWidth="7" strokeLinecap="round" /></g>
        {P.size(x + s, 136, x + s + d, 136, hwMm(p.size[2]))}{P.text(x - 9, 5, 'Board')}
        <ellipse cx={cx} cy={y} rx={pw / 2} ry={ph / 2} fill={HW_INK.metal} stroke={HW_INK.dark} {...P.line} /><path d={`M${cx} ${top + 4}V${low - 6}`} stroke={HW_INK.dark} strokeWidth="7" strokeLinecap="round" />
        {[-1, 1].map(q => <circle key={q} cx={cx + q * p.holeStep * 500} cy={y} r="2.6" fill={HW_INK.hole} />)}
        {P.size(cx - p.holeStep * 500, 136, cx + p.holeStep * 500, 136, hwMm(p.holeStep))}
      </HwSvg>
    );
  }
  const W = 170, H = 100, P = hwPens(W), [h, , d] = p.size.map(v => v * 1000), x = 60, y = 50, s = hwMix(36, 0, t);
  return (
    <HwSvg w={W} h={H} label={label}>
      {P.wall(8, 6, x - 8, 88)}{P.hole(x - 38, y - 3, 38, p.wallDrill * 1000)}{P.metal(x - 36, y - 2.6, 36, 5.2, { fill: '#dfe5e2' })}
      {P.metal(x, y - h * 0.34, d - 9, h * 0.68)}{P.hole(x + 5, y - 5, d - 14, 10)}{P.screw(x + 5, y, 38, 4, 8, 180)}
      <g transform={`translate(${s} 0)`}>{P.metal(x + d - 9, y - h / 2, 9, h, { fill: HW_INK.dark, rx: 2 })}</g>
      {P.size(x, 88, x + d, 88, hwMm(p.size[2]))}{P.text(30, 20, 'Wall')}{P.text(x + d - 4 + s, y - h / 2 - 5, 'Cover')}
    </HwSvg>
  );
}
function HwTowel({ p, t, label }) {
  const W = 620, H = 240, P = hwPens(W), L = p.len * 1000, f = p.flange * 1000, out = p.proj * 1000, x = 60, y = 40, s = hwMix(46, 0, t), feet = p.mounts > 1 ? [0, L - f] : [0];
  return (
    <HwSvg w={W} h={H} label={label}>
      {P.wood(x - 40, y - 18, L + 80, 18)}{feet.map(q => <Fragment key={q}>{P.hole(x + q + f / 2 - 1.5, y - 14, 3, 14)}</Fragment>)}
      <g transform={`translate(0 ${s})`}>{feet.map(q => <Fragment key={q}>{P.metal(x + q, y, f, 7)}{P.metal(x + q + f / 2 - 7, y + 7, 14, out - 20)}</Fragment>)}{P.metal(x, y + out - 14, L, 14, { fill: HW_INK.dark })}</g>
      {P.size(x, y + out + 74, x + L, y + out + 74, hwMm(p.len))}{P.text(x - 40, 14, 'The board, from above', { textAnchor: 'start' })}
    </HwSvg>
  );
}
/* The three ways a metal frame holds together. A tube is drawn cut open along its length: its two walls, and what goes in between. */
const hwTubeCut = (P, x, y, long, d, w, up = false) => (up
  ? <g>{P.metal(x, y, w, long)}{P.metal(x + d - w, y, w, long)}<path d={`M${x + w} ${y}H${x + d - w}M${x + w} ${y + long}H${x + d - w}`} stroke={HW_INK.dark} {...P.line} /></g>
  : <g>{P.metal(x, y, long, w)}{P.metal(x, y + d - w, long, w)}<path d={`M${x} ${y + w}V${y + d - w}M${x + long} ${y + w}V${y + d - w}`} stroke={HW_INK.dark} {...P.line} /></g>);
function HwPushTube({ p, t, label }) {
  const W = 230, H = 150, P = hwPens(W), k = (v) => v * 1000, d = k(p.body || p.size[0]), w = k(p.tube ? p.tube[1] : p.wall), plug = p.plug ? k(p.plug) : d - 2 * w, arm = p.arm ? k(p.arm) : d * 1.8, x = 34, y = 30, s = hwMix(arm + 16, 0, t), rib = (i) => arm * (i + 1) / 6;
  return (
    <HwSvg w={W} h={H} label={label}>
      <rect x={x + d} y={y + (d - plug) / 2} width={arm} height={plug} rx="2" fill={HW_INK.dark} /><rect x={x + (d - plug) / 2} y={y + d} width={plug} height={arm} rx="2" fill={HW_INK.dark} />
      {[0, 1, 2, 3, 4].map(i => <g key={i} stroke={HW_INK.metal} strokeWidth={P.u}><path d={`M${x + d + rib(i)} ${y + (d - plug) / 2}v${plug}`} /><path d={`M${x + (d - plug) / 2} ${y + d + rib(i)}h${plug}`} /></g>)}
      <rect x={x} y={y} width={d} height={d} rx="1.5" fill={HW_INK.dark} stroke={HW_INK.dark} {...P.line} />
      {hwTubeCut(P, x, y + d, H - y - d - 4, d, w, true)}
      <g transform={`translate(${s} 0)`}>{hwTubeCut(P, x + d, y, 100, d, w)}</g>
      {t < 0.98 && P.arrow(x + d + s + 60, y + d + 16, -26, 0)}{P.size(x, y - 6, x + d, y - 6, hwMm(d / 1000))}
      {P.text(W - 6, H - 8, 'The tubes, cut open', { textAnchor: 'end' })}
    </HwSvg>
  );
}
function HwClampTube({ p, t, label }) {
  const W = 270, H = 170, P = hwPens(W), k = (v) => v * 1000, d = k(p.tube[0]), out = k(p.reach), deep = k(p.deep), cut = k(p.cut), cx = 70, cy = 78, th = 5, s = hwMix(out + 14, 0, hwPart(t, 0, 0.6)), turn = hwMix(9, 0, hwPart(t, 0.6, 1)), sock = d + 2 * th;
  // the grub screw in the socket's wall: backed out until the rail is in, then turned down onto it
  const grub = (x, y) => <g><rect x={x - 5} y={y} width="10" height={th} fill={HW_INK.hole} /><g transform={`translate(0 ${-turn})`}><rect x={x - 4} y={y - 4} width="8" height={th + 4} fill={K.clay} /><path d={`M${x - 4} ${y - 1}h8M${x - 4} ${y + 2}h8`} stroke={HW_INK.hole} strokeWidth={P.u} /></g>{P.text(x + 10, y - 9, 'Grub screw', { textAnchor: 'start' })}</g>;
  return (
    <HwSvg w={W} h={H} label={label}>
      {P.metal(cx - d / 2, 4, d, H - 8)}
      <g transform={`translate(${s} 0)`}>{P.metal(cx + cut, cy - d / 2, 112, d)}</g>
      <path d={`M${cx - d / 2 - th} ${cy - deep / 2}h${sock}v${deep / 2 - sock / 2}H${cx + out}v${sock}H${cx + d / 2 + th}v${deep / 2 - sock / 2}h${-sock}Z`} fill={HW_INK.dark} fillOpacity="0.55" stroke={HW_INK.dark} {...P.line} />
      {grub(cx + (d / 2 + th + out) / 2 + 3, cy - sock / 2)}
      <path d={`M${cx} ${cy - deep / 2 - 6}V${cy + deep / 2 + 36}`} stroke={K.muted} strokeWidth={0.8 * P.u} strokeDasharray={`${5 * P.u} ${3 * P.u}`} />
      {t > 0.55 ? P.size(cx, cy + deep / 2 + 26, cx + cut, cy + deep / 2 + 26, '') : P.arrow(cx + s + 118, cy + d / 2 + 16, -28, 0)}
      {t > 0.55 && P.text(cx + cut + 8, cy + deep / 2 + 30, `${hwMm(p.cut)} from the post’s middle`, { textAnchor: 'start', fill: K.accent })}
    </HwSvg>
  );
}
function HwSlotTube({ p, t, label }) {
  const W = 250, H = 160, P = hwPens(W), a = p.size[0] * 1000, b = 40, x = 18, y = 26, slot = p.slot * 1000, s = hwMix(34, 0, hwPart(t, 0, 0.5)), up = hwMix(20, 0, hwPart(t, 0.5, 1)), top = y + b, L = 18, th = 3, cx = 200, cy = 74, q = 2.4;
  const slotLine = (x1, y1, w, h) => <rect x={x1} y={y1} width={w} height={h} fill={HW_INK.dark} fillOpacity="0.45" />;
  const face = <path d={`M${-slot / 2} -10v2h-3v2.2l3.4 3.4h${slot - 0.8}l3.4 -3.4v-2.2h-3v-2Z`} fill={HW_INK.hole} stroke={HW_INK.dark} strokeWidth={0.5} />;
  return (
    <HwSvg w={W} h={H} label={label}>
      {P.metal(x, 4, a, H - 8)}{slotLine(x + a / 2 - slot / 2, 4, slot, H - 8)}
      <g transform={`translate(${s} 0)`}>{P.metal(x + a, y, 78, b)}{slotLine(x + a, y + 10 - slot / 2, 78, slot)}{slotLine(x + a, y + 30 - slot / 2, 78, slot)}</g>
      <g transform={`translate(${s * 0.5} ${up})`}><path d={`M${x + a} ${top}h${L}v${th}H${x + a + th + 5}L${x + a + th} ${top + th + 5}V${top + L}h${-th}Z`} fill={HW_INK.dark} stroke={HW_INK.dark} {...P.line} />
        <path d={`M${x + a + 12} ${top + 9}v-7M${x + a + 9} ${top + 12}h-7`} stroke={K.clay} strokeWidth="3.2" strokeLinecap="round" /></g>
      {t < 0.98 && P.arrow(x + a + 30 + s * 0.5, top + 34, 0, -14)}
      <g transform={`translate(${cx} ${cy}) scale(${q})`}><rect x="-10" y="-10" width="20" height="20" rx="1" fill={HW_INK.metal} stroke={HW_INK.dark} strokeWidth={0.5} />{[0, 90, 180, 270].map(r => <g key={r} transform={`rotate(${r})`}>{face}</g>)}<circle r="2.1" fill={HW_INK.hole} stroke={HW_INK.dark} strokeWidth={0.5} />
        <rect x="-4" y="-7.4" width="8" height="2.4" rx="0.6" fill={K.clay} /></g>
      {P.size(cx - 10 * q, cy + 10 * q + 20, cx + 10 * q, cy + 10 * q + 20, '')}{P.text(cx, cy + 10 * q + 38, hwMm(p.size[0]), { fill: K.accent })}{P.text(cx, cy + 10 * q + 52, 'Its end, with a nut in')}
    </HwSvg>
  );
}
/* Two joints of welded tube: a corner cut at 45° on both, and a leg that leans, its foot cut to lie on the bar under it. */
function HwWeldTube({ p, t, label }) {
  const W = 290, H = 175, P = hwPens(W), d = Math.min(p.size[0] * 1000, 34), s = hwMix(20, 0, hwPart(t, 0, 0.55)), bead = hwPart(t, 0.55, 1), x = 22, y = 28, bar = (pts) => <path d={`M${pts.map(q => q.join(' ')).join('L')}Z`} fill={HW_INK.metal} stroke={HW_INK.dark} {...P.line} strokeLinejoin="round" />;
  const a = 15, tan = Math.tan(hwRad(a)), hw = d / 2 / Math.cos(hwRad(a)), fy = H - 18 - d, fx = 228, up = 88;
  const toe = (tx, side) => <path d={`M${tx} ${fy}h${side * 6 * bead}L${tx + -tan * 6 * bead} ${fy - 6 * bead}Z`} fill={K.clay} />;
  return (
    <HwSvg w={W} h={H} label={label}>
      {bar([[x, y], [x + d, y + d], [x + d, H - 10], [x, H - 10]])}
      <g transform={`translate(${s} 0)`}>{bar([[x, y], [x + 96, y], [x + 96, y + d], [x + d, y + d]])}</g>
      {bead > 0 && <path d={`M${x} ${y}l${d * bead} ${d * bead}`} stroke={K.clay} strokeWidth={4 * P.u} strokeLinecap="round" />}
      {P.text(x + d + 12, y + d + 20, '45° on both', { textAnchor: 'start' })}
      {P.metal(fx - 72, fy, 124, d)}
      <g transform={`translate(0 ${-s})`}>{bar([[fx - hw, fy], [fx + hw, fy], [fx + hw - up * tan, fy - up], [fx - hw - up * tan, fy - up]])}</g>
      {bead > 0 && <>{toe(fx - hw, -1)}{toe(fx + hw, 1)}</>}
      <path d={`M${fx} ${fy - s}V${fy - s - up - 8}`} stroke={K.muted} strokeWidth={0.8 * P.u} strokeDasharray={`${5 * P.u} ${3 * P.u}`} />
      {P.text(fx + 8, fy - s - up + 6, `${a}°`, { textAnchor: 'start' })}
      {t < 0.5 && <>{P.arrow(x + 70 + s, y - 10, -16, 0)}{P.arrow(fx + hw + 16, fy - s - 24, 0, 14)}</>}
    </HwSvg>
  );
}
function HwDowel({ p, t, label }) {
  const W = 172, H = 92, P = hwPens(W), d = p.dia * 1000, L = p.len * 1000, y = 46, face = 18 * 2 / 3, x = 40, s = hwMix(26, 0, t);
  return (
    <HwSvg w={W} h={H} label={label}>
      {P.wood(x - 18, 8, 18, 76)}{P.hole(x - face, y - d / 2, face, d)}
      <g transform={`translate(${s} 0)`}>{P.door(x, y - 9, 80, 18)}{P.hole(x, y - d / 2, L - face + 2, d)}</g>
      <g transform={`translate(${s / 2} 0)`}><rect x={x - face} y={y - d / 2 + 0.2} width={L} height={d - 0.4} rx="1.2" fill="#f0dfbf" stroke={HW_INK.woodLine} {...P.line} />{[-2, 0, 2].map(q => <line key={q} x1={x - face + 2} x2={x - face + L - 2} y1={y + q} y2={y + q} stroke={HW_INK.woodLine} strokeWidth={0.5 * P.u} />)}</g>
      {P.size(x - face + s / 2, y + 22, x - face + L + s / 2, y + 22, hwMm(p.len))}{t < 0.98 && P.arrow(x + 96 + s, y, -12, 0)}
    </HwSvg>
  );
}
function HwCam({ p, t, label }) {
  const W = 160, H = 100, P = hwPens(W), y = 52, x = 40, close = hwPart(t, 0, 0.4), turn = hwPart(t, 0.4, 1), pull = (hwNum(p.pull) || 0.004) * 1000, r = (hwNum(p.cam) || 0.015) * 500, s = hwMix(26, pull, close) - pull * turn, bolt = 30, cx = x + bolt + s;
  return (
    <HwSvg w={W} h={H} label={label}>
      {P.wood(x - 18, 8, 18, 84)}{P.metal(x - 12, y - 2.5, 12, 5)}{P.metal(x, y - 1.8, bolt - 4, 3.6)}{P.dot(x + bolt - 3, y, 3)}
      <g transform={`translate(${s} 0)`}>{P.door(x, y - 26, 88, 52, { fillOpacity: 0.55 })}<path d={`M${x} ${y - 3.6}h${bolt - r}M${x} ${y + 3.6}h${bolt - r}`} stroke={HW_INK.woodLine} strokeWidth={P.u} strokeDasharray={`${3 * P.u} ${3 * P.u}`} /></g>
      <g transform={`translate(${cx} ${y}) rotate(${hwMix(0, 160, turn)})`}>
        <circle r={r} fill={HW_INK.metal} fillOpacity=".8" stroke={HW_INK.dark} {...P.line} /><path d={`M${-r} 0A${r * 0.72} ${r * 0.72} 0 0 1 ${r * 0.42} ${r * 0.2}`} fill="none" stroke={HW_INK.dark} strokeWidth={2.4 * P.u} /><path d="M-3 0H3M0 -3V3" stroke={K.fg} strokeWidth={2 * P.u} />
      </g>
      {turn > 0 && turn < 1 && <path d={`M${cx - r - 4} ${y - 5}A${r + 6} ${r + 6} 0 0 1 ${cx + 5} ${y - r - 5}`} fill="none" stroke={K.clay} strokeWidth={1.8 * P.u} />}{close < 1 && P.arrow(cx + 40, y, -14, 0)}
      {P.text(31, 99, 'Bolt')}{P.text(cx, y + 42, 'Cam')}
    </HwSvg>
  );
}
function HwScrew({ p, t, label }) {
  const W = 150, H = 92, P = hwPens(W), L = p.len * 1000, d = p.d * 1000, head = (hwNum(p.head) || p.d * 2) * 1000, y = 46, x = 46, bt = 18, fit = L > 24, x1 = fit ? x : x + 8, w1 = fit ? bt : 8, s = hwMix(-40, 0, t), core = (hwNum(p.core) || p.d * 0.62) * 1000;
  return (
    <HwSvg w={W} h={H} label={label}>
      {P.wood(x1, 10, w1, 72)}{P.door(x1 + w1 + (1 - t) * 3, y - 9, 80, 18)}{P.hole(x1, y - d * 0.56, w1, d * 1.12)}<path d={`M${x1} ${y - head / 2}L${x1 + head * 0.3} ${y - d * 0.56}V${y + d * 0.56}L${x1} ${y + head / 2}Z`} fill={HW_INK.hole} />
      {P.hole(x1 + w1 + (1 - t) * 3, y - core / 2, L - w1, core)}{P.screw(x1 + s, y, L, d, head)}
      {P.size(x1 + s, y + 24, x1 + s + L, y + 24, `${Math.round(p.d * 10000) / 10} × ${Math.round(L)} mm`)}{P.text(x1 + w1 / 2, 7, 'Clearance')}{P.text(x1 + w1 + 34, y - 14, 'Pilot')}
    </HwSvg>
  );
}
function HwPlug({ p, t, label }) {
  const W = 170, H = 92, P = hwPens(W), L = p.len * 1000, d = p.dia * 1000, y = 44, x = 86, hd = p.holeDeep * 1000, s = hwMix(56, 6, t), g = 2.6 * t;
  return (
    <HwSvg w={W} h={H} label={label}>
      {P.wall(8, 6, x - 8, 78)}{P.hole(x - hd, y - d / 2, hd, d)}
      {[-1, 1].map(q => <path key={q} d={`M${x} ${y + q * d / 2}H${x - L + 4}L${x - L} ${y + q * (1.2 + g)}L${x - L * 0.75} ${y + q * (0.6 + g)}L${x - 8} ${y + q * (1 + g * 0.6)}H${x}Z`} fill="#b9c2be" stroke={HW_INK.dark} {...P.line} />)}
      {P.screw(x + s, y, 52, 5, 11, 180)}{t > 0.5 && [-1, 1].map(q => <g key={q}>{P.arrow(x - L * 0.6, y + q * (d / 2 + 2), 0, q * 9)}</g>)}
      {P.size(x - hd, 78, x, 78, hwMm(p.holeDeep))}{P.text(26, 20, 'Wall')}
    </HwSvg>
  );
}
function HwHandle({ p, t, label }) {
  const knob = p.kind === 'knob', c = knob ? 0 : p.centres * 1000, L = (knob ? p.dia : p.len) * 1000, pr = p.proj * 1000, W = Math.max(150, L * 1.45), H = Math.max(96, W * 0.52), P = hwPens(W), x = W / 2, y = H * 0.52, s = hwMix(H * 0.16, 0, t), xs = knob ? [x] : [x - c / 2, x + c / 2], bar = 9;
  return (
    <HwSvg w={W} h={H} label={label}>
      {P.door(4, y, W - 8, 18)}{xs.map(X => <g key={X}>{P.hole(X - 2.3, y, 4.6, 18)}</g>)}
      <g transform={`translate(0 ${-s})`}>{knob ? <><rect x={x - 6} y={y - pr + 6} width="12" height={pr - 6} fill={HW_INK.metal} stroke={HW_INK.dark} {...P.line} />{P.metal(x - L / 2, y - pr, L, 9, { rx: 3 })}</> : <>{xs.map(X => <g key={X}>{P.metal(X - 4, y - pr + bar, 8, pr - bar)}</g>)}{P.metal(x - L / 2, y - pr, L, bar, { rx: 3 })}</>}</g>
      <g transform={`translate(0 ${s})`}>{xs.map(X => <g key={X}>{P.metal(X - 1.9, y - 5, 3.8, 24)}{P.metal(X - 4, y + 18, 8, 3.2, { rx: 1.5 })}</g>)}</g>
      {!knob && P.size(xs[0], H - 6 * P.u, xs[1], H - 6 * P.u, hwMm(p.centres))}{P.text(knob ? x + W * 0.28 : x, y + 9 + 4 * P.u, 'Front, cut through', { fill: K.fg })}
    </HwSvg>
  );
}
function HwLight({ p, t, label }) {
  const W = 200, H = 120, P = hwPens(W), w = (p.type === 'profile' ? p.w : 0.018) * 1000, h = (p.type === 'profile' ? p.h : 0.0107) * 1000, k = 2.4, x = 100, y = 30;
  return (
    <HwSvg w={W} h={H} label={label}>
      <path d={`M${x - w * k / 2} ${y + h * k}L${x - 88} 118H${x + 88}L${x + w * k / 2} ${y + h * k}Z`} fill="#ffd98a" opacity={0.55 * t} />
      {P.wood(10, 8, 180, 22)}<path d={`M${x - w * k / 2} ${y}h${w * k}v${h * k * 0.62}h-3v${-h * k * 0.62 + 4}h${-(w * k - 6)}v${h * k * 0.62 - 4}h-3Z`} fill={HW_INK.metal} stroke={HW_INK.dark} {...P.line} />
      {P.metal(x - 12, y + 4.4, 24, 1.8, { fill: '#fff' })}{P.metal(x - 3, y + 6, 6, 3, { fill: t > 0 ? '#ffcf5c' : '#f4ecd0' })}
      <path d={`M${x - w * k / 2} ${y + h * k * 0.62}Q${x} ${y + h * k * 1.45} ${x + w * k / 2} ${y + h * k * 0.62}`} fill="#fff" fillOpacity=".75" stroke={HW_INK.dark} {...P.line} />
      {P.text(40, 22, 'Board')}{P.text(x + w * k / 2 + 7, y + 11, 'Channel', { textAnchor: 'start' })}{P.text(x + w * k / 2 + 7, y + 26, 'Milky cover', { textAnchor: 'start' })}{P.text(x - w * k / 2 - 7, y + 15, 'Strip', { textAnchor: 'end' })}
    </HwSvg>
  );
}
const HW_ART = { 'cup-hinge': HwCupHinge, 'centre-hinge': HwCentreHinge, 'piano-hinge': HwPiano, 'push-latch': HwLatch, 'flap-stay': HwFlapStay, 'lid-stay': HwLidStay, 'sliding-hung': HwSliding, 'sliding-rolling': HwSliding, 'recessed-pull': HwRecessed, 'side-runners': HwRunner, 'hidden-runners': HwRunner, 'roller-runners': HwRunner,
  'tray-slides': HwTray, castor: HwCastor, leg: HwLeg, 'shelf-pin': HwPin, 'shelf-rod': HwRod, bracket: HwBracket, upright: HwUpright, 'hanging-rail': HwRail, 'coat-hook': HwHook, 'towel-rail': HwTowel, 'push-tube': HwPushTube, 'clamp-tube': HwClampTube, 'slot-tube': HwSlotTube, 'weld-tube': HwWeldTube, dowel: HwDowel, cam: HwCam, screw: HwScrew, plug: HwPlug, handle: HwHandle, light: HwLight };
/* Where a card's drawing stands: part way, where what it does shows best. */
const HW_CARD_AT = { 'cup-hinge': 0.55, 'centre-hinge': 0.45, 'piano-hinge': 0.5, 'push-latch': 1, 'flap-stay': 0.6, 'lid-stay': 0.65, 'sliding-hung': 0.45, 'sliding-rolling': 0.45, 'recessed-pull': 0.4, 'side-runners': 0.55, 'hidden-runners': 0.55, 'roller-runners': 0.8, 'tray-slides': 0.5, castor: 0, 'shelf-pin': 0.4, 'shelf-rod': 0.45, upright: 0.5, 'hanging-rail': 1, 'coat-hook': 0.4, 'towel-rail': 0.6, 'push-tube': 0.45, 'clamp-tube': 0.35, 'slot-tube': 0.35, 'weld-tube': 1, dowel: 0.35, cam: 0.75, screw: 0.55, plug: 0.6, handle: 0.4, light: 1 };
/* The parts a drawing can be of: the light's is of its channel, the cam's of the cam. */
const hwDrawn = (e) => { const list = hwEntryParts(e).map(x => x.p); return e.id === 'light' ? list.filter(p => p.type === 'profile') : e.id === 'cam' ? list.filter(p => p.kind === 'cam') : e.id === 'slot-tube' ? list.filter(p => p.kind === 'profile' && p.size[1] === p.size[0]) : e.id === 'push-tube' ? list.filter(p => p.kind === 'connector') : list; };

/* ---------- The list ---------- */
function HwCard({ e }) {
  const Art = HW_ART[e.id], p = hwDrawn(e)[0], n = hwEntryParts(e).length;
  return (
    <Card component="article" variant="outlined" sx={{ display: 'flex' }}>
      <CardActionArea href={'#hardware=' + e.id} data-ga="hardware-open" data-hardware={e.id} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start' }}>
        <Box sx={{ position: 'relative', aspectRatio: '16 / 10', bgcolor: K.scene }}><Box sx={catFill({ p: 3 })}>{p && <Art p={p} t={HW_CARD_AT[e.id] || 0} />}</Box></Box>
        <Box sx={{ p: 4 }}>
          <Typography variant="subtitle1" component="h3">{e.name}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{e.say}</Typography>
          <Num sx={{ display: 'block', mt: 1.5, color: 'text.secondary', fontSize: 13 }}>{plural(n, 'part', 'parts')}</Num>
        </Box>
      </CardActionArea>
    </Card>
  );
}
/* The Catalogue's Hardware: every entry under its group, or the ones a search finds. */
function HardwareList({ q }) {
  const found = hwFind(q);
  if (!found.length) return <CardGrid><EmptyState title="Nothing matches">Try “hinge”, “wheel”, “runner” or “shelf”.</EmptyState></CardGrid>;
  return (
    <Stack spacing={8}>
      {HW_GROUPS.map(([id, name]) => {
        const list = found.filter(e => e.group === id), Ic = HW_ICONS[id];
        return !!list.length && (
          <Box key={id} component="section" aria-labelledby={'hw-' + id}>
            <Typography id={'hw-' + id} variant="h2" sx={{ mb: 4, display: 'flex', alignItems: 'center', gap: 2 }}><Box component="span" sx={{ color: 'primary.main', display: 'flex' }}><Ic size={20} /></Box>{name}</Typography>
            <CardGrid>{list.map(e => <HwCard key={e.id} e={e} />)}</CardGrid>
          </Box>
        );
      })}
    </Stack>
  );
}
/* In Everything and Wood and tools: one card that opens it. */
function HardwareTeaser() {
  return (
    <Card variant="outlined">
      <CardActionArea onClick={() => catSet({ group: 'hardware', kind: 'all' })} data-ga="hardware-all" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start', gap: 3, p: 4 }}>
        <Box sx={{ color: 'primary.main', bgcolor: 'primary.light', borderRadius: 2, width: 40, height: 40, display: 'grid', placeItems: 'center', flexShrink: 0 }}><DoorOpenIcon size={22} /></Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="subtitle1" component="h2">How the hardware works</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>Hinges, runners, wheels, shelf bars and joints, each with a drawing you can move.</Typography>
        </Box>
        <ChevronRightIcon size={20} />
      </CardActionArea>
    </Card>
  );
}

/* ---------- One of them ---------- */
const HwLines = ({ title, lines }) => (
  <Box>
    <Typography variant="h3" component="h2" sx={{ mb: 2 }}>{title}</Typography>
    <Box component="ul" sx={{ m: 0, pl: 5, display: 'grid', gap: 1.5 }}>{lines.map(s => <Typography key={s} component="li">{s}</Typography>)}</Box>
  </Box>
);
function HwPartCard({ x, on, onPick }) {
  const { p, used } = x, page = hwPage(p), amazon = Array.isArray(p.amazon) ? p.amazon.find(Boolean) : p.amazon;
  return (
    <Card component="article" variant="outlined" sx={{ display: 'flex', flexDirection: 'column', borderColor: on ? 'primary.main' : 'divider' }}>
      <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, p: 4, '&:last-child': { pb: 4 }, flex: 1 }}>
        <Box>
          <Typography variant="subtitle1" component="h3">{p.name}</Typography>
          <Typography variant="body2" color="text.secondary">{[p.maker || 'Any maker', p.ref].filter(Boolean).join(' · ')}</Typography>
        </Box>
        <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', columnGap: 3, rowGap: 1, fontSize: 14 }}>
          {hwFacts(p).map(([k, v]) => (
            <Fragment key={k}>
              <Box component="dt" sx={{ color: 'text.secondary' }}>{k}</Box>
              <Box component="dd" sx={{ m: 0, color: v === null ? 'text.secondary' : 'text.primary' }}>{v === null ? 'Not published' : v}</Box>
            </Fragment>
          ))}
        </Box>
        <Stack direction="row" sx={{ mt: 'auto', pt: 1, gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
          {onPick && <Button size="small" variant="outlined" onClick={onPick} disabled={on} data-ga="hardware-draw">{on ? 'In the drawing' : 'Draw this one'}</Button>}
          {page && <Link href={page} target="_blank" rel="noopener" variant="body2" underline="hover" data-ga="hardware-maker">Maker’s page ↗</Link>}
          {typeof amazon === 'string' && <Link href={amazon} target="_blank" rel="noopener" variant="body2" underline="hover" data-ga="hardware-buy">On Amazon ↗</Link>}
        </Stack>
        {used && <Typography variant="caption" color="text.secondary">Kobo’s own cabinets can use it.</Typography>}
      </CardContent>
    </Card>
  );
}
function HardwarePage({ route }) {
  useKobo();
  const e = hwEntry(route.hardware), [t, setT] = useState(0), [pick, setPick] = useState(0), stop = useRef(null);
  useEffect(() => { setT(0); setPick(0); window.scrollTo(0, 0); return () => cancelAnimationFrame(stop.current); }, [route.hardware]);
  const back = <Link href="#hardware" underline="hover" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, mb: 5, fontWeight: 600 }} data-ga="hardware-back"><ChevronLeftIcon size={18} />Hardware</Link>;
  if (!e) return <PageBody area="hardware">{back}<EmptyState title="There’s no such page">The Catalogue lists all the hardware.</EmptyState></PageBody>;
  const parts = hwEntryParts(e), drawn = hwDrawn(e), p = drawn[pick] || drawn[0], Art = HW_ART[e.id];
  /* Play it to its other end, in a second and a half; at once for someone who has asked for less motion. */
  const play = () => {
    cancelAnimationFrame(stop.current);
    const from = t, to = t > 0.5 ? 0 : 1;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setT(to); return; }
    const t0 = performance.now(), step = (now) => { const f = Math.min(1, (now - t0) / 1500), k = f < 0.5 ? 2 * f * f : 1 - (2 - 2 * f) ** 2 / 2; setT(from + (to - from) * k); if (f < 1) stop.current = requestAnimationFrame(step); };
    stop.current = requestAnimationFrame(step);
  };
  return (
    <PageBody area="hardware">
      {back}
      <PageHeader title={e.name} intro={e.say} />
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 7fr) minmax(0, 5fr)' }, gap: { xs: 6, md: 8 }, mb: 8, alignItems: 'start' }}>
        <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
          <Box sx={{ position: 'relative', bgcolor: K.scene, aspectRatio: '4 / 3' }}><Box sx={catFill({ p: { xs: 2, sm: 5 } })}><Art p={p} t={e.slide ? t : 0} label={`${e.name}, drawn: ${p.name}`} /></Box></Box>
          {e.slide && (
            <Stack direction="row" spacing={4} sx={{ alignItems: 'center', px: 4, pt: 3 }}>
              <Button variant="contained" onClick={play} data-ga="hardware-play" sx={{ flexShrink: 0, minWidth: 104 }}>{t > 0.5 ? 'Back' : 'Move it'}</Button>
              <Slider value={t} min={0} max={1} step={0.01} onChange={(_, v) => { cancelAnimationFrame(stop.current); setT(v); }} aria-label={`${e.slide[0]} to ${e.slide[1]}`} getAriaValueText={(v) => (v < 0.05 ? e.slide[0] : v > 0.95 ? e.slide[1] : `${Math.round(v * 100)}% of the way`)} data-ga="hardware-slide" />
            </Stack>
          )}
          <Typography variant="caption" color="text.secondary" component="p" sx={{ px: 4, py: 3 }}>Drawn: {p.name}. The green sizes are its maker’s; the rest is simplified to show how it works.</Typography>
        </Paper>
        <Stack spacing={6}><HwLines title="How it works" lines={e.how} /><HwLines title="What you drill" lines={e.drill} /><HwLines title="Before you buy" lines={e.look} /></Stack>
      </Box>
      <Box component="section" aria-labelledby="hw-parts-t">
        <Typography id="hw-parts-t" variant="h2" sx={{ mb: 1 }}>Real ones, with their makers’ numbers</Typography>
        <Typography color="text.secondary" sx={{ mb: 4, maxWidth: 680 }}>From the makers’ own pages and drawings. Kobo hasn’t tested them.</Typography>
        <CardGrid>{parts.map(x => { const i = drawn.indexOf(x.p); return <HwPartCard key={x.p.id} x={x} on={x.p === p} onPick={i >= 0 && drawn.length > 1 ? () => { setPick(i); setT(0); window.scrollTo({ top: 0 }); } : null} />; })}</CardGrid>
      </Box>
    </PageBody>
  );
}
