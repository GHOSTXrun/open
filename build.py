from pathlib import Path
import json,re,base64,os
os.chdir(Path(__file__).resolve().parent)
s=Path('site')
def uri(b,m):
 return 'data:'+m+';base64,'+base64.b64encode(b).decode()
def txt(n):return (s/n).read_text(encoding='utf8')
data={p.stem:json.loads(p.read_bytes()) for p in Path('data').glob('*.json')}
for p in Path('data').glob('*.img'):
 b=p.read_bytes()
 data[p.stem]=uri(b,'image/'+('png' if b.startswith(b'\x89PNG') else 'jpeg'))
h=re.sub('<link [^>]*(?:googleapis|gstatic|stylesheet)[^>]*>','',txt('index.html'))
css=re.sub(r'url\(/(fonts/[^)]+)\)',lambda x:'url('+uri((s/x[1]).read_bytes(),'font/ttf')+')',txt('css/fonts.css'))+txt('css/app.css')
h=h.replace('/img/logo.png',uri((s/'img/logo.png').read_bytes(),'image/png')).replace('</head>','<style>'+css+'</style></head>')
mods={}
for p in (s/'js').glob('*.js'):
 j=p.read_text(encoding='utf8')
 if p.stem=='wallet':
  j="""export const address=()=>null, sessionToken=address, restore=address, onChange=address, state=()=>({wallets:[],address:null}), connect=async()=>{throw Error('Offline preview')}, disconnect=connect, signIn=connect, signTransaction=connect;"""
 if p.stem=='api':
  j="""const db=JSON.parse(document.querySelector('#db').textContent);
export const post=async()=>{throw Error('离线预览不支持提交')};
export const get=async(k,q={})=>{
 const x=db[k+(q.mint?'-'+q.mint:'')]; if(!x)return post();
 const y=JSON.parse(JSON.stringify(x)); if(k==='live'&&q.after)y.logs=y.logs.filter(l=>l.i>q.after);return y;
};
export const img=url=>db[(url||'').split('/').pop()]||'';"""
 j=re.sub(r"""(['"])\./([\w-]+\.js)\1""",r"'oc/\2'",j)
 j=j.replace('location.pathname',"(location.hash.startsWith('#/')?location.hash.slice(1).split('#')[0]:'/')").replace("history.pushState(null, '', path)","history.pushState(null, '', '#'+path)").replace("history.replaceState(null, '', ","history.replaceState(null, '', '#'+").replace('if (!location.hash) window.scrollTo','window.scrollTo')
 mods['oc/'+p.name]=uri(j.encode(),'text/javascript')
end="""<div style="position:fixed;bottom:4px;right:6px;z-index:99999;color:#ffe797;background:#1a1b20;padding:5px 10px;font:12px sans-serif;pointer-events:none">离线快照 · 2026-12-19 · 钱包与交易已停用</div>
<script type="application/json" id="db">"""+json.dumps(data).replace('<',r'\u003c')+"""</script><script type="importmap">"""+json.dumps(dict(imports=mods))+"""</script><script type="module">import 'oc/app.js';</script>"""
h=h.replace('<script type="module" src="/js/app.js"></script>',end)
Path('Preview.html').write_text(h,encoding='utf8')
routes=['/','/models','/account','/launch','/me','/chat','/docs','/how']+['/docs/'+x for x in re.findall(r"^  \['[A-Z ]+', '([\w-]+)'",txt('js/docs.js'),re.M)]+[k+c['mint'] for c in data['state']['coins'] for k in ['/m/','/chat/']]
Path('Pages.html').write_text('<meta charset=utf-8><title>OpenCompute 本地目录</title><style>body{background:#101417;color:white;font:16px/1.85 monospace;margin:5%}a{color:#87dbca;overflow-wrap:anywhere}</style><h1>OpenCompute 离线页面目录</h1>'+''.join(f'<div><a href="Preview.html#{r}">{r}</a></div>' for r in routes),encoding='utf8')
