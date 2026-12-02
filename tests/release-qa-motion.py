from pathlib import Path
from playwright.sync_api import sync_playwright
import re, json,base64,mimetypes,sys
import os
root=Path(__file__).resolve().parents[1]
if len(sys.argv)<2: raise SystemExit('Usage: python tests/release-qa.py /path/to/Week8/site_data.json')
out=Path(os.environ.get('DRH_QA_OUTPUT','/tmp/drh-release-qa'));out.mkdir(parents=True,exist_ok=True)
html=(root/'index.html').read_text()
html=re.sub(r'<link[^>]+(?:https://|rel="(?:manifest|preload|icon|apple-touch-icon)")[^>]*>', '',html)
html=html.replace('<link rel="stylesheet" href="styles.css">','<style>'+ (root/'styles.css').read_text()+'</style>')
html=re.sub(r'<script src="([^\"]+)"(?: defer)?></script>',lambda m:'<script>'+ (root/m[1]).read_text().replace('</script>','<\\/script>')+'</script>', html)
# Run unchanged app scripts and actual export in a real browser with injected fixture transport.
actual=json.loads(Path(sys.argv[1]).read_text())
fixture=json.dumps(actual,ensure_ascii=False).replace('</','<\\/')
html=html.replace('<head>','<head><script>window.qaActual='+fixture+''';window.qaCalls=[];window.qaMode="stale_then_fresh";window.qaFixture=structuredClone(qaActual);qaFixture.generated_at='''+json.dumps(os.environ.get('DRH_QA_TIMESTAMP'))+'''||new Date().toISOString();window.fetch=async(url)=>{qaCalls.push(String(url));if(qaMode==="offline")throw new Error("offline QA fixture");let v=structuredClone(qaFixture);if(qaMode==="stale_then_fresh"&&String(url).includes("workers.dev"))v.generated_at=new Date(Date.now()-20*60000).toISOString();return {ok:true,json:async()=>v}};</script>''')
def image(m):
 f=root/m[2]
 if not f.is_file() or f.suffix not in ['.png','.webp','.svg','.jpg']:return m[0]
 return m[1]+ 'data:'+mimetypes.guess_type(str(f))[0]+';base64,'+base64.b64encode(f.read_bytes()).decode()+m[3]
