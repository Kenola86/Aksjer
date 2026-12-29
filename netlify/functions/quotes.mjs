
export default async (request)=>{
  if(request.method!=='GET')return new Response('Method not allowed',{status:405});
  const raw=new URL(request.url).searchParams.get('symbols')||'DNB,ENH,PEN,BNOR,PROT,EPR,TEL';const stocks=[...new Set(raw.toUpperCase().split(',').map(s=>s.trim()))].filter(s=>/^[A-Z0-9-]{1,12}$/.test(s)).slice(0,60);if(!stocks.length)return new Response('No valid symbols',{status:400});const quotes=[],errors=[];
  for(const ticker of stocks){
    try{
      const url=`https://query1.finance.yahoo.com/v8/finance/chart/${ticker}.OL?range=2y&interval=1d`;
      const r=await fetch(url,{headers:{'User-Agent':'Mozilla/5.0 (compatible; PersonalPortfolio/1.0)','Accept':'application/json'},signal:AbortSignal.timeout(6500)});
      if(!r.ok)throw Error(`Yahoo HTTP ${r.status}`);
      const obj=await r.json();const result=obj?.chart?.result?.[0];
      if(!result)throw Error('Ingen kursdata');
      const meta=result.meta||{};const closes=result.indicators?.quote?.[0]?.close||[];
      const lastClose=[...closes].reverse().find(v=>Number.isFinite(v)&&v>0);
      const price=Number.isFinite(meta.regularMarketPrice)&&meta.regularMarketPrice>0?meta.regularMarketPrice:lastClose;
      if(!Number.isFinite(price)||price<=0)throw Error('Ugyldig kurs');
      if(meta.currency!=='NOK')throw Error('Valuta er ikke NOK');
      const times=result.timestamp||[];const points=times.map((t,i)=>({t,close:closes[i]})).filter(p=>Number.isFinite(p.close)&&p.close>0).sort((a,b)=>a.t-b.t);
      const now=new Date((meta.regularMarketTime||Date.now()/1000)*1000);const dateOf=t=>new Date(t*1000);const iso=d=>d.toISOString().slice(0,10);
      const dayStart=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()));
      const weekStart=new Date(dayStart);const dow=(dayStart.getUTCDay()+6)%7;weekStart.setUTCDate(weekStart.getUTCDate()-dow);
      const monthStart=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1));
      const yearStart=new Date(Date.UTC(now.getUTCFullYear(),0,1));
      function baseline(start){const eligible=points.filter(p=>p.t*1000<start.getTime());return eligible.length?eligible[eligible.length-1].close:null}
      const baselines={day:baseline(dayStart),week:baseline(weekStart),month:baseline(monthStart),year:baseline(yearStart)};
      quotes.push({ticker,price,currency:'NOK',timestamp:meta.regularMarketTime||null,source:'Yahoo Finance',baselines});
    }catch(e){errors.push({ticker,message:String(e.message).slice(0,120)})}
  }
  return new Response(JSON.stringify({quotes,errors,updatedAt:new Date().toISOString()}),{status:200,headers:{'content-type':'application/json; charset=utf-8','cache-control':'public, max-age=300'}});
};
