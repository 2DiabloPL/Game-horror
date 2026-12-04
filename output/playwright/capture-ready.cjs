async(page)=>{
 await page.screenshot({path:'output/playwright/entrance-ready.png'});
 return {title:await page.title(),ready:await page.evaluate(()=>Boolean(window.campusDiagnostics))};
}
