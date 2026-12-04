async(page)=>{
 await page.waitForTimeout(1100);
 const d=await page.evaluate(()=>window.campusDiagnostics);
 await page.evaluate(({x,y})=>document.getElementById('game').dispatchEvent(new MouseEvent('mousemove',{buttons:4,movementX:x,movementY:y,bubbles:true})),{x:d.rotation[1]/.002,y:d.rotation[0]/.002});
 await page.keyboard.down('w');await page.waitForFunction(()=>window.campusDiagnostics.phase==='complete',undefined,{timeout:10000});await page.keyboard.up('w');
 await page.screenshot({path:'output/playwright/escape.png'});
 return await page.evaluate(()=>({phase:window.campusDiagnostics.phase,elapsed:window.campusDiagnostics.elapsed,player:window.campusDiagnostics.player}));
}
