from pathlib import Path
import json
routes=json.loads(Path('src/game/fixtures/school-routes.json').read_text(encoding='utf-8-sig'))
common=r'''
const d=()=>page.evaluate(()=>window.campusDiagnostics);
const aim=async(p)=>{const s=await d();const dx=p[0]-s.camera[0],dy=p[1]-s.camera[1],dz=p[2]-s.camera[2];const yaw=Math.atan2(-dx,-dz),pitch=Math.atan2(dy,Math.hypot(dx,dz));const delta=Math.atan2(Math.sin(yaw-s.rotation[1]),Math.cos(yaw-s.rotation[1]));await page.evaluate(({x,y})=>document.getElementById('game').dispatchEvent(new MouseEvent('mousemove',{buttons:4,movementX:x,movementY:y,bubbles:true})),{x:-delta/.002,y:-(pitch-s.rotation[0])/.002});};
const walk=async(x,y,z)=>{const end=Date.now()+45000;let last=0;while(Date.now()<end){const s=await d();const dist=Math.hypot(s.player[0]-x,s.player[2]-z);if(dist<.035){await page.keyboard.up('Shift');await page.keyboard.up('w');await page.waitForTimeout(50);const a=await d();if(Math.abs(a.player[1]-y)>.14)throw Error('Floor '+JSON.stringify({goal:[x,y,z],actual:a.player}));return;}if(dist<.45){await page.keyboard.up('Shift');await page.keyboard.up('w');await aim([x,s.camera[1],z]);await page.keyboard.down('w');await page.waitForTimeout(12);await page.keyboard.up('w');await page.waitForTimeout(18);}else{await page.keyboard.down('Shift');if(Date.now()-last>100){await aim([x,s.camera[1],z]);last=Date.now();}await page.keyboard.down('w');await page.waitForTimeout(25);}}await page.keyboard.up('w');throw Error('Blocked '+JSON.stringify({goal:[x,y,z],state:await d()}));};
const path=async(points)=>{for(const p of points)await walk(...p);};
const up=[[-21.7,3.34,-38.9],[-26.3,5.24,-38.9],[-26.3,5.24,-40.7],[-21.7,7.14,-40.7]];
const down=[[-21.7,7.14,-40.7],[-26.3,5.24,-40.7],[-26.3,5.24,-38.9],[-21.7,3.34,-38.9]];
const basement=[[-21.7,3.34,-40.7],[-26.3,1.68,-40.7],[-26.3,1.68,-38.9],[-21.7,.02,-38.9]];
const take=async(kind,index=0)=>{const item=(await d()).items.find(i=>i.kind===kind&&i.index===index&&!i.socket);await aim(item.position);await page.waitForTimeout(80);await page.keyboard.press('e');const s=await d();if(kind==='flashlight'?!s.flashlight:!s.held.includes(item.id))throw Error('Pickup '+kind+' '+JSON.stringify(s));};
const use=async(kind,index=0,socket=false)=>{const item=(await d()).items.find(i=>i.kind===kind&&i.index===index&&i.socket===socket);await aim(kind==='door'?[item.position[0],item.position[1],item.position[2]+1.4]:item.position);await page.waitForTimeout(80);await page.mouse.click(640,360);};
'''
stages=[r'''
await page.waitForFunction(()=>Boolean(window.campusDiagnostics));await page.getByRole('button',{name:'PC bez blokady myszy',exact:true}).click();await page.waitForTimeout(400);
const start=await d();if(start.generatorVolume!==0||start.audioLoops.includes('engine'))throw Error('Generator audible at spawn');if(start.building.source!=='School Assets.blend')throw Error('Wrong building');
await aim([27,6,.4]);await page.screenshot({path:'output/playwright/blend-school-entry.png'});await page.keyboard.press('t');await page.waitForTimeout(450);await page.screenshot({path:'output/playwright/blend-school-phone.png'});await page.keyboard.press('q');
await walk(32.4,3.34,1.2);await walk(32.4,3.34,.4);await path(routes.entry);await path(routes.classroom);
await aim([-15,4.5,-32.9]);await page.screenshot({path:'output/playwright/blend-classroom-day.png'});await use('seat');if((await d()).phase!=='blackout')throw Error('Seat failed');
await page.waitForFunction(()=>window.campusDiagnostics.phase==='night',undefined,{timeout:45000});const night=await d();if(night.audioLoops.includes('hallway')||night.audioLoops.includes('classroom'))throw Error('Day audio survived night');await take('flashlight');await page.screenshot({path:'output/playwright/blend-classroom-night.png'});return {result:'PASS',stage:1,player:(await d()).player};
''',r'''
await page.keyboard.down('w');await page.waitForTimeout(80);await page.keyboard.up('w');await page.waitForTimeout(1200);
await path([...routes.classroom].reverse());await path([...routes.entry].reverse());await walk(32.4,3.34,1.2);if((await d()).phase!=='generator')throw Error('Exit did not reveal generator objective');
await walk(32.4,3.34,.4);await path(routes.entry);return {result:'PASS',stage:2,phase:(await d()).phase,player:(await d()).player};
''',r'''
await path(routes.generator);await aim([-4,4.3,-34.665]);await page.screenshot({path:'output/playwright/blend-generator-room.png'});
await take('fuelCan');await use('fuelInlet');const inlet=(await d()).items.find(i=>i.kind==='fuelInlet');await aim(inlet.position);await page.mouse.down();try{await page.waitForFunction(()=>window.campusDiagnostics.fuel>=.9999,undefined,{timeout:10000});}finally{await page.mouse.up();}await page.keyboard.press('q');
await path(routes.wires);for(let i=0;i<4;i++){await take('wire',i);await use('wire',i,true);if((await d()).wires!==i+1)throw Error('Wire '+i);}
await take('feed',0);await path(routes.starter);await use('feed',0,true);await path(routes.feedB);await take('feed',1);await use('feed',1,true);await path([...routes.feedB].reverse());await take('starter');await page.mouse.click(640,360);await page.waitForTimeout(650);await page.mouse.click(640,360);await page.waitForTimeout(400);
const powered=await d();if(!powered.powered||powered.generatorVolume!==0||powered.audioLoops.includes('engine')||!powered.inGeneratorRoom)throw Error('Generator or room audio failed '+JSON.stringify(powered));await aim([-4,4.3,-34.665]);await page.screenshot({path:'output/playwright/blend-generator-running.png'});
await path(routes.feedB);await walk(-2.05,3.34,-33.3);await path(routes.office);await page.waitForTimeout(100);const outside=await d();if(outside.generatorVolume!==0||outside.inGeneratorRoom)throw Error('Generator leaked outside room');
for(let hit=0;hit<3;hit++){await aim((await d()).items.find(i=>i.kind==='terminal').position);await page.waitForFunction(()=>{const s=window.campusDiagnostics;return Math.abs(((s.markerAngle-s.hackCenter+540)%360)-180)<6},undefined,{timeout:8000});await page.mouse.click(640,360);await page.waitForTimeout(240);if((await d()).hackStreak!==hit+1)throw Error('Terminal '+hit);}
await page.screenshot({path:'output/playwright/blend-office.png'});return {result:'PASS',stage:3,phase:(await d()).phase,mutedOutside:outside.generatorVolume};
''',r'''
await path(routes.return);
await walk(32.4,3.34,1.2);await walk(34.4,2.33575,.7);await use('door');await page.waitForTimeout(1100);await aim([44,3,1.2]);await page.keyboard.down('w');try{await page.waitForFunction(()=>window.campusDiagnostics.phase==='complete',undefined,{timeout:12000});}finally{await page.keyboard.up('w');}const end=await d();if(end.phase!=='complete')throw Error('Escape failed');await page.screenshot({path:'output/playwright/blend-escape.png'});
await page.keyboard.press('Escape');await page.getByRole('button',{name:'Od początku',exact:true}).click();const reset=await d();if(reset.phase!=='morning'||reset.phoneRead||reset.generatorVolume||reset.held.some(Boolean)||reset.player[0]!==43)throw Error('Reset failed');return{result:'PASS',stage:4,phase:end.phase,elapsed:end.elapsed};
''']
for i,stage in enumerate(stages,1):
 Path(f'tools/playtest-blend-{i}.cjs').write_text('async (page) => {\nconst routes='+json.dumps(routes)+';\n'+common+stage+'\n}',encoding='utf-8')



