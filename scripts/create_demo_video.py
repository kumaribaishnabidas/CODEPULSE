#!/usr/bin/env python3
# Generates an illustrative CODEPULSE product walkthrough MP4.
# Dashboard values and UI panels are explanatory mockups, not live account data.
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
import subprocess
W,H,FPS=1280,720,12
OUT=Path("dist"); OUT.mkdir(exist_ok=True,parents=True)
FONT="/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"; BOLD="/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
def f(n,b=False): return ImageFont.truetype(BOLD if b else FONT,n)
N="#09275f"; K="#080a0e"; WHT="#fff"; M="#66758e"; P="#f3f6fb"; L="#dce3ee"
def box(d,xy,r,fill,outline=None,w=1): d.rounded_rectangle(xy,radius=r,fill=fill,outline=outline,width=w)
def slide(k,t,s):
 im=Image.new("RGB",(W,H),WHT); d=ImageDraw.Draw(im); d.rectangle((0,0,W,10),fill=N); d.text((76,52),"CODEPULSE",font=f(22,True),fill=K); d.text((76,90),k.upper(),font=f(13,True),fill=N); d.text((76,142),t,font=f(40,True),fill=K); d.text((76,202),s,font=f(18),fill=M); d.line((76,650,1204,650),fill=L,width=2); d.text((76,670),"DEVELOPER INTELLIGENCE PLATFORM",font=f(12,True),fill=M); d.text((1025,670),"ILLUSTRATIVE WALKTHROUGH",font=f(11,True),fill=N); return im
S=[]
im=Image.new("RGB",(W,H),WHT); d=ImageDraw.Draw(im); d.rectangle((0,0,18,H),fill=N); box(d,(90,100,390,400),28,WHT,N,5); d.text((128,135),"C",font=f(190,True),fill=K); d.text((228,145),"P",font=f(180,True),fill=N); d.line([(115,270),(205,270),(226,238),(248,306),(274,220),(298,276),(355,276)],fill=N,width=8); d.text((460,160),"CODEPULSE",font=f(68,True),fill=K); d.text((465,250),"Engineering context,",font=f(34),fill=N); d.text((465,300),"grounded in repository data.",font=f(34),fill=N); d.text((465,390),"A guided look at the platform",font=f(21),fill=M); d.text((90,650),"BLACK  /  WHITE  /  NAVY",font=f(14,True),fill=N); S.append(im)
im=slide("01 / Product overview","See the work behind the code.","One workspace for repository activity, collaboration, and engineering signals."); d=ImageDraw.Draw(im); box(d,(76,290,1204,590),12,P,L,2); d.text((112,326),"REPOSITORY INTELLIGENCE",font=f(14,True),fill=N); d.text((112,370),"Understand how software moves.",font=f(31,True),fill=K); d.text((112,426),"Follow delivery flow, explore activity, and inspect transparent indicators.",font=f(18),fill=M); box(d,(112,495,340,548),8,N); d.text((143,510),"EXPLORE WORKSPACE",font=f(14,True),fill=WHT)
for i,(a,b) in enumerate([("READ-ONLY","GitHub data"),("TRACEABLE","Source signals"),("TRANSPARENT","Methodology")]): x=700+i*155; d.text((x,350),a,font=f(12,True),fill=N); d.text((x,380),b,font=f(13),fill=M)
S.append(im)
im=slide("02 / Workspace dashboard","A focused view of repository activity.","Bring key engineering signals into a single overview."); d=ImageDraw.Draw(im); box(d,(76,285,1204,598),10,"#fbfcfe",L,2); d.rectangle((76,285,270,598),fill="#f0f3f8"); d.text((98,310),"WORKSPACE",font=f(13,True),fill=N)
for j,t in enumerate(["Overview","Activity timeline","Compare repos","Integrations","Profile"]): d.text((100,365+j*42),t,font=f(14,j==0),fill=N if j==0 else M)
for i,(lab,val,desc) in enumerate([("COMMITS","128","Repository events"),("OPEN PULL REQUESTS","12","Awaiting next step"),("MERGED PRS","34","Within this window")]): x=300+i*285; box(d,(x,325,x+255,435),8,WHT,L,2); d.text((x+18,343),lab,font=f(11,True),fill=M); d.text((x+18,370),val,font=f(32,True),fill=K); d.text((x+18,410),desc,font=f(11),fill=M)
box(d,(300,455,1165,570),8,WHT,L,2); d.text((322,470),"WEEKLY CONTRIBUTIONS",font=f(12,True),fill=N)
for i,h in enumerate([38,62,48,78,57,90,64,75,48,100,70,83,60,92,73]): x=335+i*52; d.rounded_rectangle((x,555-h*.65,x+23,555),radius=4,fill=N if i%3 else "#7189ae")
S.append(im)
im=slide("03 / Work visibility","Find work that may need attention.","Review stale issues, pending reviews, draft pull requests, and unassigned work."); d=ImageDraw.Draw(im); box(d,(76,285,1204,595),10,"#fbfcfe",L,2)
for i,(tag,title,meta) in enumerate([("PULL REQUEST","Refactor repository sync","Review requested · 4 days ago"),("ISSUE","Improve onboarding guidance","No assignee · 8 days ago"),("PULL REQUEST","Update analytics tests","Draft · 2 days ago")]): y=315+i*88; box(d,(105,y,1170,y+68),7,WHT,L); d.text((128,y+12),tag,font=f(10,True),fill=N); d.text((340,y+10),title,font=f(17,True),fill=K); d.text((340,y+38),meta,font=f(12),fill=M); d.text((1080,y+22),"VIEW  ↗",font=f(11,True),fill=N)
S.append(im)
im=slide("04 / Source indicators","Inspect code structure with context.","Explore bounded static indicators; this is not a full security audit or code-quality verdict."); d=ImageDraw.Draw(im); box(d,(76,285,1204,595),10,"#fbfcfe",L,2); d.text((112,320),"SOURCE ANALYSIS",font=f(13,True),fill=N); d.text((112,360),"Sample coverage",font=f(18,True),fill=K); box(d,(112,405,720,432),12,"#e6ebf3"); box(d,(112,405,560,432),12,N); d.text((112,450),"74% of eligible files inspected in this illustrative sample",font=f(14),fill=M)
for i,(a,b) in enumerate([("LONG FUNCTIONS","12"),("TODO / FIXME","8"),("COMPLEXITY FLAGS","5")]): x=790+i*125; d.text((x,355),a,font=f(10,True),fill=M); d.text((x,395),b,font=f(30,True),fill=N)
d.text((112,535),"Sampling limits and metric methodology remain visible alongside results.",font=f(14),fill=N); S.append(im)
im=slide("05 / Activity timeline","Trace events across the repository.","Inspect commits, issues, pull-request lifecycle events, and analysis snapshots."); d=ImageDraw.Draw(im); box(d,(76,285,1204,595),10,"#fbfcfe",L,2); d.text((112,315),"FILTERED ACTIVITY",font=f(13,True),fill=N)
for i,(tm,kind,desc) in enumerate([("TODAY","COMMIT","Harden repository validation"),("YESTERDAY","PULL REQUEST","Analytics update merged"),("3 DAYS AGO","ISSUE","Onboarding task opened"),("5 DAYS AGO","SNAPSHOT","Source analysis captured")]): y=355+i*54; d.ellipse((118,y+5,132,y+19),fill=N); d.line((125,y+19,125,y+47),fill=L,width=2); d.text((155,y),tm,font=f(10,True),fill=M); d.text((310,y),kind,font=f(11,True),fill=N); d.text((500,y),desc,font=f(15),fill=K)
box(d,(975,315,1150,357),7,WHT,N,2); d.text((997,328),"EXPORT CSV  ↓",font=f(11,True),fill=N); S.append(im)
im=slide("06 / Repository comparison","Compare trends without oversimplifying them.","Review bounded metrics and historical snapshots side by side."); d=ImageDraw.Draw(im); box(d,(76,285,1204,595),10,"#fbfcfe",L,2)
for x,name,vals in [(115,"REPOSITORY A",[72,60,83]),(665,"REPOSITORY B",[55,78,68])]:
 d.text((x,320),name,font=f(14,True),fill=N)
 for j,(lab,v) in enumerate(zip(["Coverage","Long functions","Maintenance signals"],vals)): y=375+j*58; d.text((x,y),lab,font=f(13),fill=M); box(d,(x+175,y+1,x+440,y+20),8,"#e7ecf4"); box(d,(x+175,y+1,x+175+265*v/100,y+20),8,N)
