import json,sys,statistics as st
L=sys.argv[1]; R=json.loads(open('/tmp/m4a_%s.out'%L).read())+json.loads(open('/tmp/m4b_%s.out'%L).read())
tot=lambda k: sum(r[k] for r in R); cat=lambda k: [x for r in R for x in r[k]]
def dic(k):
    d={}
    for r in R:
        for a,b in r[k].items(): d[a]=d.get(a,0)+b
    return d
n=tot('tombes'); c=dic('cause'); ev=cat('evac'); aa=cat('attAid'); sb=cat('attStab'); gr=cat('grappe'); dp=cat('dispo'); dm=cat('dMed')
med=lambda a: st.median(a) if a else float('nan'); moy=lambda a: st.mean(a) if a else float('nan')
print('%s | %d parties | tombés %d | relevés %d (%.1f %%) | morts à terre %d (%.1f %%) | encore à terre %d'%(L,len(R),n,tot('releves'),100*tot('releves')/n,tot('morts'),100*tot('morts')/n,tot('enAttente')))
print('  causes : '+' ; '.join('%s %d'%(k,v) for k,v in sorted(c.items(),key=lambda x:-x[1])))
print('  explosions par arme : '+', '.join('%s %d'%(k,v) for k,v in sorted(dic('expl').items(),key=lambda x:-x[1])) + ' | camarades à moins de 45 px au moment de l\'explosion : moy %.1f, méd %s'%(moy(gr),med(gr)))
print('  secours engagés %d, réussis (stabilisés) %d, interrompus %d, sauveteurs touchés %d | dégâts appliqués deux fois : %d'%(tot('engages'),tot('reussis'),tot('interrompus'),tot('sauvTouches'),tot('dblDegats')))
print('  attente avant secours : moy %.1f s, méd %.1f s | avant stabilisation : moy %.1f, méd %.1f | évacuation (tombé→relevé) : moy %.1f s, méd %.1f s'%(moy(aa),med(aa),moy(sb),med(sb),moy(ev),med(ev)))
print('  sauveteurs disponibles à 175 px à la chute : moy %.1f, méd %s, aucun dans %.0f %% des cas | infirmier le plus proche : méd %s px | missions de ravitaillement %d | calcul %.3f ms/pas'%(moy(dp),med(dp),100*sum(1 for x in dp if x==0)/max(1,len(dp)),med(dm),tot('missions'),moy([r['ms'] for r in R])))
print('  explosions fortes tirées : '+', '.join('%s %d'%(k,v) for k,v in sorted(dic('nExpl').items(),key=lambda x:-x[1])[:9])+' | état du blessé achevé : '+str(dic('explEtat')))
import math
print('  par partie : morts à terre %.1f ± %.1f | explosions %.2f ± %.2f'%(moy([r['morts'] for r in R]), st.stdev([r['morts'] for r in R]), moy([r['cause'].get('explosion',0) for r in R]), st.stdev([r['cause'].get('explosion',0) for r in R])))
