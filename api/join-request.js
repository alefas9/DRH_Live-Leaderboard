
// Vercel Node function. Credentials remain exclusively on the server.
const CHANNEL = '1557020826602315878';
const ACTION = 'drh_join';
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const { TURNSTILE_SITE_KEY: sitekey, TURNSTILE_SECRET_KEY: secret, DRH_JOIN_WEBHOOK_URL: webhook, DRH_JOIN_HOSTNAMES: hosts } = process.env;
  const allowed = (hosts || '').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean);
  const configured = !!(sitekey && secret && allowed.length && /^https:\/\/discord\.com\/api\/webhooks\/\d+\/[A-Za-z0-9_-]+$/.test(webhook || ''));
  if (req.method === 'GET') return res.status(configured ? 200 : 503).json(configured ? {sitekey} : {error:'unavailable'});
  if (req.method !== 'POST') {res.setHeader('Allow','GET, POST');return res.status(405).json({error:'method'});}
  if (!configured) return res.status(503).json({error:'unavailable'});
  let origin; try { origin = new URL(req.headers.origin); } catch { return res.status(403).json({error:'origin'}); }
  if (origin.protocol !== 'https:' || !allowed.includes(origin.hostname)) return res.status(403).json({error:'origin'});
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) return res.status(415).json({error:'format'});
  let body = req.body;
  try { if (typeof body === 'string') body = JSON.parse(body); } catch {return res.status(400).json({error:'format'});}
  const username = typeof body?.username === 'string' ? body.username.trim() : '';
  const token = body?.token;
  if (!/^[a-z0-9_.]{2,32}$/.test(username) || username.includes('..') || typeof token !== 'string' || !token || token.length > 2048) return res.status(400).json({error:'invalid'});
  try {
    const check = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {method:'POST',body:new URLSearchParams({secret,response:token}),signal:AbortSignal.timeout(8000)});
    if (!check.ok) return res.status(503).json({error:'unavailable'});
    const result = await check.json();
    if (!result.success || result.action !== ACTION || result.hostname !== origin.hostname) return res.status(400).json({error:'captcha'});
    const meta = await fetch(webhook,{signal:AbortSignal.timeout(8000),redirect:'error'});
    if (!meta.ok || (await meta.json()).channel_id !== CHANNEL) return res.status(503).json({error:'unavailable'});
    const sent = await fetch(webhook+'?wait=true',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'Race Director',allowed_mentions:{parse:[]},embeds:[{title:'NEW JOIN REQUEST',color:0x22D3EE,fields:[{name:'Discord username',value:username},{name:'CAPTCHA',value:'Verified'},{name:'Status',value:'PENDING — Admin review required'}],footer:{text:'Admins: reply with APPROVED or REJECTED. Send invitation manually after approval.'}}]}),signal:AbortSignal.timeout(8000),redirect:'error'});
    if (!sent.ok) return res.status(503).json({error:'delivery'});
    const message = await sent.json();
    if (!message.id || message.channel_id !== CHANNEL) return res.status(503).json({error:'delivery'});
    return res.status(200).json({ok:true});
  } catch { return res.status(503).json({error:'unavailable'}); }
};
