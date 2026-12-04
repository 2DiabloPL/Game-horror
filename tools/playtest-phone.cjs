async (page) => {
 await page.waitForFunction(()=>Boolean(window.campusDiagnostics));
 await page.getByRole('button',{name:'PC bez blokady myszy',exact:true}).click();
 await page.keyboard.press('t');
 await page.waitForTimeout(500);
 const opened = await page.evaluate(()=>window.campusDiagnostics);
 if(!opened.phoneVisible || !opened.phoneRead || !opened.held[2]) throw Error('T failed to draw phone');
 if(opened.audioLoops.length) throw Error('Unexpected looping audio');
 await page.screenshot({path:'output/playwright/phone-drawn.png'});
 await page.keyboard.press('t');
 await page.waitForTimeout(500);
 if(await page.evaluate(()=>window.campusDiagnostics.phoneVisible)) throw Error('T failed to stow phone');
 await page.screenshot({path:'output/playwright/phone-stowed.png'});
 await page.keyboard.press('t'); await page.waitForTimeout(100); await page.keyboard.press('q'); await page.waitForTimeout(500);
 if(await page.evaluate(()=>window.campusDiagnostics.phoneVisible)) throw Error('Q failed to stow phone');
 await page.keyboard.press('t'); await page.waitForTimeout(500); await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Od początku',exact:true}).click();
 const reset = await page.evaluate(()=>window.campusDiagnostics);
 if(reset.phoneRead || reset.phoneVisible || reset.held.some(Boolean) || reset.audioLoops.length) throw Error('Reset failed');
 await page.getByRole('button',{name:'PC bez blokady myszy',exact:true}).click();
 await page.keyboard.press('e'); await page.waitForTimeout(500);
 if(!(await page.evaluate(()=>window.campusDiagnostics)).phoneRead) throw Error('E compatibility failed');
 await page.keyboard.press('q');
 return {result:'PASS',generatorSize:opened.generatorSize,loops:opened.audioLoops,checks:['T draw/stow','Q stow','rapid draw/stow','reset','E compatibility','morning audio']};
}
