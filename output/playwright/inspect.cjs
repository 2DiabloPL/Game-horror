async(page)=>{
 await page.waitForFunction(()=>Boolean(window.campusDiagnostics),{timeout:30000});
 await page.screenshot({path:'output/playwright/entrance.png'});
 return await page.evaluate(()=>window.campusDiagnostics);
}
