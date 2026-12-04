async(page)=>{
 const d=await page.evaluate(()=>window.campusDiagnostics);
 const target=[.7,2.04,-12.326113];
 const dx=target[0]-d.camera[0],dy=target[1]-d.camera[1],dz=target[2]-d.camera[2];
 const yaw=Math.atan2(-dx,-dz),pitch=Math.atan2(dy,Math.hypot(dx,dz));
 const change=Math.atan2(Math.sin(yaw-d.rotation[1]),Math.cos(yaw-d.rotation[1]));
 await page.evaluate(({x,y})=>document.getElementById('game').dispatchEvent(new MouseEvent('mousemove',{buttons:4,movementX:x,movementY:y,bubbles:true})),{x:-change/.002,y:-(pitch-d.rotation[0])/.002});
 await page.waitForTimeout(80);await page.keyboard.press('e');
 const after=await page.evaluate(()=>window.campusDiagnostics);
 await page.screenshot({path:'output/playwright/exit-door-check.png'});
 return {opened:after.doorOpen,phase:after.phase};
}