d.text((565,570),"METRIC DIFFERENCES ARE CONTEXT, NOT A QUALITY RANKING",font=f(11,True),fill=N); S.append(im)
im=Image.new("RGB",(W,H),WHT); d=ImageDraw.Draw(im); d.rectangle((0,0,18,H),fill=N); d.text((100,160),"CODEPULSE",font=f(72,True),fill=K); d.text((105,260),"Engineering context, grounded in real repository data.",font=f(27),fill=N); d.line((105,340,1160,340),fill=L,width=2); d.text((105,390),"Explore the project",font=f(22,True),fill=K); d.text((105,438),"github.com/kumaribaishnabidas/CODEPULSE",font=f(19),fill=N); d.text((105,650),"ILLUSTRATIVE PRODUCT WALKTHROUGH  ·  NOT A LIVE ACCOUNT RECORDING",font=f(12,True),fill=M); S.append(im)
frames=[]; per=54; fade=10
for i,im in enumerate(S):
 for j in range(per): frames.append(Image.blend(S[i-1],im,(j+1)/(fade+1)) if i and j<fade else im)
for i,im in enumerate(frames): im.save(OUT/f"frame-{i:04d}.jpg",quality=88)
subprocess.run(["ffmpeg","-y","-loglevel","error","-framerate",str(FPS),"-i",str(OUT/"frame-%04d.jpg"),"-c:v","libx264","-pix_fmt","yuv420p","-crf","21","-movflags","+faststart",str(OUT/"CODEPULSE-demo-video.mp4")],check=True)
S[0].save(OUT/"CODEPULSE-demo-thumbnail.png")
