// Simple voxel-style horror demo using Three.js
(function(){
  let scene, camera, renderer;
  const blocks = [];
  const monsters = [];
  let keys = {};
  const player = { x:0, y:2, z:0, height:1.6, speed:5, yaw:0, pitch:0, velocityY:0 };
  let audioCtx, droneGain;

  function makePixelTexture(color){
    const size = 16;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = color;
    ctx.fillRect(0,0,size,size);
    // add subtle noise
    for(let i=0;i<60;i++){
      ctx.fillStyle = 'rgba(0,0,0,'+ (Math.random()*0.08) +')';
      ctx.fillRect(Math.floor(Math.random()*size), Math.floor(Math.random()*size),1,1);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    return tex;
  }

  function addBlock(x,y,z,color){
    const geo = new THREE.BoxGeometry(1,1,1);
    const mat = new THREE.MeshLambertMaterial({ map: makePixelTexture(color) });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x+0.5, y+0.5, z+0.5);
    scene.add(m);
    blocks.push(m);
    return m;
  }

  function buildLevel(){
    const size = 20;
    for(let x=-size/2; x<size/2; x++){
      for(let z=-size/2; z<size/2; z++){
        addBlock(x, -1, z, '#3b2714'); // ground underfloor
      }
    }
    // perimeter walls
    for(let i=-9;i<=9;i++){
      addBlock(i,0,-9,'#2b2b2b');
      addBlock(i,0,9,'#2b2b2b');
      addBlock(-9,0,i,'#2b2b2b');
      addBlock(9,0,i,'#2b2b2b');
    }
    // random interior walls to make corridors
    for(let i=0;i<80;i++){
      const x = Math.floor((Math.random()*16)-8);
      const z = Math.floor((Math.random()*16)-8);
      const h = 1 + Math.floor(Math.random()*2);
      for(let y=0;y<h;y++) addBlock(x,y,z,'#151515');
    }
  }

  function spawnMonsters(){
    for(let i=0;i<6;i++){
      const m = addBlock(Math.floor(Math.random()*12)-6,0, Math.floor(Math.random()*12)-6, '#000000');
      // add glowing 'eyes'
      const eyeGeo = new THREE.BoxGeometry(0.2,0.2,0.2);
      const eyeMat = new THREE.MeshBasicMaterial({color:0xff2222});
      const e1 = new THREE.Mesh(eyeGeo, eyeMat);
      const e2 = new THREE.Mesh(eyeGeo, eyeMat);
      e1.position.set(0.2,0.3,0.51); e2.position.set(-0.2,0.3,0.51);
      m.add(e1); m.add(e2);
      monsters.push({mesh:m, dir: new THREE.Vector3(Math.random()-0.5,0,Math.random()-0.5).normalize(), speed:0.8 + Math.random()*0.8});
    }
  }

  function init(){
    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x05060a, 0.08);

    camera = new THREE.PerspectiveCamera(75, window.innerWidth/window.innerHeight, 0.1, 1000);
    camera.position.set(player.x, player.y, player.z);

    renderer = new THREE.WebGLRenderer({antialias:false});
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.max(1, window.devicePixelRatio||1));
    document.body.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0x606070, 0.6);
    scene.add(ambient);
    const dir = new THREE.DirectionalLight(0xfff0e0, 0.7);
    dir.position.set(5,10,2);
    scene.add(dir);

    buildLevel();
    spawnMonsters();

    window.addEventListener('resize', ()=>{
      camera.aspect = window.innerWidth/window.innerHeight; camera.updateProjectionMatrix(); renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // input
    document.addEventListener('keydown', e=> keys[e.code]=true);
    document.addEventListener('keyup', e=> keys[e.code]=false);

    // mouse look
    document.addEventListener('mousemove', (e)=>{
      if(document.pointerLockElement===renderer.domElement){
        player.yaw -= e.movementX * 0.0022;
        player.pitch -= e.movementY * 0.0022;
        player.pitch = Math.max(-1.2, Math.min(1.2, player.pitch));
      }
    });

    // simple audio drone
    try{
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      droneGain = audioCtx.createGain();
      osc.type = 'sine'; osc.frequency.value = 40;
      droneGain.gain.value = 0.0;
      osc.connect(droneGain); droneGain.connect(audioCtx.destination); osc.start();
    }catch(e){ console.warn('Audio not available', e); }

    animate();
  }

  function collideCandidate(cx,cz){
    for(const b of blocks){
      const bx = Math.floor(b.position.x-0.5);
      const bz = Math.floor(b.position.z-0.5);
      const by = Math.floor(b.position.y-0.5);
      if(Math.abs(cx - (bx+0.5)) < 0.9 && Math.abs(cz - (bz+0.5)) < 0.9){
        // treat blocks at or above 0 as collidable
        if(by >= 0) return true;
      }
    }
    return false;
  }

  function animate(){
    requestAnimationFrame(animate);

    // movement
    const forward = (keys['KeyW']?1:0) - (keys['KeyS']?1:0);
    const strafe = (keys['KeyD']?1:0) - (keys['KeyA']?1:0);
    const speed = player.speed * (keys['ShiftLeft']?1.6:1);
    const dx = (Math.cos(player.yaw)*forward + Math.sin(player.yaw)*strafe) * speed * 0.016;
    const dz = (Math.sin(-player.yaw)*forward + Math.cos(player.yaw)*strafe) * speed * 0.016;

    // try move X then Z with simple collision checks
    let nx = player.x + dx;
    let nz = player.z;
    if(!collideCandidate(nx, nz)) player.x = nx;
    nx = player.x; nz = player.z + dz;
    if(!collideCandidate(nx, nz)) player.z = nz;

    // gravity
    player.velocityY -= 9.8 * 0.016;
    player.y += player.velocityY * 0.016;
    const groundY = 1 + 0; // eye height relative to ground
    if(player.y < groundY){ player.y = groundY; player.velocityY = 0; }

    // update camera
    camera.position.set(player.x, player.y, player.z);
    camera.rotation.set(player.pitch, player.yaw, 0, 'ZYX');

    // monsters move
    for(const m of monsters){
      m.mesh.position.x += m.dir.x * m.speed * 0.016;
      m.mesh.position.z += m.dir.z * m.speed * 0.016;
      if(Math.random() < 0.01) m.dir.set(Math.random()-0.5,0,Math.random()-0.5).normalize();
      const dist = camera.position.distanceTo(m.mesh.position);
      if(dist < 2.2){
        flashScreen();
      }
    }

    // flicker ambient light by adjusting fog density slightly
    if(scene.fog) scene.fog.density = 0.06 + Math.random()*0.02;

    renderer.render(scene, camera);
  }

  // visual flash when monsters are close
  let flashEl;
  function flashScreen(){
    if(!flashEl){ flashEl = document.createElement('div'); flashEl.style.position='fixed'; flashEl.style.inset=0; flashEl.style.pointerEvents='none'; flashEl.style.background='rgba(120,0,0,0.18)'; flashEl.style.mixBlendMode='screen'; document.body.appendChild(flashEl);} 
    flashEl.style.opacity = '1';
    setTimeout(()=> flashEl.style.opacity='0', 120);
  }

  // start sequence: hide overlay, enable pointer lock
  function start(){
    const overlay = document.getElementById('overlay'); if(overlay) overlay.style.display='none';
    if(audioCtx) droneGain.gain.linearRampToValueAtTime(0.12, audioCtx.currentTime + 1);
    init();
    const el = renderer.domElement;
    el.requestPointerLock = el.requestPointerLock || el.mozRequestPointerLock;
    el.onclick = ()=> el.requestPointerLock();
    document.addEventListener('pointerlockchange', ()=>{
      // when locked, resume audio if needed
      if(document.pointerLockElement === el){ if(audioCtx && audioCtx.state === 'suspended') audioCtx.resume(); }
    });
  }

  // hook start button
  window.addEventListener('load', ()=>{
    const btn = document.getElementById('startBtn');
    if(btn){ btn.addEventListener('click', ()=>{
      start();
    }); }
    // also allow space to jump when in game
    document.addEventListener('keydown', e=>{ if(e.code==='Space'){ if(player.velocityY===0) player.velocityY = 5; } });
  });

})();
