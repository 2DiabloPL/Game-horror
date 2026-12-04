"""Sequential real-input browser walkthrough; leaves the first failing stage inspectable."""
import subprocess,shutil,sys
from pathlib import Path
cli=[shutil.which('npx.cmd'),'--yes','--package','@playwright/cli','playwright-cli','-s=school-ground']
root=Path(__file__).resolve().parents[1]
subprocess.run([*cli,'reload'],cwd=root,check=True,stdout=subprocess.DEVNULL)
for stage in range(1,5):
 print('START stage',stage,flush=True)
 result=subprocess.run([*cli,'run-code','--filename',f'tools/playtest-blend-{stage}.cjs'],cwd=root,capture_output=True,text=True,encoding='utf-8',errors='replace',timeout=300)
 (root/'docs'/f'blend-playtest-{stage}.log').write_text(result.stdout+result.stderr,encoding='utf-8')
 print(result.stdout.split('### Ran Playwright code')[0].strip(),flush=True)
 if result.returncode or '### Error' in result.stdout:
  print('FAILED stage',stage,flush=True);sys.exit(1)
print('FULL SCHOOL WALKTHROUGH PASS',flush=True)
