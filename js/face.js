'use strict';
// Local coordinates in the 1672 x 941 studio. Z points towards the camera.
// The jaw rotates about the ear axis. Only the inner face moves, so the
// boundary stays coincident with the still portrait in the background.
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
      varying vec2 tex;
      void main(){
        tex=uv/vec2(1672.,941.);
        vec3 p=position-vec3(635.,315.,0.);
        float w=1.-p.z/1850.;
        gl_Position=vec4(p.x/145.,-p.y/165.,-p.z/300.,w);
      }`);
    shader(gl.FRAGMENT_SHADER,`
      precision highp float;
      uniform sampler2D scene;
      varying vec2 tex;
      void main(){ gl_FragColor=texture2D(scene,tex); }`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('face program');
    gl.useProgram(program);
    const [points,base]=erlanMesh;
    const indices=base.slice(), eyelids=new Map(), lip=new Map();
    // Bridge the openings in the MediaPipe topology. Give eyelid pairs
    // a shared closure line and the lips a set of opposing contacts.
    function bridge(upper,lower,eye){
      upper.forEach((u,i)=>{
        const l=lower[i],a=points[u],b=points[l];
        if(eye){
          const y=a[1]*.2+b[1]*.8;
          eyelids.set(u,y);eyelids.set(l,y);
        }else{
          const y=(a[1]+b[1])*.5;
          lip.set(u,[y,-1]);lip.set(l,[y,1]);
        }
        if(i){
          const p=upper[i-1],q=lower[i-1];
          if(p!==q)indices.push(p,q,u);
          if(u!==l)indices.push(u,q,l);
        }
      });
    }
    bridge([33,246,161,160,159,158,157,173,133],[33,7,163,144,145,153,154,155,133],true);
    bridge([362,398,384,385,386,387,388,466,263],[362,382,381,380,374,373,390,249,263],true);
    bridge([78,191,80,81,82,13,312,311,310,415,308],[78,95,88,178,87,14,317,402,318,324,308],false);
    const clamp=n=>Math.max(0,Math.min(1,n));
    const weights=points.map(([x,y,z],i)=>{
      const w=1-z/1850, dy=y-378+.175*(x-655), dx=x-655;
      const skin=clamp((1-((x-634)/124)**2-((y-315)/144)**2)*2.5);
      const jaw=clamp((dy+6)/15)*clamp((82-Math.abs(dx))/35);
      const mouth=clamp((74-Math.abs(dx))/28)*clamp((37-Math.abs(dy))/26);
      const brow=clamp((28-Math.abs(y-235+.16*(x-570)))/16);
      return {x:(x-635)*w,y:(y-315)*w,z,skin,jaw,mouth,brow,dy,dx,lid:eyelids.get(i),lip:lip.get(i)};
    });
    const data=new Float32Array(points.length*5);
    points.forEach(([x,y],i)=>{data[i*5+3]=x;data[i*5+4]=y});
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    for(const [key,n,offset] of [['position',3,0],['uv',2,12]]){
      const id=gl.getAttribLocation(program,key);
      gl.enableVertexAttribArray(id);gl.vertexAttribPointer(id,n,gl.FLOAT,false,20,offset);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,portrait);
    gl.enable(gl.DEPTH_TEST);
    let prev=-100, open=.78, round=0, startTime=performance.now();
    canvas.dataset.active='true';
    function render(now){
      if(closed)return;
      frame=requestAnimationFrame(render);
      if(now-prev<31||document.hidden)return;
      prev=now;
      const time=(now-startTime)/1000;
      const blink=Math.max(0,1-Math.abs((time+1.4)%3.83-3.6)*8.4);
      const {letter='',talking,listening}=sample();
      const goal=!talking?.35:/[мбпmpb\s.,!?]/i.test(letter)?.035:
        /[аяаәae]/i.test(letter)?1.44:/[оуұүөёoюү]/i.test(letter)?1.10:/[иыіei]/i.test(letter)?.6:.48;
      open+=(goal-open)*.58;
      round+=((/[оуұүөёoю]/i.test(letter)?1:0)-round)*.48;
      const yaw=.018*Math.sin(time*1.5)+.009*Math.sin(time*3.6);
      const nod=(talking?.017:.008)*Math.sin(time*3.8)+(listening?.023:0);
      const angle=(open-1)*.082;
      const s=Math.sin(angle),c=Math.cos(angle);
      weights.forEach((p,i)=>{
        let {x,y,z,skin,jaw,mouth,lip,dx,dy}=p;
        const hingeY=y+22,hingeZ=z+88;
        y+=jaw*((c-1)*hingeY+s*hingeZ);
        z+=jaw*((c-1)*hingeZ-s*hingeY);
        if(lip){
          const [line,side]=lip;
          y=p.y+(points[i][1]-line)*(open-1)+side*.2;
        }else if(mouth){
          y+=mouth*(open-1)*Math.min(0,dy/5)*1.3*(1-jaw);
        }
        x-=round*mouth*dx*.22;
        z+=round*mouth*5;
        if(p.lid!==undefined)y+=(p.lid-points[i][1])*blink*.96;
        y-=p.brow*(listening?3:1.3*Math.sin(time*3));
        data[i*5]=635+p.x+skin*(x-p.x+yaw*(z+55));
        data[i*5+1]=315+p.y+skin*(y-p.y+nod*(z+60));
        data[i*5+2]=p.z+skin*(z-p.z-yaw*x-nod*y);
      });
      gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
    }
    frame=requestAnimationFrame(render);
  }
}
