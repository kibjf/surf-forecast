import * as T from './three.module.min.js';
import {SHORE_GLSL} from './shoreBreak.js?v=coast7';

// Cross-section doubles back at the falling edge. Two skins meet at a
// rounded nose; their submerged roots intersect the rising face.
export function createBayLip(scene,uniforms,quality){
  const grid=new T.PlaneGeometry(1,1,quality==='low'?540:960,56);
  const sheet=new T.Mesh(grid,new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,
    vertexShader: /* glsl */ `
      ${SHORE_GLSL}
      varying vec3 vP;
      varying vec4 vLip;
      varying vec3 vSheetNormal;
      vec3 lipPoint(float x,float side,out vec4 lip){
        float clock=shoreClock(x),n=floor(clock/uSurf.y);
        float H=breakerHeight(x,n),strength=packet(x,n);
        float age=clock-n*uSurf.y-peel(x,strength);
        float center=travel(age,H);
        float stage=age/fallTime(H);
        float power=pitchPower(x,strength,center);
        float open=smoothstep(.0,.32,stage)*(1.-smoothstep(1.01,1.34,stage))*power;
        float h=H*mix(.24,1.1,strength);
        float a=clamp((age-.25)/(fallTime(H)-.25),0.,1.25);

        float u=1.-abs(side);
        float reach=(.15+.91*a)*open*uLipShape.x;
        float fall=4.905*pow(max(0.,age-.25)*u,2.);
        float ridge=.61+.229*sin(2.51*u)+.065*u;
        float ripple=sin(3.7*x+2.6*age)*sin(1.32*x-3.*age)+.17*cos(8.1*x+4.1*age);
        float thickness=h*(.13-.092*u)*smoothstep(0.,.095,abs(side))*sign(side)*open;
        float angle=atan(2.*fall,max(.001,h*reach*u));
        float y=h*ridge*open-fall*open+thickness*cos(angle)+.034*h*ripple*u*u*open;
        y+=.035*h*sin(1.36*x+age*3.)*open;
        float z=beachLine(x)+center-h*reach*u-thickness*sin(angle)+.025*h*ripple*u;
        lip=vec4(u,side,open,stage);
        return vec3(x+uSurf.w,y,z);
      }
      void main(){
        float lateral=uv.x*2.-1.;
        float x=2720.+lateral*(56.+33.*lateral*lateral), side=uv.y*2.-1.;
        vP=lipPoint(x,side,vLip);
        vSheetNormal=vec3(0.,1.,0.);
        if(vLip.z>.01){
          vec4 tmp;
          vec3 dx=lipPoint(x+.045,side,tmp)-vP;
          // Sample on both skins at the nose to round the join.
          vec3 ds=lipPoint(x,side+.012,tmp)-lipPoint(x,side-.012,tmp);
          vec3 n=cross(dx,ds);
          vSheetNormal=n/max(length(n),.0000001);
        }
        gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uOceanMap;
      uniform vec3 uSkyHorizon,uSunDir,uBodyColor,uScatterColor;
      uniform vec4 uSurf;
      uniform vec2 uCoastCurve;
      uniform float uTime;
      varying vec3 vP;
      varying vec4 vLip;
      varying vec3 vSheetNormal;
      void main(){
        vec3 N=normalize(vSheetNormal)*(gl_FrontFacing?1.:-1.);
        if(vLip.z<.18)discard;
        vec2 st=vec2(vP.x-uSurf.w,vLip.x*2.7-uTime*2.5);
        vec4 noise=texture2D(uOceanMap,st*vec2(.31,.12));
        float lace=texture2D(uOceanMap,st*vec2(.98,.26)+.11*noise.rg).b;
        vec3 V=normalize(cameraPosition-vP);
        float fresnel=pow(1.-clamp(dot(V,N),0.,1.),3.);
        float rim=smoothstep(.44,1.,vLip.x);
        float light=.55+.45*max(0.,dot(N,uSunDir));
        vec3 transmitted=mix(vec3(.024,.29,.32),uScatterColor,.38);
        vec3 col=mix(uBodyColor*.75,transmitted,.09+.63*rim);
        col+=.038*noise.b*vec3(.4,1.,1.);
        col=mix(col,uSkyHorizon,.018+.32*fresnel+.13*noise.g);
        col*=mix(.52,1.,smoothstep(-.12,.09,vLip.y))*light;
        float fleck=texture2D(uOceanMap,vec2(st.x*.38,vP.y*.47-uTime*.32)+.08*noise.gr).b;
        float air=smoothstep(.72,1.09,.27*noise.b+.19*lace+.38*fleck+.26*rim+.28*smoothstep(.5,1.08,vLip.w));
        air=max(air,smoothstep(.89,1.,vLip.x)*(.19+.46*fleck));
        air=max(air,smoothstep(.88,1.16,vLip.w+.17*(fleck-.5))*(.64+.36*lace));
        {
          // Fine striations run down the thin translucent sheet, then
          // break up at the lip. Avoid opaque foam on the open barrel.
          float steep=uCoastCurve.x>0. && uCoastCurve.x<.0002 ? 1. : 0.;
          float comb=texture2D(uOceanMap,st*vec2(1.14+.34*steep,.085+.06*steep)+.058*noise.gr).b;
          float edge=smoothstep(.54,1.,vLip.x)*smoothstep(.23,.82,vLip.w);
          air=max(air,edge*smoothstep(.38,.79,.54*comb+.28*lace+.18*fleck));
          col+=vec3(.023,.095,.076)*rim*(1.-air)*(.28+.72*comb);
        }
        col=mix(col,vec3(.82,.95,.96)*(.53+.47*light),air);
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  sheet.frustumCulled=false;
  scene.add(sheet);
  return sheet;
}
