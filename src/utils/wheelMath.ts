export function getWinnerIndexFromRotation(rotationDeg: number, count: number): number {
  if (count <= 0) return -1;
  const sliceDeg = 360 / count;
  // Pointer is at the top (12 o'clock, 270 deg in SVG coordinates where 0 is 3 o'clock).
  // When wheel rotates clockwise by `rotationDeg`, the angle under top pointer relative to wheel start (top) is:
  const normalized = ((360 - (rotationDeg % 360)) + 360) % 360;
  return Math.floor(normalized / sliceDeg) % count;
}

export function computeNextRotation(
  currentDeg: number,
  targetIndex: number,
  count: number,
  extraSpins = 5
): number {
  if (count <= 0) return currentDeg;
  const sliceDeg = 360 / count;
  const targetCenterOffset = targetIndex * sliceDeg + sliceDeg / 2;
  const desiredMod = (360 - targetCenterOffset + 360) % 360;
  const currentMod = ((currentDeg % 360) + 360) % 360;
  const delta = (desiredMod - currentMod + 360) % 360;
  return currentDeg + extraSpins * 360 + delta;
}
