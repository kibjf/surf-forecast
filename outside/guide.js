import {Vector3} from '../sea/three.module.min.js';

// Outside is a line. Point to its nearest crossing, not a fixed waypoint
// that would steer someone back across the beach after changing lanes.
export function guide(camera,x,z,remaining){
  camera.updateMatrixWorld();
  const local=new Vector3(x,0,z+Math.max(.5,remaining)).applyMatrix4(camera.matrixWorldInverse);
  const uv=local.clone().applyMatrix4(camera.projectionMatrix);
  if(local.z>=-.05||Math.abs(uv.x)>.85){
    const sign=Math.sign(local.x)||1;
    return {x:.5+sign*.419,y:.39,angle:sign*90};
  }
  const y=.5-.5*uv.y;
  return {x:.5+.5*uv.x,y:Math.max(.255,Math.min(.68,y)),angle:y<.17?0:180};
}
