// The movement running. All rates follow from the tooth counts; the escapement uses the angles at which the real outlines lock.
const TAU = Math.PI * 2, D = Math.PI / 180;
export const TEETH = { barrel: 101, inter: [77, 17], third: [90, 13], second: [108, 9], escape: [20, 9], cannon: [78, 16], minute: [36, 12], hour: 64, mid: [24, 12], date: 64 };
export const BPH = TEETH.escape[0] * 2 * 3600 / (60 / (TEETH.second[0] / TEETH.escape[1])); // teeth x 2 beats, at the escape wheel's speed for a 60-second fourth wheel
export const LEVER = 6 * D, LOCK = [-.6 * D, -9.3 * D], PITCH = 18 * D, BEAT = 1 / 8;
const smooth = u => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
export function state(t, amp = 285) { // t in movement seconds, seen from the train side, counterclockwise positive
  const n = Math.round(t / BEAT), u = t / BEAT - n, sw = smooth(u / .11 + .5), drop = smooth((u + .02) / .075);
  // the balance crosses center on every beat. Turning one way it throws the fork the other way, and the wheel drops to its next lock
  const fork = k => (k % 2 ? 1 : -1) * LEVER, lock = k => k % 2 ? LOCK[0] - PITCH * (k + 1) / 2 : LOCK[1] - PITCH * k / 2;
  return { balance: amp * D * Math.sin(Math.PI * t / BEAT), lever: fork(n - 1) + (fork(n) - fork(n - 1)) * sw, escape: lock(n - 1) + (lock(n) - lock(n - 1)) * drop };
}
export function angles(t) {
  const s = state(t), e = s.escape, a = {}, T = TEETH; a['9'] = e; a['12'] = -e * T.escape[1] / T.second[0]; a['11'] = -a['12'] * T.second[1] / T.third[0]; a['10'] = -a['11'] * T.third[1] / T.inter[0]; a['14'] = -a['10'] * T.inter[1] / T.barrel;
  a['33'] = -a['11'] * T.third[1] / T.cannon[0]; a['34'] = -a['33'] * T.cannon[1] / T.minute[0]; a['37'] = -a['34'] * T.minute[1] / T.hour; a['41-wheel'] = -a['37'] * T.hour / T.mid[0]; a['38'] = -a['41-wheel'] * T.mid[1] / T.date; a['21'] = s.lever; a['23'] = s.balance; return a;
}
export function winding(w) { // rotor turned by w radians: bearing 38, reversers 28, pinion 10, reduction 47/9, driving 61/9, ratchet 63
  const a = { '31-1': w, '31-2': w }, r = -w * 38 / 28; a['27'] = r; a['28'] = r; const one = Math.abs(w) * 38 / 28 * .5; a['29'] = one * 10 / 47; a['26'] = -a['29'] * 9 / 61; a['20'] = -a['26'] * 9 / 63; return a;
}
export const revPerSecond = id => { const a = angles(0)[id], b = angles(600)[id]; return (b - a) / TAU / 600; };
