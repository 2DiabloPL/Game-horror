import * as T from 'three';import{schoolFixture}from'../src/game/SchoolFixture';import{PlayerMovement}from'../src/player/PlayerMovement';import{writeFileSync}from'node:fs';
const w=schoolFixture(),solids=w.activeSolids(),m=new PlayerMovement(w);const step=.2;
function route(start:number[],goal:number[]){
 const [sx,level,sz]=start;const cache=new Map<string,boolean>();const key=(x:number,z:number)=>x+','+z;const point=(x:number,z:number)=>new T.Vector3(x*step,level,z*step);
 const free=(x:number,z:number)=>{const k=key(x,z);if(cache.has(k))return cache.get(k)!;const p=point(x,z);const h=m.groundHeight(p.clone().add(new T.Vector3(0,.5,0)),solids);let ok=h!==null&&Math.abs(h-level)<.07;if(ok)for(const d of [[1,0],[-1,0],[0,1],[0,-1]]){for(const height of [.28,.9,1.5]){const ray=new T.Raycaster(p.clone().add(new T.Vector3(0,height,0)),new T.Vector3(d[0],0,d[1]),0,.3);if(ray.intersectObjects(solids,false).length){ok=false;break;}}if(!ok)break;}cache.set(k,ok);return ok;};
 const nearest=(p:number[])=>{let best:number[]|null=null,dist=Infinity;for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++){const x=Math.round(p[0]/step)+a,z=Math.round(p[2]/step)+b,d=Math.hypot(x*step-p[0],z*step-p[2]);if(d<dist&&free(x,z)){best=[x,z];dist=d;}}if(!best)throw Error('No free point near '+p);return best;};
 const from=nearest(start),to=nearest(goal);const heuristic=(x:number,z:number)=>Math.abs(x-to[0])+Math.abs(z-to[1]);
 const open=[from],g=new Map([[key(...from as [number,number]),0]]),prev=new Map<string,string>();let found='';const closed=new Set<string>();
 while(open.length){let best=0,score=Infinity;for(let i=0;i<open.length;i++){const p=open[i],v=g.get(key(p[0],p[1]))!+heuristic(p[0],p[1]);if(v<score){score=v;best=i;}}const [x,z]=open.splice(best,1)[0],k=key(x,z);if(closed.has(k))continue;closed.add(k);if(x===to[0]&&z===to[1]){found=k;break;}for(const[dX,dZ]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dX,nz=z+dZ,nk=key(nx,nz);if(closed.has(nk)||!free(nx,nz))continue;const ng=g.get(k)!+1;if(ng<(g.get(nk)??Infinity)){g.set(nk,ng);prev.set(nk,k);open.push([nx,nz]);}}if(closed.size>80000)break;}
 if(!found)throw Error('No route '+JSON.stringify({start,goal,from,to,visited:closed.size}));
 const path:number[][]=[];let k:string|undefined=found;while(k){const[x,z]=k.split(',').map(Number);path.unshift([x*step,level,z*step]);k=prev.get(k);}const compact=path.filter((p,i)=>i===0||i===path.length-1||((p[0]-path[i-1][0])*(path[i+1][2]-p[2])!==(p[2]-path[i-1][2])*(path[i+1][0]-p[0])));
 console.log('PATH',JSON.stringify({start,goal,nodes:closed.size,points:compact}));return compact;
}
const routes={
 entry:route([32.4,3.34,.4],[29,3.34,5.5]),
 classroom:route([29,3.34,8.5],[11.5762,3.34,35.9]),
 toStairs:route([11.5762,3.34,35.9],[24.57,3.34,34.8]),
 generator:route([26.3,.02,34.8],[15.22,.02,38.95]),
 office:route([24.57,3.34,34.8],[32.85,3.34,9.58]),
 wires:route([15.22,.02,38.95],[15.87,.02,36.09]),
 starter:route([15.87,.02,36.09],[15.285,.02,38.495]),
 feedB:route([15.285,.02,38.495],[16.65,.02,36.22]),
 return:route([32.85,3.34,9.58],[29,3.34,8.4])
};writeFileSync('src/game/fixtures/school-routes.json',JSON.stringify(routes,null,2));
