async(page)=>{
await page.reload();await page.waitForTimeout(4000);
await page.keyboard.press('F9');await page.waitForTimeout(500);
const opts=await page.locator('select[aria-label="Lista obiektów"] option').allTextContents();
const sel=page.locator('select[aria-label="Lista obiektów"]');
const g=opts.find(o=>/gener|agreg/i.test(o))||opts[5];
await sel.selectOption({label:g});await page.waitForTimeout(500);
await page.screenshot({path:'output/editor.png'});
await page.keyboard.press('ArrowRight');await page.keyboard.press('KeyE');await page.waitForTimeout(900);
return {g,n:opts.length,status:await page.locator('[role=status]').last().textContent()};
}
