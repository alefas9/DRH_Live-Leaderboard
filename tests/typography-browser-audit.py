from pathlib import Path
exec((Path(__file__).with_name("release-qa.py")).read_text().split("results=[]")[0])
mp=json.loads((root/'tests/typography-role-map-v11.4.json').read_text()); groups=mp['groups']; result=[]
js='''groups=>{const out={total:0,matched:0,unmapped:[],mismatched:[]},all=Array.from(document.querySelectorAll('body *')).filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility==='visible'&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&!e.closest('script,style,svg'));const root=getComputedStyle(document.documentElement);let probe=document.createElement('span');probe.style.cssText='position:absolute;visibility:hidden';document.body.append(probe);let expected={};for(const g of groups){let k=g.role;probe.style.fontSize=`var(--fs-${k})`;probe.style.lineHeight=`var(--lh-${k})`;let c=getComputedStyle(probe);expected[k]=[c.fontSize,c.lineHeight]};probe.remove();for(let e of all){out.total++;let g=[...groups].reverse().find(g=>g.selectors.some(s=>e.matches(s)));let inherited=false;if(!g){let a=e.parentElement;while(a&&a!==document.body){g=[...groups].reverse().find(g=>g.selectors.some(s=>a.matches(s)));if(g){inherited=true;break;}a=a.parentElement;}}let c=getComputedStyle(e),r={section:e.closest('section')?.id||'',tag:e.tagName,id:e.id,cls:e.className,text:[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent.trim()).join(' ').slice(0,70),size:c.fontSize,line:c.lineHeight,family:c.fontFamily,weight:c.fontWeight};if(!g){out.unmapped.push(r);continue;}out.matched++;let [size,line]=expected[g.role];if(Math.abs(parseFloat(c.fontSize)-parseFloat(size))>.1||Math.abs(parseFloat(c.lineHeight)-parseFloat(line))>.2||(!inherited&&String(g.weight)!==c.fontWeight))out.mismatched.push({...r,role:g.role,expectedSize:size,expectedLine:line,expectedWeight:g.weight,inherited});}return out}'''
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']);
 for w,h in [(1440,900),(1024,768),(390,844),(320,568)]:
  page=b.new_page(viewport={'width':w,'height':h},reduced_motion='reduce');page.route('**/*',lambda r:r.abort());page.set_content(html,wait_until='domcontentloaded');page.wait_for_function('window.__drhFeedStatus === "verified"');page.add_style_tag(content='.reveal{opacity:1!important;visibility:visible!important;transform:none!important}');
  for mode in ['current','season','progression']:
   page.locator('[data-mode='+mode+']').first.click();page.wait_for_timeout(60);result.append({'width':w,'state':mode,**page.evaluate(js,groups)})
  page.locator('#lt-week').click();page.locator('#lb-body .lb-pilot-button').first.click();result.append({'width':w,'state':'drawer',**page.evaluate(js,groups)});page.keyboard.press('Escape');page.locator('#onboard-open').click();result.append({'width':w,'state':'onboard',**page.evaluate(js,groups)});page.close()
 b.close()
(root/'tests/typography-browser-audit-v11.4.json').write_text(json.dumps(result,ensure_ascii=False,indent=2));print('states',len(result),'observations',sum(x['total'] for x in result),'mapped or inherited',sum(x['matched'] for x in result),'unmapped',sum(len(x['unmapped']) for x in result),'mismatches',sum(len(x['mismatched']) for x in result))
for k in ['unmapped','mismatched']:
 seen={}
 for x in result:
  for r in x[k]:seen.setdefault((r['section'],r['tag'],r['id'],str(r['cls'])),r)
 print(k,len(seen));print('\n'.join(str(r) for r in seen.values()))
