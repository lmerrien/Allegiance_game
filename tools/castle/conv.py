import re,sys
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
import castle_gen
D,S=castle_gen.optionA2()
body=D+'<g transform="translate(-270 -330)">'+S+'</g>'
body=body.replace('\n','')
M={'#C9D8EF':'bev0','#6F93C9':'bev1','#2B4C85':'bev2','#0F1B33':'bev3','#3C68AE':'wall0','#2E5189':'wall1','#101D36':'wall2','#4A74B8':'top','#3F67A8':'floor','#1F3A6B':'flagEdge','#9FC0EE':'lt2'}
for k,v in M.items(): body=body.replace(k,'@%s@'%v)
simple=re.sub(r'<rect[^>]*filter="url\(#grain\)"[^>]*/>','',body)
print(len(body),len(simple),sorted(set(re.findall(r'#[0-9A-Fa-f]{6}',body))))
p=__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)),'..','..','public','pieces.js')
s=open(p).read()
esc=lambda t:t.replace('\\','\\\\').replace('"','\\"')
s=re.sub(r'  var CASTLE_TPL = ".*?";\n','  var CASTLE_TPL = "%s";\n'%esc(body).replace('\\','\\\\') if False else '  var CASTLE_TPL = "%s";\n'%esc(body),s,count=1,flags=re.S) if False else s
def rep(name,txt):
    global s
    a=s.index('  var %s = "'%name); b=s.index('";\n',a)+3
    s=s[:a]+'  var %s = "%s";\n'%(name,esc(txt))+s[b:]
rep('CASTLE_TPL',body); rep('CASTLE_TPL_SIMPLE',simple)
open(p,'w').write(s)
