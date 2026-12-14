'use strict';
function mountFace(canvas, portrait, sample) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return ()=>{};
  let closed=false, frame, gl;
  const dispose=()=>{
    closed=true;
    cancelAnimationFrame(frame);
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  };
  portrait.decode().then(start).catch(()=>{canvas.hidden=true;dispose()});
  canvas.addEventListener('webglcontextlost',()=>{canvas.hidden=true;cancelAnimationFrame(frame)});
  return dispose;

  function start(){
    if(closed)return;
    gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true});
    if(!gl)return;
    canvas.width=1200;canvas.height=941;
    gl.viewport(0,0,1200,941);
    const program=gl.createProgram();
    function shader(type,source){
      const s=gl.createShader(type);
      gl.shaderSource(s,source);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('face shader');
      gl.attachShader(program,s);gl.deleteShader(s);
    }
    shader(gl.VERTEX_SHADER,`
      attribute vec3 position;
      attribute vec2 uv;
      attribute float shade;
      varying vec2 tex;
      varying float light;
      void main(){
        light=shade;tex=uv/vec2(1672.,941.);
        vec3 p=position;
        float w=1.-p.z/1850.;
        gl_Position=vec4((p.x+35.*w)/600.,(155.5*w-p.y)/470.5,-p.z/800.,w);
      }`);
    shader(gl.FRAGMENT_SHADER,`
      precision highp float;
      uniform sampler2D scene;
      varying vec2 tex;
      varying float light;
      void main(){
        vec3 rgb=texture2D(scene,tex).rgb;
        if(light<0.){
          // Complete the exposed wall using the two unoccluded sides.
          float px=tex.x*1672.,py=tex.y*941.;
          vec3 left=mix(texture2D(scene,vec2(452./1672.,.068)).rgb,
                        texture2D(scene,vec2(452./1672.,.342)).rgb,smoothstep(56.,362.,py));
          vec3 right=texture2D(scene,vec2(811./1672.,min(tex.y,.385))).rgb;
          vec3 plaster=mix(left,right,smoothstep(438.,808.,px));
          float mask=smoothstep(18.,37.,py)*(1.-smoothstep(345.,387.,py)*(1.-smoothstep(452.,520.,px)));
          rgb=mix(rgb,plaster,mask);
        }else rgb*=light;
        gl_FragColor=vec4(rgb,1.);
      }`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('face program');
    gl.useProgram(program);
    const actor=makeActor();
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    for(const [key,n,offset] of [['position',3,0],['uv',2,12],['shade',1,20]]){
      const id=gl.getAttribLocation(program,key);
      gl.enableVertexAttribArray(id);gl.vertexAttribPointer(id,n,gl.FLOAT,false,24,offset);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,actor.indices,gl.STATIC_DRAW);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,portrait);
    gl.enable(gl.DEPTH_TEST);
    let prev=-100;
    const startTime=performance.now();
    function render(now){
      if(closed)return;
      frame=requestAnimationFrame(render);
      if(now-prev<15||document.hidden)return;
      const pose=actor.animate((now-startTime)/1000,Math.min(.05,(now-prev)/1000),sample());
      prev=now;
      gl.bufferData(gl.ARRAY_BUFFER,pose,gl.DYNAMIC_DRAW);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES,actor.indices.length,gl.UNSIGNED_SHORT,0);
      if(!canvas.dataset.active)canvas.dataset.active='true';
    }
    frame=requestAnimationFrame(render);
  }
}

