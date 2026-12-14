export function rigidPlaquePlacement(frame, textureWidth, textureHeight) {
  if (
    !frame
    || !frame.center
    || !frame.xAxis
    || !frame.yAxis
    || !textureWidth
    || !textureHeight
  ) return null;

  const halfTextureWidth = textureWidth / 2;
  const halfTextureHeight = textureHeight / 2;
  const halfWidth = Math.hypot(frame.xAxis.x, frame.xAxis.y);
  const halfHeight = Math.hypot(frame.yAxis.x, frame.yAxis.y);
  const width = halfWidth * 2;
  const height = halfHeight * 2;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;

  // Map the native plaque artwork onto the projected physical surface plane.
  // Both projected axes are preserved so plaques naturally foreshorten with
  // the sphere rather than turning into screen-facing badges.
  const a = frame.xAxis.x / halfTextureWidth;
  const b = frame.xAxis.y / halfTextureWidth;
  const c = frame.yAxis.x / halfTextureHeight;
  const d = frame.yAxis.y / halfTextureHeight;
  const e = frame.center.x;
  const f = frame.center.y;
  const determinant = a * d - b * c;
  if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-10) return null;

  return {
    width,
    height,
    a,
    b,
    c,
    d,
    e,
    f,
    determinant,
    center: frame.center,
    anchor: frame.anchor || frame.center,
  };
}

// Extend the same projected tangent plane upward while retaining the original
// name bar's screen position and physical scale, including at oblique angles.
export function extendPlaqueFrame(frame, baseHeight, topPadding) {
  if (!frame || baseHeight <= 0 || topPadding < 0) return null;
  const shift = topPadding / baseHeight;
  return {...frame, anchor:frame.anchor || frame.center,
    center:{x:frame.center.x-frame.yAxis.x*shift,y:frame.center.y-frame.yAxis.y*shift},
    yAxis:{x:frame.yAxis.x*(1+shift),y:frame.yAxis.y*(1+shift)}};
}
export function withinPlaqueHit(x,y,hit) {
  if (hit.compactPortrait) {
    const a = hit.compactPortrait, b = hit.compactName;
    return Math.hypot((x-a.x)/Math.max(4,a.width/2),(y-a.y)/Math.max(4,a.height/2)) <= 1
      || Boolean(b && Math.abs(x-b.x)<=b.width/2 && Math.abs(y-b.y)<=b.height/2);
  }
  if(!hit.placement)return Math.hypot(x-hit.x,y-hit.y)<=hit.r;
  const {a,b,c,d,e,f,determinant}=hit.placement;
  const u=((x-e)*d-(y-f)*c)/determinant;
  const v=((y-f)*a-(x-e)*b)/determinant;
  // Keep generous minimum targets when the map is zoomed very far out.
  const plate=hit.nameplate;
  return (Math.abs(u)<=hit.width/2 && Math.abs(v)<=hit.height/2)
    || (plate && u>=plate.left && u<=plate.right && v>=plate.top && v<=plate.bottom)
    || (hit.small && Math.hypot(x-hit.x,y-hit.y)<=13);
}
