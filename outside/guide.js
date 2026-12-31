import {Vector3} from '../sea/three.module.min.js';

// Wuwei uses a floating target. Other spots use the nearest crossing.
export function guide(camera,x,z,remaining,height=null){
  camera.updateMatrixWorld();
  const point=height!=null;
  const local=new Vector3(x,height??0,point?z:z+Math.max(.5,remaining)).applyMatrix4(camera.matrixWorldInverse);
  const uv=local.clone().applyMatrix4(camera.projectionMatrix);
  if(local.z>=-.05||Math.abs(uv.x)>.85){
    const sign=Math.sign(local.x)||1;
    return {x:.5+sign*.419,y:.39,angle:sign*90};
  }
  const y=.5-.5*uv.y-(point?.075:0);
  return {x:.5+.5*uv.x,y:Math.max(.255,Math.min(.68,y)),angle:y<.17?0:180};
}