// Positions in camera space use a focal length of 1850 px. Every body part
// has its own depth, pivot and weights. A fixed camera projects the original
// studio material back onto the geometry, including the hidden neck margin.
function makeActor(){
  const [face,triangles]=erlanMesh,{hair,cap,body,jacket,outline}=erlanRig;
  const head=face.concat(hair), indices=[];
  const data=[], clamp=x=>Math.max(0,Math.min(1,x));
  function vertex(x,y,z,u=x,v=y,shade=1){
    const id=data.length/6,w=1-z/1850;
    data.push((x-635)*w,(y-315)*w,z,u,v,shade);
    return id;
  }
  // Backdrop returns behind the silhouette. Its exposed edges sample the
  // original wall, monitor and chair, never a duplicate of the character.
  for(let j=0;j<=40;j++){
    const y=18+350*j/40;
    const edge=434-11*clamp(1-Math.abs(y-180)/30);
    const a=vertex(edge,y,-440,edge,y,-1),b=vertex(438,y,-440,438,y,-1);
    const c=vertex(805,y,-440,805,y,-1);
    vertex(811,y,-440,811,y,-1);
    if(j)for(const id of [a,b,c])indices.push(id-4,id-3,id,id-3,id+1,id);
  }
  const wall=vertex(459,345,-431,449,344,-1);
  vertex(792,345,-431,807,344,-1);
  vertex(477,389,-431,457,369,-1);
  vertex(781,416,-431,812,377,-1);
  indices.push(wall,wall+1,wall+2,wall+2,wall+1,wall+3);
  let last;
  for(const [x,y] of body.slice(0,outline)){
    const dx=clamp((x-754)/120)-clamp((520-x)/135);
    const dy=Math.abs(dx)-1;
    let u=x+dx*9,v=y+dy*9;
    if(x>=500&&x<=751){u=x<630?465:811;v=Math.min(y-16,355)}
    const a=vertex(x+dx*9,y+dy*9,-465,u,v);
    const b=vertex(x-dx*24,y-dy*24,-465,u,v);
    if(last!==undefined)indices.push(last,last+1,a,a,last+1,b);
    last=a;
  }
  const baseBody=data.length/6;
  const skin=body.map(([x,y,z])=>{
    // Extend the neckline under the jaw so that the beard casts a moving
    // shadow and has clearance when the character looks up or turns.
    let v=y;
    if(x>525&&x<752&&y<478){
      const edge=461-((x-653)**2)*.0048;
      v=Math.max(y,edge+6);
    }
    const id=vertex(x,y,z,x,v);
    const shoulder=clamp((950-y)/408),neck=clamp((550-y)/143)*clamp((145-Math.abs(x-650))/50);
    return {id,shoulder,neck,x,y};
  });
  indices.push(...jacket.map(i=>baseBody+i));
  const baseHead=data.length/6;
  const lids=new Map(),lips=new Map(),interior=[];
  function bridge(upper,lower,eye){
    let prev;
    for(let i=0;i<upper.length;i++){
      const u=upper[i],l=lower[i],a=head[u],b=head[l];
      if(eye){
        const y=.25*a[1]+.75*b[1];
        lids.set(u,[y,1]);lids.set(l,[y,-1]);
      }else{
        const y=.38*a[1]+.62*b[1];
        lips.set(u,[y,-1]);lips.set(l,[y,1]);
      }
      const edge=u===l;
      let middle=u+baseHead;
      if(!edge){
        // A curved eyeball with a moving iris, or an upper dental ridge.
        const ratio=eye?.5:.44;
        const point=a.map((v,k)=>v+(b[k]-v)*ratio);
        point[2]+=eye?3:-1;
        middle=vertex(...point);
        interior.push({id:middle,u:baseHead+u,l:baseHead+l,eye,ratio,reach:Math.sin(i*Math.PI/(upper.length-1))});
      }
      const col=[u+baseHead,middle,l+baseHead];
      if(prev)for(let k=0;k<2;k++){
        if(prev[k]!==prev[k+1])indices.push(prev[k],prev[k+1],col[k]);
        if(col[k]!==col[k+1])indices.push(prev[k+1],col[k+1],col[k]);
      }
      prev=col;
    }
  }
  const cranium=head.map(([x,y,z],i)=>vertex(x,y,z));
  indices.push(...triangles.map(i=>baseHead+i),...cap.map(i=>baseHead+i));
  bridge([33,246,161,160,159,158,157,173,133],[33,7,163,144,145,153,154,155,133],true);
  bridge([362,398,384,385,386,387,388,466,263],[362,382,381,380,374,373,390,249,263],true);
  bridge([78,191,80,81,82,13,312,311,310,415,308],[78,95,88,178,87,14,317,402,318,324,308],false);
  const bones=head.map(([x,y],i)=>{
    const dx=x-655,dy=y-378+.175*dx;
    const jaw=clamp((dy+5)/20)*clamp((139-Math.abs(dx))/51);
    const mouth=clamp((83-Math.abs(dx))/37)*clamp((41-Math.abs(dy))/27);
    const brow=clamp((22-Math.abs(y-235+.16*(x-570)))/14)*clamp((120-Math.abs(x-630))/25);
    const cheek=clamp(1-Math.hypot((Math.abs(dx)-57)*.8,dy)/45);
    return {id:cranium[i],dx,dy,jaw,mouth,brow,cheek,lid:lids.get(i),lip:lips.get(i)};
  });
  const rest=new Float32Array(data),pose=rest.slice();
  let opening=.2,round=0,spread=0,speaking=0,listen=0,thinking=0,emphasis=0;
  let gazeX=0,gazeY=0,look=0,blinkAt=1.15,lastMode='',since=0,turn=0;
  const turns=[0,-.027,.017,-.038,.035,.006], closures=[3.3,2.45,4.7,3.8,.42,4.4,2.92];
  let nextTurn=3.6,blinkIndex=0;
  const beat=(s,centre,span)=>Math.exp(-(((s-centre)/span)**2));
  function animate(t,dt,state){
    const {talking,listening,waiting,letter='',progress=0,stress=0}=state;
    const mode=listening?'listen':waiting?'think':talking?'speak':'idle';
    if(mode!==lastMode){
      since=t;
      if(lastMode&&t>1.5)blinkAt=Math.min(blinkAt,t+.12);
      lastMode=mode;
    }
    const age=t-since;
    const follow=(a,b,speed)=>a+(b-a)*(1-Math.exp(-dt*speed));
    const vowel=/[аәяаяаеэіыиоөұүюуёaeiou]/i.test(letter);
    const closed=/[мбпbmp\s.,!?]/i.test(letter)||!letter;
    const rounded=/[оуұүөёюou]/i.test(letter);
    const wide=/[иыіеэei]/i.test(letter);
    const jawGoal=!talking ? .09 : closed ? .025 : rounded ? 1.35 : wide ? .76 : vowel ? 1.62 : .44;
    opening=follow(opening,jawGoal,closed?48:31);
    round=follow(round,rounded&&talking?1:0,26);
    spread=follow(spread,wide&&talking?1:0,21);
    emphasis=follow(emphasis,talking?stress:0,10);
    listen=follow(listen,listening?1:0,5);
    speaking=follow(speaking,talking?1:0,6);
    thinking=follow(thinking,waiting?1:0,4);
    if(t>blinkAt+.15)blinkAt+=closures[blinkIndex++%closures.length];
    const delta=t-blinkAt;
    const blink=clamp(delta<0?1+delta/.079:1-(delta-.021)/.123);
    const lid=blink*blink*(3-2*blink);
    if(t>nextTurn){turn=(turn+1)%turns.length;nextTurn=t+2.61+Math.sin(turn*1.2)}
    look=follow(look,turns[turn],3.2);
    gazeX=follow(gazeX,thinking?3.5:listen>.5?-.7:look*52+Math.sin(t*2.42)*.55,15);
    gazeY=follow(gazeY,thinking?-1.65:Math.sin(t*1.8)*.51,14);
    const breath=Math.sin(t*1.76-.48)+.17*Math.sin(t*3.52);
    const nod=listen*(beat(age,.51,.19)+.48*beat(age,.98,.18)+.65*beat(age,3.6,.29));
    const hello=speaking*(beat(progress,.51,.19)-.45*beat(progress,.94,.22));
    const tilt=.022*Math.sin(t*.94)+.022*Math.sin(t*1.61)+.072*listen-.05*thinking+.024*speaking*Math.sin(3.4*t);
    const yaw=look+.031*Math.sin(t*1.21)+.018*Math.sin(t*.69)+.074*thinking-.052*listen+.024*speaking*Math.cos(t*2.8);
    const pitch=.029*Math.sin(t*1.61)+.011*breath+.086*nod+.062*hello-.045*thinking+speaking*(.03*Math.sin(t*4.78)+.039*emphasis);
    const lean=listen*43+speaking*11+7*breath-15*thinking;
    const sway=4.2*Math.sin(t*.95)+2.2*Math.sin(t*1.7)-6*listen+3.4*thinking;
    const lift=-3.4*breath+3*nod-3*thinking;
    const st=Math.sin(tilt),ct=Math.cos(tilt),sy=Math.sin(yaw),cy=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
    const rotate=(id,x,y,z)=>{
      const n=id*6;
      // Neck and skull rotate around the upper cervical joint behind the ears.
      x+=9;y-=24;z+=106;
      const xx=cy*x+sy*z, zz=cy*z-sy*x;
      const yy=cp*y+sp*zz;
      pose[n]=ct*xx-st*yy-9+sway;
      pose[n+1]=st*xx+ct*yy+24+lift;
      pose[n+2]=cp*zz-sp*y-106+lean;
    };
    for(const {id,shoulder,neck,x,y} of skin){
      const i=id*6,side=x<650?-1:1;
      pose[i]=rest[i]+sway*shoulder*.68+side*shoulder*breath*.98+neck*sy*64;
      pose[i+1]=rest[i+1]+shoulder*(lift*1.36+tilt*side*33);
      pose[i+2]=rest[i+2]+shoulder*(lean*.51+6*breath)+neck*lean*.45;
      pose[i+5]=1-neck*clamp((462-y)/25)*.27;
    }
    const seal=clamp(1-opening*1.8);
    const hinge=(opening-1)*.102,js=Math.sin(hinge),jc=Math.cos(hinge);
    const expression=listen*2.1+thinking*1.6+speaking*(1.7+.9*Math.sin(t*4.8));
    const raised=listen*4+thinking*3.6+speaking*(1+3.1*emphasis+1.3*Math.sin(t*3.7))+3*hello;
    for(const bone of bones){
      const {id,dx,dy,mouth,jaw,lip,brow,cheek}=bone;
      const i=id*6;
      let x=rest[i],y=rest[i+1],z=rest[i+2];
      const h=y+19,d=z+103;
      y+=jaw*((jc-1)*h+js*d);
      z+=jaw*((jc-1)*d-js*h);
      if(lip){
        const [line,side]=lip;
        y=rest[i+1]+(rest[i+4]-line)*(opening-1)+side*.17;
      }else if(mouth&&dy<0)y-=mouth*(opening-1)*Math.min(4,-dy*.23)*(1-jaw);
      // Roll the upper lip over the incisors when forming a closed sound.
      if(mouth&&dy<2){
        pose[i+4]=rest[i+4]-seal*mouth*clamp((dy+18)/11)*3.1;
      }
      x+=(spread*.074-round*.33-(1-speaking)*.042)*mouth*dx;
      z+=round*mouth*8;
      y-=brow*(raised*(dx<0?1:.76)+Math.sin(t*2)*.58);
      y+=cheek*(expression-.86*spread);
      if(bone.lid){
        const [line,upper]=bone.lid;
        y+=(line-rest[i+4])*lid;
        pose[i+4]=rest[i+4]-upper*lid*(upper>0?2.35:.45);
      }
      rotate(id,x,y,z);
      pose[i+5]=1-yaw*dx*.0021;
    }
    for(const {id,u,l,eye,ratio,reach} of interior){
      const m=id*6,top=u*6,bot=l*6;
      // The upper teeth stay attached to the skull as the mandible opens.
      const f=eye?ratio:Math.min(.88,ratio/Math.max(.45,opening));
      for(let n=0;n<3;n++)pose[m+n]=pose[top+n]*(1-f)+pose[bot+n]*f;
      pose[m+2]+=(eye?3:-1)*reach;
      if(eye){
        pose[m+3]=rest[m+3]-gazeX*reach;
        pose[m+4]=rest[m+4]-gazeY*reach;
      }else pose[m+5]=.48+.52*clamp(opening*1.7);
    }
    return pose;
  }
  return {indices:new Uint16Array(indices),animate};
}
