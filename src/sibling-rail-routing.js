// Plan folded-parent sibling links around the recorded family strokes and
// the space occupied by other people's cards. A break at an unavoidable
// crossing tells the eye these are separate relationships, not a junction.
const EPS = 1e-5;
const span = (l,r) => l < r ? [l,r] : [r,l];
const coordinates = ([[ax,ay],[bx,by]]) => Math.abs(ay-by)<EPS
  ? { axis:0, fixed:ay, range:span(ax,bx) } : { axis:1, fixed:ax, range:span(ay,by) };
const ix = (v,a,b,m=0) => v >= a-m && v <= b+m;

function mergedClips(clips, low, high) {
  const result=[];
  for (const [l,r] of clips.sort((a,b)=>a[0]-b[0])) {
    const a=Math.max(l,low), b=Math.min(r,high);
    if (b-a<EPS) continue;
    if (result.length && a<=result.at(-1)[1]+EPS) result.at(-1)[1]=Math.max(b,result.at(-1)[1]);
    else result.push([a,b]);
  }
  return result;
}

function obstacles(line, strokes, cards) {
  const {axis,fixed,range:[min,max]}=coordinates(line);
  const clips=[];
  for (const box of cards) {
    const across = axis === 0 ? box.y : box.x;
    const along = axis === 0 ? box.x : box.y;
    if (Math.abs(fixed-across) <= (axis===0 ? 1.18 : .71)) {
      const reach = axis===0 ? .71 : 1.18;
      clips.push([along-reach,along+reach]);
    }
  }
  for (const other of strokes) {
    const {axis:oa,fixed:fixedOther,range:[ol,or]}=other;
    if(oa===axis) {
      // Keep close parallel lines from reading as a single family.
      if(Math.abs(fixed-fixedOther)<.13) clips.push([ol-.16,or+.16]);
    } else if(ix(fixed,ol,or,.035) && ix(fixedOther,min,max,.035)) {
      clips.push([fixedOther-.17,fixedOther+.17]);
    }
  }
  return mergedClips(clips,min,max);
}

function openPieces(line,clips) {
  if (!clips.length) return [line];
  const {axis,fixed,range:[min,max]}=coordinates(line);
  const pieces=[]; let start=min;
  const add=(a,b)=>{if(b-a>EPS)pieces.push(axis===0?[[a,fixed],[b,fixed]]:[[fixed,a],[fixed,b]]);};
  for (const [a,b] of clips) { add(start,a);start=b; }
  add(start,max);
  return pieces;
}

export function planFoldedSiblingRails(bridges, points, familyStrokes) {
  const strokes = familyStrokes.filter(([a,b])=>Math.hypot(a[0]-b[0],a[1]-b[1])>EPS).map(coordinates);
  const planned=[], placed=[];
  for(const {from,to} of bridges) {
    const a=points.get(from), b=points.get(to);
    if(!a||!b||Math.abs(a.x-b.x)<EPS)continue;
    const cards=[...points].filter(([id])=>id!==from&&id!==to).map(([,p])=>p);
    const occupied=strokes.concat(placed.filter(p=>p.from!==from&&p.from!==to&&p.to!==from&&p.to!==to));
    let best;
    for (const dy of [1.65,1.37,1.93,2.22,-1.65,-1.37,-1.93,-2.22]) {
      const y=(dy>0?Math.max(a.y,b.y):Math.min(a.y,b.y))+dy;
      // Start behind the end cards. Only the exposed legs need clearance.
      const yFor=p=>dy>0?Math.min(y,p.y+.53):Math.max(y,p.y-.70);
      const lines=[[[a.x,yFor(a)],[a.x,y]],[[a.x,y],[b.x,y]],[[b.x,y],[b.x,yFor(b)]]]
        .filter(([l,r])=>Math.hypot(l[0]-r[0],l[1]-r[1])>EPS);
      const cuts=lines.map(line=>obstacles(line,occupied,cards));
      const score=cuts.flat().reduce((sum,[l,r])=>sum+10+4*(r-l),0)
        +Math.abs(y-a.y)+Math.abs(y-b.y)+(dy<0?.65:0);
      if(!best||score<best.score)best={score,lines,cuts};
    }
    for(const [i,line] of best.lines.entries()) for(const piece of openPieces(line,best.cuts[i])) {
      planned.push(piece);
      placed.push({ ...coordinates(piece), from, to });
    }
  }
  return planned;
}
