// Approved identity corrections, preserving the archival source file.
export const approvedMerges = [
 {keep:'I40538615092',remove:'I40538615697',reason:'Jeanne Blanchard: same parents, birth and death; retain Olivier Daigle marriage'},
 {keep:'I40538616650',remove:'I352006082085',reason:'Henrich Heikki Nevanpera: identical parents and birth; retain death record'}
];
export function reconcileGedcom(text, merges=approvedMerges) {
 const newline=text.includes('\r\n')?'\r\n':'\n';
 let blocks=text.split(/\r?\n(?=0 )/);
 for(const {keep,remove} of merges){
  const a=blocks.findIndex(b=>b.startsWith('0 @'+keep+'@ INDI')),b=blocks.findIndex(b=>b.startsWith('0 @'+remove+'@ INDI'));
  if(a<0||b<0)throw Error('Missing approved merge record '+keep+'/'+remove);
  const fields=s=>s.split(/\r?\n(?=1 )/).slice(1).map(x=>x.trimEnd());
  const existing=fields(blocks[a]),incoming=fields(blocks[b]);
  const combined=[...new Set([...existing,...incoming])];
  blocks[a]='0 @'+keep+'@ INDI'+newline+combined.join(newline);
  blocks.splice(b,1);
  blocks=blocks.map(block=>block.replaceAll('@'+remove+'@','@'+keep+'@'));
  // Remove only identical complete level-one subtrees, preserving citations.
  blocks=blocks.map(block=>{const parts=block.split(/\r?\n(?=1 )/);return [parts[0],...new Set(parts.slice(1).map(x=>x.trimEnd()))].join(newline);});
 }
 return blocks.join(newline)+newline;
}