html=re.sub(r'((?:src|poster)="|url\([\'\"]?)([^\s"\'\):]+\.(?:png|webp|svg|jpg))(["\']?\)?)',image,html)
results=[]
def check(label,v,details=None):
 results.append({'test':label,'pass':bool(v),'detail':details});print(('PASS' if v else 'FAIL'),label,details if details is not None else '',flush=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'],timeout=12000)
 for w,h in [(1440,900),(1024,768),(390,844),(320,568)]:
  page=b.new_page(viewport={'width':w,'height':h},reduced_motion='no-preference'); errs=[];page.on('pageerror',lambda e:errs.append(str(e)));page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded',timeout=20000);page.wait_for_function('window.__drhFeedStatus === "verified"',timeout=7000);page.wait_for_timeout(200)
  if w==1440:
   check('Actual Week 8 export and embedded snapshot validate',page.evaluate('validFeed(qaActual)&&validFeed(FALLBACK)'))
   check('Stale gateway falls through to fresh API',page.evaluate('qaCalls[0].includes("workers.dev")&&qaCalls[1].includes("api.github.com")&&state.data.week_no===8'),page.evaluate('qaCalls'))
   check('Round-bound YouTube URL from actual export',page.locator('#rc-btn').get_attribute('href')=='https://www.youtube.com/watch?v=u55YySUno6I')
   check('Track Reveal official RD; Intelligence suppressed',page.locator('#drh-inline-reveal [data-rd-cat]').count()==1 and page.locator('#drh-inline-reveal .drh-radio-intel').count()==0)
   check('Reject unbound legacy and wrong-round/season video',page.evaluate('''() => {let d=state.derivedByClass['5inch'];return revealVideoId({...qaActual,track_reveal:null,trackReveal:{youtube_id:'u55YySUno6I'}}, {...d,trackReveal:null})===null&&revealVideoId({...qaActual,track_reveal:{...qaActual.track_reveal,week_no:7}}, {...d,trackReveal:null})===null&&revealVideoId({...qaActual,track_reveal:{...qaActual.track_reveal,season:2025}}, {...d,trackReveal:null})===null}'''))
   check('Lap formatting and no fake zero',page.evaluate('fmtTime(59.9996)==="1:00.000" && fmtTime(44.814)==="0:44.814" && fmtTime(null)==="—" && fmtTime("")==="—" && fmtTime(false)==="—" && fmtGap(-.249)==="−0.249s"'))
   check('Malformed export rejected',page.evaluate('!validFeed({...qaActual,weekly_titles:[null]})&&!validFeed({...qaActual,current_leaderboard:{"5inch":[{pilot:"QA",time:-1}]}})'))
  typography=page.evaluate("""() => {const e=q=>document.querySelector(q),f=q=>getComputedStyle(e(q)).fontSize; const p=getComputedStyle(e('#fastlap'),'::before'),date=getComputedStyle(e('#hr-date'));return {accent:p.position,accentGap:p.marginBottom,dateMargin:date.marginLeft,label:f('#fl-kick'),note:f('#hr-text'),width:document.documentElement.scrollWidth}}""")
  check(f'{w}px: Hero accent in flow, 12px separation, compact date, role scale',typography['accent']=='static' and typography['accentGap']=='12px' and typography['dateMargin']=='0px' and typography['label']=='11px' and typography['note']=='16px' and typography['width']==w,typography)
  brand=page.evaluate("""() => {let a=document.querySelector('.drh-hero-brand').getBoundingClientRect(),b=document.querySelector('.hero-title').getBoundingClientRect(),m=document.querySelector('.drh-hero-brand .drh-broadcast-mark');return {aligned:Math.abs(a.x-b.x)<=1,gap:b.y-a.bottom,size:parseFloat(getComputedStyle(m).fontSize)}}""")
  check(f'{w}px: Hero brand aligned above title',brand['aligned'] and brand['gap']>=12 and brand['size']==11,brand)
  check(f'{w}px: Reveal info hairline removed',page.evaluate('getComputedStyle(document.querySelector("#track-reveal .rc-info")).borderTopWidth==="0px"'))
  check(f'{w}px: Rivalry column alignment',page.evaluate("""() => {let rows=[...document.querySelectorAll('#rivalries .riv-card')];let cols=rows.map(r=>[...r.querySelectorAll('.riv-side .pav,.riv-mid,.riv-side .nm')].map(e=>{let b=e.getBoundingClientRect();return b.x}));return rows.length>0&&cols.every(c=>c.every((x,i)=>Math.abs(x-cols[0][i])<1.5))}"""))
  # actual RD message present on Week8. Ensure no intersecting content rectangles.
  rects=page.evaluate('''() => {const qs=['.hero-center','#hero-radio','#fastlap','.hero-bar'];const rs=qs.map(q=>{let e=document.querySelector(q),r=e.getBoundingClientRect();return {q,x:r.x,y:r.y,w:r.width,h:r.height,scroll:e.scrollWidth,client:e.clientWidth}});let overlaps=[];for(let i=0;i<rs.length;i++)for(let j=i+1;j<rs.length;j++){let a=rs[i],b=rs[j];if(a.w&&a.h&&b.w&&b.h&&Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)>1&&Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>1)overlaps.push([a.q,b.q])}return {rs,overlaps,doc:document.documentElement.scrollWidth}}''')
  check(f'{w}px: Hero RD visible; no content overlap, document fits',not rects['overlaps'] and rects['doc']==w and rects['rs'][1]['h']>0,rects)
  motion=page.evaluate("""() => ({feed:getComputedStyle(document.querySelector('#drh-feed-badge .dot')).animationName,rd:getComputedStyle(document.querySelector('#drh-inline-reveal [data-rd-cat] > .drh-radio-head > span:first-child'),'::before').animationName,heroAutoplay:document.querySelector('#hero video').autoplay})""")
  check(f'{w}px: normal motion verified and RD pulses, hero autoplay enabled',motion['feed']=='drhVerifiedPulse' and motion['rd']=='drh-rd-only-pulse' and motion['heroAutoplay'],motion)
  page.screenshot(path=str(out/f'hero-{w}.png'),animations='disabled',timeout=5000)
  # v10.6 layout geometry: real browser rectangles, no synthetic visual pass.
  layout=page.evaluate("""() => {const r=q=>{const e=document.querySelector(q);if(!e)return null;const t=e.getBoundingClientRect();return {x:t.x,y:t.y,w:t.width,h:t.height,right:t.right,bottom:t.bottom}};return {bar:r('.hero-bar'),hero:r('#hero'),countdown:r('#event-countdown'),label:r('.rc-cd-l'),date:r('#cd-date'),gap:r('.ch-gap-divider'),p1:r('.ch-p1 .ch-points'),a1:r('.ch-p1 .ch-avatar .pav'),p2:r('.ch-p2 .ch-points'),a2:r('.ch-p2 .ch-avatar .pav'),rival:r('.riv-side .pav')}}""")
  check(f'{w}px: Hero telemetry flush with countdown',abs(layout['bar']['bottom']-layout['countdown']['y'])<=1,layout)
  check(f'{w}px: Countdown label/date gap <= 8px',0<=layout['date']['y']-layout['label']['bottom']<=8,layout['date']['y']-layout['label']['bottom'])
  if layout['gap'] and layout['a1'] and layout['a2']:
   check(f'{w}px: Title Fight mirrored order',layout['p1']['x']<layout['a1']['x']<layout['gap']['x']<layout['a2']['x']<layout['p2']['x'],layout)
   check(f'{w}px: Title Fight portrait size',min(layout['a1']['w'],layout['a2']['w'])>= (56 if w<=600 else 64),[layout['a1'],layout['a2']])
   page.locator('#championship-artifact').scroll_into_view_if_needed();page.screenshot(path=str(out/f'title-fight-{w}.png'),animations='disabled',timeout=5000)
  if layout['rival']:
   check(f'{w}px: Rivalry avatar enlarged',layout['rival']['w']>=min(64,layout['rival']['h']) and layout['rival']['h']>=64,layout['rival'])
  # interactive keyboard flow: actual focus, keyboard activation, Esc restoration.
  if w<=1180:
   menu=page.locator('#mobile-nav-toggle');menu.focus();page.keyboard.press('Enter');check(f'{w}px: mobile nav keyboard',menu.get_attribute('aria-expanded')=='true' and page.locator('.nav-links a').first.is_visible());page.keyboard.press('Escape');check(f'{w}px: mobile nav Escape',menu.get_attribute('aria-expanded')=='false' and page.evaluate('document.activeElement.id')=='mobile-nav-toggle')
  cta=page.locator('#onboard-open');cta.focus();page.keyboard.press('Enter');check(f'{w}px: Hero CTA opens dialog, focus moves',page.locator('#onboard-modal.on').count()==1 and page.evaluate('document.activeElement.id')=='onboard-close');page.keyboard.press('Escape');check(f'{w}px: onboarding Esc returns focus',page.locator('#onboard-modal.on').count()==0 and page.evaluate('document.activeElement.id')=='onboard-open')
  first=page.locator('#lb-body .lb-pilot-button').first;first.focus();page.keyboard.press('Enter');check(f'{w}px: pilot keyboard opens drawer',page.locator('#drawer.on').count()==1 and page.evaluate('document.activeElement.id')=='dr-close');page.keyboard.press('Escape');check(f'{w}px: drawer closes and focus returns',page.locator('#drawer.on').count()==0 and page.evaluate('document.activeElement.classList.contains("lb-pilot-button")'))
  # Three actual modes (native buttons, keyboard access) and mobile chart measurement.
  prog=page.locator('[data-mode=progression]');prog.focus();page.keyboard.press('Enter');page.wait_for_timeout(200)
  metrics=page.evaluate('''() => {let svg=document.querySelector('.progress-chart svg');if(!svg)return null;let text=svg.querySelector('text'),scale=svg.getScreenCTM().a;return {w:svg.getBoundingClientRect().width,h:svg.getBoundingClientRect().height,svgWidth:svg.viewBox.baseVal.width,screenFont:parseFloat(getComputedStyle(text).fontSize)*scale,legend:document.querySelectorAll('.progress-legend>span').length,doc:document.documentElement.scrollWidth}}''')
  check(f'{w}px: Progression top6 and >=11px screen labels',metrics and metrics['screenFont']>=10.99 and metrics['legend']==6 and metrics['doc']==w,metrics)
  page.locator('#lb-progression').scroll_into_view_if_needed();page.screenshot(path=str(out/f'progression-{w}.png'),animations='disabled',timeout=5000)
  page.locator('#lt-week').focus();page.keyboard.press('Enter');check(f'{w}px: switch back to weekly table',page.locator('#lt-week').get_attribute('aria-pressed')=='true' and page.locator('#lb-body').is_visible())
  if w==390:
   # Same timestamp, only titles changed. Test transport generates a cloned export; never persists fixture changes.
   changed=page.evaluate('''async () => {const name=qaFixture.current_leaderboard['5inch'][0].pilot; const last=qaFixture.weekly_titles.at(-1);const before=document.querySelector('#lb-body .lb-row .lb-awards:not(.lb-awards-inline)').textContent;const title=before.includes('Rising Star')?'PB Machine':'Rising Star';last.titles=last.titles.filter(t=>t.pilot!==name);last.titles.unshift({pilot:name,title,desc:'QA fixture only'});qaMode='fresh';await fetchNow();return {before,after:document.querySelector('#lb-body .lb-row .lb-awards:not(.lb-awards-inline)').textContent,title}}''')
   check('weekly_titles-only update re-renders table',changed['title'] in changed['after'] and changed['before']!=changed['after'],changed)
   missing=page.evaluate('''async () => {qaFixture.current_leaderboard['5inch'][1].time=null;await fetchNow();let rows=[...document.querySelectorAll('#lb-body .lb-row')];return rows.slice(0,3).map(r=>[r.querySelector('.rk').textContent,r.querySelector('.gap').textContent,r.querySelector('.percent').textContent,r.querySelector('.val').textContent])}''')
   check('Missing lap is unranked, no false time or gap; next gap unknown',missing[1]==['—','—','—','—'] and missing[2][1]=='—' and missing[2][2]!='—',missing)
   # Missing row drawer target should be FIRST LAP, no JS error.
   page.locator('#lb-body .lb-pilot-button').nth(1).focus();page.keyboard.press('Enter');check('Missing lap drawer target',page.locator('.dr-target-value').inner_text()=='FIRST LAP');page.keyboard.press('Escape')
   # three contenders and no incorrect duplicate gap separator
   three=page.evaluate('''async () => {const s=qaFixture.season_standings['5inch'];s[1].points=s[0].points-4;s[2].points=s[0].points-7;await fetchNow();return {n:document.querySelectorAll('#ch-contenders .ch-contender').length,dividers:document.querySelectorAll('#ch-contenders .ch-gap-divider').length,label:document.querySelector('#ch-round-state').textContent,w:document.querySelector('#ch-contenders').getBoundingClientRect().width,doc:document.documentElement.scrollWidth}}''')
   check('Three contenders: three correct pilots, one explicit P1–P3 gap, mobile width',three['n']==3 and three['dividers']==0 and '+7 PTS' in three['label'] and three['w']>=340 and three['doc']==390,three)
   # invalid fixture and old payload never replace last accepted export
   protected=page.evaluate('''async () => {let accepted=state.data.generated_at;qaFixture.current_leaderboard['5inch'][0].time=-5;await fetchNow();let invalid=state.data.generated_at===accepted&&state.data.current_leaderboard['5inch'][0].time>0;qaFixture=structuredClone(qaActual);qaMode='fresh';await fetchNow();return {invalid,rollback:state.data.generated_at===accepted,status:state.feedStatus}}''')
   check('Reject malformed and rollback export, retain last known data',protected['invalid'] and protected['rollback'] and protected['status']=='stale',protected)
   # No fake progression when historical sum conflicts with official points.
   page.locator('[data-mode=progression]').focus();page.keyboard.press('Enter');check('Conflicting season points fail closed in Progression','Δεν υπάρχουν πλήρη' in page.locator('#lb-progression').inner_text())
  check(f'{w}px: no uncaught application JS errors',len(errs)==0,errs)
  page.close()
 b.close()
(out/'release-test-results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))
print('TOTAL',len(results),'PASS',sum(x['pass'] for x in results),'FAIL',sum(not x['pass'] for x in results),flush=True)

if not all(x["pass"] for x in results): sys.exit(1)
