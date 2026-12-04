async (page) => {
 await page.waitForFunction(() => Boolean(window.campusDiagnostics));
 await page.getByRole('button', {name:'PC bez blokady myszy', exact:true}).click();
 const diagnostics = () => page.evaluate(() => window.campusDiagnostics);
 const aim = async (point) => {
  const state = await diagnostics();
  const dx=point[0]-state.camera[0],dy=point[1]-state.camera[1],dz=point[2]-state.camera[2];
  const yaw=Math.atan2(-dx,-dz),pitch=Math.atan2(dy,Math.hypot(dx,dz));
  const yawDelta=Math.atan2(Math.sin(yaw-state.rotation[1]),Math.cos(yaw-state.rotation[1]));
  await page.evaluate(({x,y}) => document.getElementById('game').dispatchEvent(new MouseEvent('mousemove',{buttons:4,movementX:x,movementY:y,bubbles:true})), {x:-yawDelta/.002,y:-(pitch-state.rotation[0])/.002});
 };
 const walk = async (x,y,z) => {
  const deadline=Date.now()+25000;
  let last=0;
  while(Date.now()<deadline){
   const state=await diagnostics();
   const distance=Math.hypot(state.player[0]-x,state.player[2]-z);
   if(distance<.14){await page.keyboard.up('w'); if(Math.abs(state.player[1]-y)>.4)throw Error('Wrong floor '+JSON.stringify({target:[x,y,z],actual:state.player}));return;}
   if(Date.now()-last>200){await aim([x,state.camera[1],z]);last=Date.now();}
   await page.keyboard.down('w');await page.waitForTimeout(60);
  }
  await page.keyboard.up('w');throw Error('Route blocked '+JSON.stringify({target:[x,y,z],state:await diagnostics()}));
 };
 await page.keyboard.press('e');
 if(!(await diagnostics()).phoneRead)throw Error('Phone failed');
 await page.keyboard.press('q');
 const route=[[.7,.85,-11],[-2,.85,-11.3],[-2,4.4,-4.3],[-2,4.4,-2.8],[0,4.4,0],[-8.3,4.4,0],[-8.3,4.4,-4.6],[-8.3,4.4,-6.8],[-7.2,4.4,-6.8]];
 for(const point of route)await walk(...point);
 await aim([-8,5.5,-11.5]);
 await page.screenshot({path:'output/playwright/classroom-day.png'});

 const take=async(kind,index=0)=>{
  const state=await diagnostics();const item=state.items.find(item=>item.kind===kind&&item.index===index&&!item.socket);
  await aim(item.position);await page.waitForTimeout(80);await page.keyboard.press('e');
  const after=await diagnostics();
  if(kind==='flashlight'){if(!after.flashlight)throw Error('Flashlight pickup failed');}
  else if(!after.held.includes(item.id))throw Error('Pickup failed '+kind+' '+JSON.stringify(after));
 };
 const useTarget=async(kind,index=0,socket=false)=>{
  const item=(await diagnostics()).items.find(item=>item.kind===kind&&item.index===index&&item.socket===socket);
  const point=kind==='door'?[.7,2.04,-12.326113]:item.position;
  await aim(point);await page.waitForTimeout(80);await page.mouse.click(640,360);
 };
 await useTarget('seat');
 if((await diagnostics()).phase!=='blackout')throw Error('Seat did not start lesson');
 await page.waitForFunction(()=>window.campusDiagnostics.phase==='night',undefined,{timeout:60000});
 if((await diagnostics()).people)throw Error('People visible at night');
 await take('flashlight');
 await page.screenshot({path:'output/playwright/classroom-night.png'});
 await page.keyboard.down('w');await page.waitForTimeout(80);await page.keyboard.up('w');
 for(const point of [[-8.3,4.4,-4.6],[-8.3,4.4,0],[0,4.4,0],[-2,4.4,-2.8],[-2,4.4,-4.3],[-2,.85,-11.3],[.7,.85,-10.3]])await walk(...point);
 if((await diagnostics()).phase!=='generator')throw Error('Locked exit did not advance objective');
 for(const point of [[0,.85,0],[12.8,.85,0],[12.8,.85,5],[14.8,.85,7]])await walk(...point);
 await page.screenshot({path:'output/playwright/service-room.png'});
 await take('fuelCan');await useTarget('fuelInlet');
 const can=(await diagnostics()).items.find(item=>item.kind==='fuelCan');
 if(!can.capOpen)throw Error('Can cap did not open');
 const inlet=(await diagnostics()).items.find(item=>item.kind==='fuelInlet');await aim(inlet.position);
 await page.mouse.down();
 try{await page.waitForFunction(()=>window.campusDiagnostics.fuel>=.9999,undefined,{timeout:15000});}finally{await page.mouse.up();}
 await page.keyboard.press('q');
 await walk(17.3,.85,5.1);
 for(let index=0;index<4;index++){
  await take('wire',index);await useTarget('wire',index,true);
  if((await diagnostics()).wires!==index+1)throw Error('Wire connection failed '+index);
 }
 await take('feed',0);
 for(const point of [[16.4,.85,5.5],[16.4,.85,8.8]])await walk(...point);
 await useTarget('feed',0,true);
 for(const point of [[16.4,.85,5.5],[18.5,.85,5.3]])await walk(...point);
 await take('feed',1);await useTarget('feed',1,true);
 for(const point of [[16.4,.85,5.5],[16.4,.85,8.8]])await walk(...point);
 await take('starter');await page.mouse.click(640,360);await page.waitForTimeout(600);await page.mouse.click(640,360);
 if(!(await diagnostics()).powered)throw Error('Generator did not start');
 await page.screenshot({path:'output/playwright/generator-running.png'});
 for(const point of [[16.4,.85,5.5],[13,.85,5]])await walk(...point);
 await useTarget('serviceDoor');
 for(const point of [[13,.85,0],[13.75,.85,-4.8],[17.5,.85,-6.8]])await walk(...point);
 for(let hit=0;hit<3;hit++){
  const terminal=(await diagnostics()).items.find(item=>item.kind==='terminal');await aim(terminal.position);
  await page.waitForFunction(()=>{const d=window.campusDiagnostics;return Math.abs(((d.markerAngle-d.hackCenter+540)%360)-180)<6},undefined,{timeout:8000});
  await page.mouse.click(640,360);await page.waitForTimeout(240);
  if((await diagnostics()).hackStreak!==hit+1)throw Error('Terminal hit failed '+hit);
 }
 await page.screenshot({path:'output/playwright/office.png'});
 for(const point of [[13.75,.85,-4.8],[13.75,.85,0],[.7,.85,0],[.7,.85,-10.3]])await walk(...point);
 await useTarget('door');await page.waitForTimeout(1200);
 await aim([.7,(await diagnostics()).camera[1],-18.5]);
 await page.keyboard.down('w');
 try{await page.waitForFunction(()=>window.campusDiagnostics.phase==='complete',undefined,{timeout:10000});}finally{await page.keyboard.up('w');}
 const complete=await diagnostics();
 if(complete.phase!=='complete')throw Error('Escape did not finish');
 await page.screenshot({path:'output/playwright/escape.png'});
 await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Od początku',exact:true}).click();
 const reset = await diagnostics();
 if(reset.phase!=='morning'||reset.fuel||reset.wires||reset.feeds||reset.flashlight||reset.phoneRead||!reset.people||reset.originalTorchVisible||reset.held.some(Boolean))throw Error('Reset failed '+JSON.stringify(reset));
 await page.getByRole('button',{name:'Graj — PC',exact:true}).click();
 await page.waitForTimeout(100);await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Od początku',exact:true}).waitFor({state:'visible'});
 return {result:'PASS',stage:'Full original route, puzzles, reset and pointer-lock menu',phase:complete.phase,elapsed:complete.elapsed,drawCalls:complete.drawCalls};
}
