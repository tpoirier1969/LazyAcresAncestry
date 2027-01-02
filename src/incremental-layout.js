// Interactive layout only. Existing cards retain generation and left-to-right order; no global optimization.
export function incrementalFamilyLayout(previous, cached, proposed, relationships, lateralLinks, anchorId, siblingAnchorId, gap=1.65, pitch=4.32) {
  const points=new Map(), old=new Set(), next=new Set(proposed.keys());
  for(const [id,point] of previous) if(next.has(id)){points.set(id,{...point});old.add(id);}
  const anchor=points.get(anchorId);
  const newIds=[...next].filter(id=>!old.has(id));
  if(!newIds.length)return points;
  const neighbors=new Map([...next].map(id=>[id,[]]));
  const spouses=new Map([...next].map(id=>[id,[]]));
  const add=(id,other,dy,kind)=>{if(neighbors.has(id)&&neighbors.has(other))neighbors.get(id).push({other,dy,kind});};
  for(const {type,from,to} of relationships){
    if(type==='spouse'){
      add(from,to,0,'spouse');add(to,from,0,'spouse');
      if(spouses.has(from)&&spouses.has(to)){spouses.get(from).push(to);spouses.get(to).push(from);}
    }else if(type==='parent'){
      add(from,to,pitch,'parent');add(to,from,-pitch,'child');
    }
  }
  for(const {from,to} of lateralLinks||[]){add(from,to,0,'sibling');add(to,from,0,'sibling');}
  const mean=ns=>ns.reduce((a,b)=>a+b,0)/ns.length;
  const cmp=(a,b)=>a-b;
  const rowY=y=>{
    let nearest=y,dist=.12;
    for(const p of points.values()) if(Math.abs(p.y-y)<dist){nearest=p.y;dist=Math.abs(p.y-y);}
    return nearest;
  };
  // Derive new rows and horizontal preferences from already placed relatives.
  // A cached hidden card may return to its old slot only if its row still fits.
  let waiting=[...newIds];
  const seedAnchor=proposed.get(anchorId);
  while(waiting.length){
    const staged=[],remaining=[];
    for(const id of waiting){
      const near=neighbors.get(id).filter(n=>points.has(n.other));
      if(!near.length){remaining.push(id);continue;}
      const direct=near.filter(n=>old.has(n.other));
      let use=direct.length?direct:near;
      const same=use.filter(n=>n.dy===0);
      if(same.length)use=same;
      const ys=use.map(n=>points.get(n.other).y+n.dy).sort(cmp);
      const y=rowY(ys[Math.floor(ys.length/2)]);
      let x=mean(use.map(n=>points.get(n.other).x));
      const seed=proposed.get(id);
      const refs=use.filter(n=>proposed.has(n.other));
      const seedDelta=refs.length?seed.x-mean(refs.map(n=>proposed.get(n.other).x)):0;
      // Parent couples center above their child; children and siblings retain
      // seed order without inheriting a global layout's long lateral offsets.
      if(!use.some(n=>n.kind==='parent'))x+=Math.max(-gap*2,Math.min(gap*2,seedDelta));
      const prior=cached.get(id);
      if(prior&&Math.abs(prior.y-y)<.12)x=prior.x;
      if(siblingAnchorId&&use.some(n=>n.other===siblingAnchorId&&n.kind==='sibling')){
        const s=points.get(siblingAnchorId);
        const mate=spouses.get(siblingAnchorId)?.map(i=>points.get(i)).find(Boolean);
        const dir=mate?Math.sign(s.x-mate.x)||1:Math.sign(seedDelta)||1;
        if(!prior||Math.abs(prior.y-y)>=.12)x=s.x+dir*Math.max(gap,Math.abs(x-s.x));
      }
      staged.push([id,{x,y}]);
    }
    if(!staged.length){
      for(const id of remaining){
        const s=proposed.get(id),prior=cached.get(id);
        const shift=anchor&&seedAnchor?{x:anchor.x-seedAnchor.x,y:anchor.y-seedAnchor.y}:{x:0,y:0};
        const y=rowY(s.y+shift.y);
        points.set(id,{x:prior&&Math.abs(prior.y-y)<.12?prior.x:s.x+shift.x,y});
      }
      break;
    }
    for(const [id,point] of staged)points.set(id,point);
    waiting=remaining;
  }
  const rows=[];
  for(const [id,point] of points){
    let row=rows.find(r=>Math.abs(r.y-point.y)<.12);
    if(!row){row={y:point.y,ids:[]};rows.push(row);}
    row.ids.push(id);
  }
  const seedOrder=(a,b)=>proposed.get(a).x-proposed.get(b).x||String(a).localeCompare(String(b));
  for(const row of rows){
    if(row.ids.every(id=>old.has(id)))continue;
    const rowSet=new Set(row.ids);
    const existing=row.ids.filter(id=>old.has(id)).sort((a,b)=>points.get(a).x-points.get(b).x||seedOrder(a,b));
    const oldIndex=new Map(existing.map((id,i)=>[id,i]));
    // Components keep all spouses together. Existing intervals that span
    // other cards are merged rather than exchanging their relative order.
    const seen=new Set(), components=[];
    for(const id of row.ids){
      if(seen.has(id))continue;
      const members=[id];seen.add(id);
      for(let k=0;k<members.length;k++)for(const mate of spouses.get(members[k])||[]){
        if(rowSet.has(mate)&&!seen.has(mate)){seen.add(mate);members.push(mate);}
      }
      components.push(members);
    }
    const intervals=[],fresh=[];
    for(const members of components){
      const indices=members.filter(id=>old.has(id)).map(id=>oldIndex.get(id));
      if(!indices.length){fresh.push(members);continue;}
      intervals.push({lo:Math.min(...indices),hi:Math.max(...indices),added:members.filter(id=>!old.has(id))});
    }
    intervals.sort((a,b)=>a.lo-b.lo);
    const merged=[];
    for(const interval of intervals){
      const last=merged.at(-1);
      if(last&&interval.lo<=last.hi){last.hi=Math.max(last.hi,interval.hi);last.added.push(...interval.added);}
      else merged.push({...interval,added:[...interval.added]});
    }
    const blocks=[];
    for(const {lo,hi,added} of merged){
      const members=existing.slice(lo,hi+1);
      const oldLeft=points.get(members[0]).x,oldRight=points.get(members.at(-1)).x;
      const pivot=mean(members.map(id=>proposed.get(id).x));
      const left=added.filter(id=>proposed.get(id).x<pivot).sort(seedOrder);
      const right=added.filter(id=>!left.includes(id)).sort(seedOrder);
      left.forEach((id,i)=>{points.get(id).x=oldLeft-gap*(left.length-i);});
      right.forEach((id,i)=>{points.get(id).x=oldRight+gap*(i+1);});
      blocks.push({members:[...left,...members,...right],left:oldLeft-left.length*gap,right:oldRight+right.length*gap,
        desired:(oldLeft+oldRight)/2,oldLeft,oldRight,added:added.length>0,existing:true});
    }
    for(const members of fresh){
      members.sort(seedOrder);
      const desired=mean(members.map(id=>points.get(id).x));
      const half=gap*(members.length-1)/2;
      members.forEach((id,i)=>{points.get(id).x=desired-half+gap*i;});
      blocks.push({members,left:desired-half,right:desired+half,desired,added:true,existing:false});
    }
    blocks.sort((a,b)=>a.desired-b.desired||Number(b.existing)-Number(a.existing)||seedOrder(a.members[0],b.members[0]));
    // Keep the clicked household fixed. On other rows keep the incoming
    // household nearest its attachment fixed, pushing only obstructing neighbors.
    let pivot=blocks.findIndex(b=>b.members.includes(anchorId));
    if(pivot<0){
      const targets=blocks.map((b,i)=>({b,i})).filter(({b})=>b.added);
      const center=anchor?.x??0;
      pivot=targets.sort((a,b)=>Math.abs(a.b.desired-center)-Math.abs(b.b.desired-center))[0]?.i??0;
    }
    const separation=(a,b)=>a.existing&&b.existing&&!a.added&&!b.added?
      Math.min(gap,Math.max(0,b.oldLeft-a.oldRight)):gap;
    const shift=(b,dx)=>{
      if(Math.abs(dx)<1e-8)return;
      b.left+=dx;b.right+=dx;
      for(const id of b.members)points.get(id).x+=dx;
    };
    for(let i=pivot+1;i<blocks.length;i++){
      const a=blocks[i-1],b=blocks[i];
      shift(b,Math.max(0,a.right+separation(a,b)-b.left));
    }
    for(let i=pivot-1;i>=0;i--){
      const a=blocks[i],b=blocks[i+1];
      shift(a,Math.min(0,b.left-separation(a,b)-a.right));
    }
  }
  return points;
}
