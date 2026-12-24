import sys, json
from playwright.sync_api import sync_playwright
JS = r"""([seed, flags])=>{ Math.random = mulberry32(seed); initGame({seed: seed, demo:true, reveal:true}); G.paused=false; for (const f of flags) G[f]=true;
  const S={tombes:0, releves:0, morts:0, cause:{}, engages:0, reussis:0, interrompus:0, sauvTouches:0, enAttente:0, dblDegats:0, attAid:[], attStab:[], evac:[], dispo:[], dMed:[], grappe:[], expl:{}};
  const oex=explode; let EX=null; S.nExpl={}; S.explEtat={};
  explode=function(x,y,dmg,ap,splash,team,owner,skip,air,from){ const p=EX; EX={k:(owner&&owner.type?owner.type:(from==='top'?'frappe':'sans tireur'))+' '+Math.round(dmg)}; if(dmg>100/0.6) S.nExpl[EX.k]=(S.nExpl[EX.k]||0)+1; const r=oex.apply(this,arguments); EX=p; return r; };
  const info=new Map(), og=goDown, ok=killUnit, orv=revive, od=damage, oe=endAid; let step=0; const seen=new Map();
  damage=function(t,amt,src,ex,from){ if(ex&&t&&!t.dead){ const k=t.id+':'+(src?src.id:'x')+':'+step+':'+Math.round(amt*10); if(seen.has(k)) S.dblDegats++; else seen.set(k,1); } if(t&&t.down&&!t.dead) t._ld={ex:!!ex, amt, w:EX?EX.k:(src?src.type+' direct':'?'), st:step, team: src?src.team:-1}; return od.apply(this,arguments); };
  goDown=function(t){ const r=og.apply(this,arguments); if(t.down&&!info.has(t)){ S.tombes++; let n=0,dm=1e9; for(const e of G.units){ if(e.dead||e.down||e.team!==t.team||e.kind!=='inf'||e===t) continue; const d=Math.hypot(e.x-t.x,e.y-t.y); if(d<175&&!e.busy&&e.sup<=0.85) n++; if(e.def.medic&&d<dm) dm=d; } S.dispo.push(n); if(dm<1e9) S.dMed.push(Math.round(dm)); info.set(t,{t0:G.time,aid:false,stab:false,ok:false}); } return r; };
  endAid=function(u){ const a=u.aid; if(a&&a.t&&info.has(a.t)){ const i=info.get(a.t); if(!a.t.stab&&a.t.down&&!a.t.dead&&!i.ok) S.interrompus++; } return oe.apply(this,arguments); };
  killUnit=function(u){ const i=info.get(u); if(u.aid&&!u.dead) S.sauvTouches++;
    if(i&&u.down&&!u.dead){ S.morts++; let c; const ld=u._ld; if(u.bleed<=0.5) c='hémorragie'+(i.stab?' (stabilisé)':i.aid?' (secours engagé)':' (sans secours)'); else if(ld&&ld.st>=step-1&&ld.ex){ c='explosion'; S.expl[ld.w]=(S.expl[ld.w]||0)+1; const et=i.stab?'stabilisé':u.aidId?'secours en cours':'seul'; S.explEtat[et]=(S.explEtat[et]||0)+1; if(ld.team===u.team) c='explosion amie'; let n=0; for(const e of G.units) if(!e.dead&&e!==u&&e.team===u.team&&e.kind==='inf'&&Math.hypot(e.x-u.x,e.y-u.y)<45) n++; S.grappe.push(n); } else if(G.teams[u.team].gaveUp) c='capitulation (retiré)'; else c='autre'; S.cause[c]=(S.cause[c]||0)+1; info.delete(u);} return ok.apply(this,arguments); };
  revive=function(t){ if(info.has(t)){ S.releves++; S.evac.push(G.time-info.get(t).t0); info.delete(t);} return orv.apply(this,arguments); };
  const t0=performance.now();
  for(step=0;step<30*900 && !G.over;step++){ simStep(1/30); if(step%15===0){ if(seen.size>4000) seen.clear(); for(const [u,i] of info){ if(u.dead){info.delete(u);continue;}
     if(!i.aid && u.aidId){ i.aid=true; S.engages++; S.attAid.push(G.time-i.t0); }
     if(u.stab && !i.stab){ i.stab=true; i.ok=true; S.reussis++; S.attStab.push(G.time-i.t0); } } } }
  S.ms=(performance.now()-t0)/step; for(const [u,i] of info) if(!u.dead&&u.down) S.enAttente++; S.fin=Math.round(G.time); S.missions=G.teams.reduce((n,T)=>n+(T.logJobs||0),0); return S; }"""
port=int(sys.argv[2]); flags=sys.argv[3].split(',') if len(sys.argv)>3 and sys.argv[3] else []
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(); pg.goto('http://localhost:%d/index.html?test&only=none&nosave'%port); pg.wait_for_function("document.body.innerText.includes('scénarios réussis sur')", timeout=300000)
    out=[]
    for seed in [int(x) for x in sys.argv[1].split(',')]: out.append(pg.evaluate(JS, [seed, flags]))
    open(sys.argv[4],"w").write(json.dumps(out)); b.close()
