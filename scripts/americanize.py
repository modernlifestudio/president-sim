import re,glob,sys
files=['App.tsx']+[f for f in glob.glob('src/**/*.ts*',recursive=True)]
stems=['apologis','prioritis','modernis','organis','authoris','legalis','subsidis','stabilis','mobilis','criticis','recognis','maximis','privatis','nationalis','normalis','militaris','weaponis','capitalis','jeopardis','centralis','characteris','standardis','sanitis','digitis','monetis','incentivis','utilis','harmonis','finalis','penalis','scrutinis','summaris','polaris','demonis','terroris','publicis','visualis','sympathis','revolutionis','unionis','decriminalis','popularis','industrialis','globalis','urbanis','computeris','energis','galvanis','fertilis','hospitalis','immunis','itemis','memoris','mesmeris','optimis','patronis','politicis','radicalis','rationalis','reorganis','specialis','stigmatis','sterilis','synchronis','trivialis','vandalis','vaporis','categoris','customis','emphasis','minimis','realis','agonis','antagonis','brutalis','civilis','colonis','commercialis','compartmentalis','criminalis','democratis','deputis','destabilis','familiaris','federalis','formalis','humanis','idealis','internationalis','legitimis','liberalis','localis','marginalis','maximis','monopolis','neutralis','normalis','personalis','prioritis','regularis','revitalis','secularis','socialis','strategis','symbolis','tantalis','winteris','randomis','downsiz','amortis','apologis','authoris','baptis','burglaris','canonis','capsiz','caramelis','dramatis','equalis','eulogis','fantasis','fraternis','generalis','homogenis','hypothesis','italicis','jeopardis','legalis','magnetis','materialis','metabolis','modernis','moralis','motoris','naturalis','oxidis','pasteuris','philosophis','plagiaris','pressuris','prioritis','proselytis','pulveris','recognis','satiris','scandalis','sensitis','serialis','solemnis','stabilis','subsidis','summaris','theoris','tranquillis','unitis','westernis']
stems=sorted(set(stems))
suffix={'ise':'ize','ised':'ized','ises':'izes','ising':'izing','isation':'ization','isations':'izations','iser':'izer','isers':'izers'}
explicit={'defence':'defense','defences':'defenses','offence':'offense','offences':'offenses','licence':'license','licences':'licenses','centre':'center','centres':'centers','centred':'centered','theatre':'theater','theatres':'theaters','programme':'program','programmes':'programs','cheque':'check','cheques':'checks','catalogue':'catalog','judgement':'judgment','judgements':'judgments','whilst':'while','amongst':'among','aluminium':'aluminum','cancelled':'canceled','cancelling':'canceling','travelled':'traveled','travelling':'traveling','traveller':'traveler','travellers':'travelers','labelled':'labeled','labelling':'labeling','modelling':'modeling','fuelled':'fueled','fuelling':'fueling','signalled':'signaled','channelled':'channeled','totalled':'totaled','counselling':'counseling','ageing':'aging','sceptic':'skeptic','sceptical':'skeptical','scepticism':'skepticism','manoeuvre':'maneuver','manoeuvres':'maneuvers','paediatric':'pediatric','tyre':'tire','tyres':'tires','analyse':'analyze','analysed':'analyzed','analysing':'analyzing','paralyse':'paralyze','paralysed':'paralyzed','learnt':'learned','enrol':'enroll','enrolment':'enrollment','fulfil':'fulfill','fulfilment':'fulfillment','skilful':'skillful','instalment':'installment','jewellery':'jewelry','mould':'mold','storey':'story','per cent':'percent','grey':'gray','metre':'meter','metres':'meters','litre':'liter','litres':'liters','fibre':'fiber','sombre':'somber','plough':'plow','practise':'practice','practised':'practiced','pyjamas':'pajamas','haemorrhage':'hemorrhage','anaesthetic':'anesthetic','oestrogen':'estrogen','foetus':'fetus','towards':'toward','kerb':'curb','draught':'draft','cosy':'cozy','dialled':'dialed','marvellous':'marvelous','equalling':'equaling','quarrelling':'quarreling','levelled':'leveled','levelling':'leveling','pencilled':'penciled','worshipping':'worshiping','tranquillity':'tranquility'}
our=['colour','favour','honour','labour','harbour','neighbour','behaviour','rumour','armour','endeavour','flavour','vapour','humour','splendour','valour','savour','parlour','odour','vigour','saviour','clamour','rancour','glamour','candour','ardour','fervour','tumour']
pat_our=re.compile(r"(?<![-_A-Za-z0-9.])(?P<w>(?:%s)(?:s|ed|ing|ite|ites|itism|able|ably|ful|less|hood|hoods|ly|er|ers|ers)?)(?![-_A-Za-z0-9])" % '|'.join(our), re.I)
pat_ise=re.compile(r"(?<![-_A-Za-z0-9.])(?P<s>(?:%s))(?P<x>ise|ised|ises|ising|isation|isations|iser|isers)(?![-_A-Za-z0-9])" % '|'.join(x[:-2] for x in stems), re.I)
pat_exp=re.compile(r"(?<![-_A-Za-z0-9.])(?P<w>%s)(?![-_A-Za-z0-9])" % '|'.join(sorted(map(re.escape,explicit),key=len,reverse=True)), re.I)
def case(src,dst):
    if src.isupper() and len(src)>1: return dst.upper()
    if src[0].isupper(): return dst[0].upper()+dst[1:]
    return dst
def quoted_token(s,a,b):
    if a>0 and b<len(s) and s[a-1] in "'\"" and s[b]==s[a-1]: return True
    rest=s[b:b+3]
    if re.match(r'\??:', rest) or rest.startswith(' =') and not rest.startswith(' =='): return True
    pre=s[max(0,a-12):a]
    if re.search(r'(const|let|var|function|interface|type)\s+$', pre): return True
    return False
total={}
for f in files:
    s=open(f).read(); o=s
    def fix(m, repl):
        a,b=m.span()
        if quoted_token(m.string,a,b): return m.group(0)
        w=m.group(0); r=repl(w,m)
        if r!=w: total[w]=total.get(w,0)+1
        return r
    # skip grey when used as tone id: handled by quoted_token. Also skip "tone=\"grey\"" etc.
    s=pat_exp.sub(lambda m: fix(m, lambda w,m: case(w, explicit[w.lower()]) if not (w.lower()=='grey') else w), s)
    s=pat_ise.sub(lambda m: fix(m, lambda w,m: m.group('s')+case(m.group('x'), suffix[m.group('x').lower()])), s)
    s=pat_our.sub(lambda m: fix(m, lambda w,m: re.sub(r'our', 'or', w, count=1, flags=0) if 'our' in w else re.sub(r'OUR','OR',w,count=1)), s)
    if s!=o: open(f,'w').write(s)
for k,v in sorted(total.items(), key=lambda x:-x[1]): print(v,k)
