const ROOT = [760, 490];
const TO_DEGREES = 180 / Math.PI;
const angle = (x, y) => Math.atan2(y, x);
const feet = [[315,754],[48,809],[466,359],[1269,747],[116,938],[851,974],[1133,887],[1483,810]];
const phase = [.06,.56,.02,.52,.50,0,.54,.04];
const artRoot = 'final-assets/battle/venom-weaver';
const scale = .076;

const partBounds = [["leg-0-upper", 480, 564, 339, 548, 478, 619], ["leg-0-lower", 357, 585, 305, 574, 474, 758], ["leg-1-upper", 505, 510, 328, 334, 477, 462], ["leg-1-lower", 398, 388, 35, 334, 520, 819], ["leg-2-upper", 610, 411, 548, 268, 639, 420], ["leg-2-lower", 575, 304, 434, 268, 639, 448], ["leg-3-upper", 912, 575, 905, 499, 1172, 614], ["leg-3-lower", 1125, 556, 1111, 523, 1278, 753], ["body", 760, 490, 33, 25, 1516, 944], ["leg-4-upper", 489, 555, 359, 448, 511, 566], ["leg-4-lower", 414, 493, 110, 453, 509, 945], ["leg-5-upper", 714, 598, 740, 434, 861, 493], ["leg-5-lower", 800, 475, 675, 457, 912, 981], ["leg-6-upper", 886, 573, 916, 295, 1033, 388], ["leg-6-lower", 967, 364, 860, 334, 1148, 901], ["leg-7-upper", 1060, 484, 1093, 346, 1178, 420], ["leg-7-lower", 1131, 380, 1050, 347, 1498, 824]]
const rig = [{id:'body', p:-1, x:0, y:0, len:0}];
const partsById = new Map(partBounds.map(part => [part[0], part]));
const legs = feet.map(([fx, fy], index) => {
  const upper = 'leg-' + index + '-upper';
  const lower = 'leg-' + index + '-lower';
  const [, hx, hy] = partsById.get(upper);
  const [, kx, ky] = partsById.get(lower);
  const a = angle(kx - hx, ky - hy);
  const b = angle(fx - kx, fy - ky);
  const l1 = Math.hypot(kx - hx, ky - hy);
  const l2 = Math.hypot(fx - kx, fy - ky);
  const p = rig.length;
  rig.push({id:upper, p:0, x:hx-ROOT[0], y:hy-ROOT[1], len:l1});
  rig.push({id:lower, p, x:l1, y:0, len:l2});
  return {hx, hy, fx, fy, a, b, l1, l2, bend:Math.sign(Math.sin(b-a))};
});
const restAngles = new Map([['body',0]]);
legs.forEach(({a,b}, i) => {
  restAngles.set('leg-' + i + '-upper',a);
  restAngles.set('leg-' + i + '-lower',b);
});
const art = partBounds.map(([bone, x, y, left, top, right, bottom]) => ({
  bone, src: artRoot + '/' + bone + '.webp', x:0, y:0, angle:-restAngles.get(bone)*TO_DEGREES,
  width:right-left, height:bottom-top, px:100*(x-left)/(right-left), py:100*(y-top)/(bottom-top),
}));
function pose({x=0,y=0,cycle,tilt=0,curl=0}={}) {
  const rotation = tilt / TO_DEGREES;
  const cos = Math.cos(rotation), sin = Math.sin(rotation);
  const a = [tilt];
  legs.forEach((leg,i) => {
    const {hx,hy,fx,fy,l1,l2,bend} = leg;
    const p = cycle == null ? 0 : (cycle + phase[i]) % 1;
    const stance = .62;
    const swing = Math.max(0, (p-stance)/(1-stance));
    const stride = 70;
    const dx = cycle == null ? 0 : p < stance ? (p-stance/2)*stride
      : stance*stride*(.5-swing*swing*(3-2*swing));
    const lift = 35*Math.sin(swing*Math.PI)**2;
    const bodyX = hx-ROOT[0], bodyY = hy-ROOT[1];
    const vx = fx + dx + (hx-fx)*curl - ROOT[0]-x - (bodyX*cos-bodyY*sin);
    const vy = fy - lift + (hy-fy)*curl*.38 - ROOT[1]-y - (bodyX*sin+bodyY*cos);
    const cosine = (vx*vx+vy*vy-l1*l1-l2*l2)/(2*l1*l2);
    const knee = bend*Math.acos(Math.max(-1,Math.min(1,cosine)));
    const shoulder = angle(vx,vy)-angle(l1+l2*Math.cos(knee),l2*Math.sin(knee));
    a.push(shoulder*TO_DEGREES-tilt,knee*TO_DEGREES);
  });
  return {x:ROOT[0]+x,y:ROOT[1]+y,a};
}
function clip(name, entries) {
  return {name, durationFrames:entries.at(-1)[0], keys:entries.map(([f,config])=>({f,pose:pose(config)}))};
}
const idle = clip('idle', [[0],[12,{y:-5,tilt:.45}],[24]]);
const move = clip('move', Array.from({length:25},(_,f)=>[f,{cycle:f/24,y:-3+3*Math.cos(f*Math.PI/6)}]));
const clips = [
  move,
  clip('attack',[[0],[5,{x:14,y:-6,tilt:1.4}],[10,{x:-29,y:10,tilt:-2}],[15,{x:-10,y:2}],[21]]),
  clip('skill',[[0],[7,{x:14,y:14,tilt:1}],[13,{x:2,y:-14,tilt:2.3}],[19,{x:-7,y:4,tilt:-.8}],[27]]),
  clip('ultimate',[[0],[8,{x:12,y:14,curl:.06}],[18,{x:-21,y:-15,tilt:-3}],[24,{x:-12,y:12,tilt:-1}],[34]]),
  clip('hit',[[0],[4,{x:21,y:5,tilt:2.4}],[8,{x:9,y:6,tilt:-1}],[14]]),
  clip('knockdown',[[0],[5,{x:19,y:28,tilt:4,curl:.1}],[13,{y:30,tilt:4,curl:.12}],[24]]),
  clip('defeat',[[0],[6,{x:14,y:4,tilt:2}],[15,{y:39,tilt:-3,curl:.14}],[28,{y:72,tilt:-5,curl:.22}]]),
];
export const venomWeaverProject = {
  rigKind:'custom', fps:30, animationName:idle.name, durationFrames:idle.durationFrames, keys:idle.keys, clips, art, rig,
};
const state = (name, loop=false, markers=[]) => ({clip:name,loop,markers,blendMs:85,rootMotion:'in-place'});
const impact = (frame, type='impact') => ({frame,type,anchor:'attack'});
export const venomWeaverEntry = {
  previewRig:true, enemyName:'Venom Weaver', nativeFacing:-1, scale, groundAnchor:{x:760,y:974},
  anchors:{
    attack:{bone:'body',x:-190,y:126}, hurt:{bone:'body',x:35,y:-60},
    nearFoot:{bone:'body',x:91,y:484}, farFoot:{bone:'body',x:-445,y:264},
  },
  states:{
    idle:state('idle',true),
    move:{...state('move',true),strideRigUnits:380},
    walk:{...state('move',true),strideRigUnits:380},
    attack:{...state('attack',false,[impact(10)]),reach:86},
    skill:{...state('skill',false,[impact(13)]),reach:89},
    ultimate:{...state('ultimate',false,[impact(18)]),reach:90},
    hit:state('hit'), stun:state('idle',true), knockdown:state('knockdown'), defeat:state('defeat'),
  },
  abilities:{'Weaver Bite':'attack','Silk Snare':'skill','Venom Burst':'ultimate'},
  sfx:{attack:'venom-bite.ogg',skill:'venom-silk.ogg',ultimate:'venom-burst.ogg',hit:'venom-bite.ogg',defeat:'venom-defeat.ogg'},
  vfx:{},
};
