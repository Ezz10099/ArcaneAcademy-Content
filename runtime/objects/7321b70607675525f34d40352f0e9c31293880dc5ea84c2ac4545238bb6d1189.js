import { project, entry } from './eira-lab-art.js';
import { createAnimationPlayer } from './stage1-animation-player.js';
import { getAnchor, getPartTransforms, samplePose } from './stage1-rig-core.js';

const textureId = bone => 'lab-eira-'+bone;
export async function loadEiraLabArt(scene) {
  await Promise.all(project.art.map(async part => {
    const key = textureId(part.bone);
    if (scene.textures.exists(key)) return;
    const image = new Image();
    image.src = part.src;
    await image.decode();
    if (scene.sys.isActive() && !scene.textures.exists(key)) scene.textures.addImage(key,image);
  }));
}
export function createEiraLabTrial(scene,{key,scout,playerView,lineX,lineY,footOffset,width,onImpact}) {
  const isEntry=key==='entry';
  const state=entry.states[isEntry?'attack':key];
  if (!state) throw Error('Unknown Eira clip');
  const player=createAnimationPlayer({project,manifestEntry:entry}), scale=entry.scale;
  const local=(x,y)=>({x:(x-entry.ground[0])*scale,y:(y-entry.ground[1])*scale});
  const anchor=(pose,id)=>{const {x,y}=getAnchor(project,pose,entry.anchors[id]);return local(x,y)};
  const impact=state.markers.at(-1);
  const target=scout.stage1Rig.anchor('hurt');
  const aim=impact ? anchor(samplePose(project,state.clip,impact.frame),'tip') : null;
  const x=aim ? lineX+target.x-aim.x : width*.37;
  // Keep both ground anchors on the battleground, rather than shifting Scout vertically to force a hit.
  const y=lineY+footOffset;
  scout.container.setPosition(lineX,lineY).setDepth(Math.round(y));
  scout.spatialState={...scout.spatialState,combatPosition:{x:lineX,y:lineY},persistentPosition:{x:lineX,y:lineY}};
  const entranceDistance=(entry.states.move.strideRigUnits ?? 0)*scale;
  const root=scene.add.container(isEntry?x-entranceDistance:x,y).setDepth(Math.round(y));
  root.add(scene.add.ellipse(0,3,70,13,0x050812,.30));
  const sprites=project.art.map(part=>root.add(scene.add.image(0,0,textureId(part.bone)).setOrigin(part.px/100,part.py/100)).list.at(-1));
  let star=null, starsFrame=null, hits=0, travel=0, approaching=isEntry, plantError=null, serial=(scene.eiraTrialSerial=(scene.eiraTrialSerial||0)+1);
  const impactErrors=[];
  playerView.container.setVisible(false);
  function paint(pose) {
    for(const [i,part] of getPartTransforms(project,pose).entries()){
      const xy=local(part.x,part.y);
      sprites[i].setPosition(xy.x,xy.y).setAngle(part.angle).setDisplaySize(part.width*scale,part.height*scale);
    }
    if(star) {
      const f=player.getFrame(), progress=f/(player.getDurationFrames()*.84);
      const {x:headX,y:headY}=anchor(pose,'head');
      starsFrame=Math.min(31,Math.floor(progress*32));
      star.setPosition(root.x+headX,root.y+headY-43).setFrame(starsFrame);
      star.setVisible(progress<1 && scene.labEffects!==false);
    }
  }
  if (key==='stun' && scene.textures.exists('lab-stun-stars')) star=scene.add.image(0,0,'lab-stun-stars',0).setDisplaySize(66,33).setDepth(2180);
  const playAction=()=>player.play(isEntry?'attack':key,{blendMs:0,onMarker(marker){
    const tip=anchor(marker.pose,'tip'), hurt=scout.stage1Rig.anchor('hurt');
    hits++;impactErrors.push({x:root.x+tip.x-scout.container.x-hurt.x,y:root.y+tip.y-scout.container.y-hurt.y});
    paint(marker.pose);onImpact();
  }});
  if (isEntry) player.play('move',{blendMs:0}); else playAction();
  paint(player.getPose());
  return {
    advance(delta) {
      if (approaching) {
        const next=Math.min(entranceDistance,travel+delta*entranceDistance/820);
        const d=next-travel;
        travel=next;root.x=x-entranceDistance+travel;
        const runPose=player.advanceByDistance(d,delta);
        paint(runPose);
        if (travel>=entranceDistance) {
          const before=anchor(runPose,'leadBootGround');
          const after=anchor(playAction(),'leadBootGround');
          plantError=Math.hypot(after.x-before.x,after.y-before.y);
          approaching=false;
          paint(player.getPose());
        }
      } else if(state.strideRigUnits) {
        const stride=state.strideRigUnits*scale;
        const next=Math.min(stride,travel+delta*stride/(player.getDurationFrames()/24*1000));
        const d=next-travel;
        travel=next; root.x=x+travel;
        if(d>0)paint(player.advanceByDistance(d,delta));
      } else { paint(player.update(delta)); }
    },
    diagnostics(){return {serial,key,clip:player.getClipName(),plantError,approaching,frame:player.getFrame(),duration:player.getDurationFrames(),hits,impactErrors,starVisible:!!star?.visible,starsFrame,x:root.x,travel,art:sprites.length};},
    destroy(){star?.destroy();root.destroy(true);if(playerView.container.active)playerView.container.setVisible(true);}
  };
}
