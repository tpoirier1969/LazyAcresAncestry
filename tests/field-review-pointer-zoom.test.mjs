import assert from 'node:assert/strict';
import {approvedPhotoFields,proposalFieldStatus} from '../src/photo-research.js';
import {surfaceUnderPointer,solveFocusedZoomAnchor} from '../src/zoom-anchor.js';
import {projectSpherePoint,rotatePoint} from '../src/geometry.js';
const n={status:'needs_review',proposed_changes:{fields:{date:{field:'Date from (year)',after:'1920'},location:{field:'Historic location (proposed)',after:'Farm'}},field_decisions:{date:{status:'approved'},location:{status:'rejected'}}}};
const result=approvedPhotoFields({'Historic location (proposed)':'Unknown'},[n]);
assert.equal(result['Date from (year)'],'1920');assert.equal(result['Historic location (proposed)'],'Unknown');assert.equal(proposalFieldStatus(n,'location'),'rejected');
const radius=225,yaw=.23,pitch=-.19;
const camera={cx:600,cy:400,centerZ:radius+12,focal:800,near:.1,viewTilt:.06};
for(const [x,y] of [[600,400],[750,340],[420,560]]){
 const local=surfaceUnderPointer(x,y,camera,radius,yaw,pitch);assert.ok(local);
 const p=projectSpherePoint(rotatePoint(local,yaw,pitch),camera,radius);
 assert.ok(Math.hypot(p.x-x,p.y-y)<1e-7);
 const next={...camera,centerZ:radius+14,viewTilt:.07,cy:402};
 const result=solveFocusedZoomAnchor({local,yaw,pitch,camera:next,radius,target:{x,y}});
 assert.ok(result.solved);
 const p2=projectSpherePoint(rotatePoint(local,result.yaw,result.pitch),next,radius);
 assert.ok(Math.hypot(p2.x-x,p2.y-y)<.05);
}
console.log('Individual decisions and pointer-centered zoom passed');
