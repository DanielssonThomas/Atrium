import { lens } from './shells';

const vertex = `
attribute vec3 local;
attribute vec3 normal;
attribute float rim;

uniform mat3 orientation;
uniform vec3 anchor;
uniform float scale;
uniform float span;

varying vec3 axis;
varying vec3 eye;
varying float silver;
varying float depth;
void main(){
 vec3 world=anchor+scale*orientation*local;
 axis=orientation*normal;
 eye=vec3(0.,0.,${lens}.)-world;
 silver=rim;
 depth=world.z;
 float w=eye.z/${lens}.;
 gl_Position=vec4(world.x,-world.y,-world.z/1900.*span,w*span);
}
`;

// Two broad studio reflections on the folded face and a tighter band on the rim.
const fragment = `
precision highp float;
varying vec3 axis;
varying vec3 eye;
varying float silver;
varying float depth;
uniform vec3 pearl;
uniform vec3 trim;
uniform float light;
uniform float glass;
uniform float dim;
uniform float gloss;

float band(float x){return 1./(1.+x*x);}
float spot(float x){return pow(max(x,0.),8.);}
void main(){
 vec3 v=normalize(eye);
 vec3 n=normalize(axis);
 if(dot(v,n)<0.)n=-n;
 float edge=pow(max(0.,1.-dot(v,n)),3.);
 float key=dot(n,vec3(-.42,-.64,.64));
 float soft=spot(dot(n,vec3(-.38,-.25,.89)));
 float bounce=spot(dot(n,vec3(.65,.38,.66)));
 float stripe=band((n.x+.22*n.y-.31)*9.)*clamp(.8-n.y*.7,0.,1.);
 float sheen=band((n.x-.15*n.y+.37)*7.)*clamp(.8-n.y*.3,0.,1.);
 float face=112.+76.*key+33.*soft+51.*bounce+47.*stripe+35.*sheen+88.*edge+14.*band((n.y-.13)*6.);
 vec3 reflection=reflect(-v,n);
 float curve=dot(reflection.xy,vec2(.5,.85));
 float metal=105.+39.*reflection.z+132.*band(10.*(curve+.49))+124.*band(8.*(curve-.42))+82.*band(7.*curve)+90.*(1.-dot(v,n));
 float fog=.56+.44*clamp((depth+900.)/780.,0.,1.);
 float shadow=.8+.2*clamp((depth+140.)/290.,0.,1.);
 face=mix(166.+55.*key+15.*edge,face,gloss);
 metal=mix(157.+28.*reflection.z,metal,gloss);
 vec3 color=mix(pearl*face/221.,trim*metal/192.,silver)*fog*shadow;
 float alpha=mix(1.,clamp(.44+face*.001+.35*light+silver*.15,.38,1.),glass);
 gl_FragColor=vec4(color*dim*(1.-.24*glass+.55*light),alpha);
}
`;

export function material(gl: WebGLRenderingContext) {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) {
      gl.deleteProgram(program);
      return null;
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}
