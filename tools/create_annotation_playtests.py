from pathlib import Path
import runpy,json
v=runpy.run_path('tools/create_blend_playtests.py');common=v['common'].replace("[item.position[0],item.position[1],item.position[2]+1.4]","[item.position[0]+1.4,item.position[1],item.position[2]]")
stages=v['stages'];stages[0]=stages[0].replace('await path(routes.entry);await path(routes.classroom);','await path(routes.entry);await path(routes.classroom);').replace('[-15,4.5,-32.9]','[12,4.5,39.5]')
stages[1]="""await page.keyboard.down('w');await page.waitForTimeout(80);await page.keyboard.up('w');await page.waitForTimeout(1200);await path([...routes.classroom].reverse());if((await d()).phase!=='generator')throw Error('Exit objective');await path(routes.classroom);await path(routes.toStairs);await path([[24.57246,1.68,38.65],[26.3,1.68,38.65],[26.3,.02,34.8]]);return {result:'PASS',stage:2};"""
s=stages[2].replace('[-4,4.3,-34.665]','[16,1,37.6]');a=s.index('await path(routes.feedB);await walk(-2.05');b=s.index('await page.waitForTimeout(100);const outside',a);s=s[:a]+"await path(routes.feedB);await path([...routes.feedB].reverse());await path([...routes.starter].reverse());await path([...routes.wires].reverse());await path([...routes.generator].reverse());await path([[26.3,1.68,38.65],[24.57246,1.68,38.65],[24.57246,3.34,34.8]]);await path(routes.office);"+s[b:];stages[2]=s
s=stages[3];a=s.index('await path(routes.return);');b=s.index("await use('door');",a);s=s[:a]+"await path(routes.return);"+s[b:];s=s.replace('await aim([44,3,1.2])','await aim([29,4.9,2])');stages[3]=s
routes=json.loads(Path('src/game/fixtures/school-routes.json').read_text())
for i,s in enumerate(stages,1):Path(f'tools/playtest-blend-{i}.cjs').write_text('async(page)=>{const routes='+json.dumps(routes)+';'+common+s+'}',encoding='utf-8')
