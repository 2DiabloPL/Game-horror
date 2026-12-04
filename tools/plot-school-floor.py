import json
from PIL import Image,ImageDraw
r=json.load(open('output/school-floor-geometry.json'));im=Image.new('RGB',(1320,780),'white');draw=ImageDraw.Draw(im)
def xy(x,y):return ((x+28)*60,(43-y)*60)
for x in range(-28,-5):draw.line([xy(x,30),xy(x,43)],fill='#ddd');draw.text(xy(x,42.8),str(x),fill='blue')
for y in range(30,44):draw.line([xy(-28,y),xy(-6,y)],fill='#ddd');draw.text(xy(-27.8,y),str(y),fill='blue')
for name in ['F1R Walls']:
 d=r[name]
 for p in d['polys']:
  points=[]
  for i,index in enumerate(p):
   a=d['verts'][index];b=d['verts'][p[(i+1)%len(p)]]
   if (a[2]-8.4)*(b[2]-8.4)<0:
    t=(8.4-a[2])/(b[2]-a[2]);points.append(xy(a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])))
  if len(points)>=2:draw.line(points,fill='black',width=3)
for x,y,c in [(-15.8,36.95,'red'),(-17,36.95,'blue'),(-15,32.1,'green'),(-21.7,40.7,'orange')]:
 px,py=xy(x,y);draw.ellipse((px-7,py-7,px+7,py+7),fill=c)
im.save('output/classroom-map.png')
