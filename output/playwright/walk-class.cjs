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
 return {result:'PASS',stage:'Reached classroom using original route',state:await diagnostics()};
}
