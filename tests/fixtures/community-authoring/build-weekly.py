from pathlib import Path
import json
folder=Path(__file__).parent
root=folder.parents[2]
levels={**{f'N{i}':f'Nursery {i}' for i in range(1,4)},**{f'P{i}':f'Primary {i}' for i in range(1,7)},**{f'J{i}':f'JSS {i}' for i in range(1,4)},**{f'S{i}':f'SS {i}' for i in range(1,4)}}
def rows(name):
    for line in (folder/name).read_text().splitlines():
        if line and not line.startswith('#'):yield line.split('|')
def slug(text):
    return '-'.join(text.lower().replace('&','and').split()).replace(',','').replace('/','-')
plans=[]
for code,term,math,language in rows('weekly-objectives.txt'):
    m,l=math.split(';'),language.split(';')
    assert len(m)==len(l)==10,(code,term,len(m),len(l))
    assert all(len(x)>8 for x in m+l)
    plans.append(dict(grade=levels[code],term=int(term),weeks=[dict(week=i+1,math=x.strip(),language=y.strip()) for i,(x,y) in enumerate(zip(m,l))]))
assert len(plans)==45
def core(grade,strand):
    if grade.startswith('Nursery'):return 'Early numeracy' if strand=='M' else 'Language and communication'
    if grade.startswith('SS '):return 'General Mathematics' if strand=='M' else 'English Language'
    return 'Mathematics' if strand=='M' else 'English Studies'
units=[]
def make(code,term,subject,ident,title,note,example,questions,answers,activity,week=None,strand=None):
    qs,ans=questions.split('~'),answers.split('~')
    assert len(qs)==len(ans)>=2 and all(x.strip() for x in qs+ans)
    assert len(note)>100 and len(example)>25 and len(activity)>20
    return dict(id=ident,grade=levels[code],term=int(term),subject=subject,title=title,explanation=note,example=example,practice=qs[0],answer=ans[0],checks=[dict(question=q.strip(),answer=a.strip()) for q,a in zip(qs,ans)],activity=activity,week=week,strand=strand,reviewStatus='educator-review-pending',alignment='subject-framework-only')
for code,term,strand,week,title,note,example,questions,answers,activity in rows('weekly-lessons.txt'):
    unit=make(code,term,core(levels[code],strand),f'weekly-{code.lower()}-t{term}-{strand.lower()}-w{week}',title,note,example,questions,answers,activity,int(week),strand)
    assert 1<=unit['week']<=10
    units.append(unit)
assert len(units)==90
for code,term,subject,title,note,example,questions,answers,activity in rows('subject-expansion.txt'):
    units.append(make(code,term,subject,f'extension-{code.lower()}-t{term}-{slug(subject)}',title,note,example,questions,answers,activity))
assert len({u['id'] for u in units})==len(units)
(root/'js/community-weekly-data.js').write_text('// Generated from original authoring fixtures. All proposals and lessons require independent educator review.\nexport const WEEKLY_PLANS = '+json.dumps(plans,ensure_ascii=False,separators=(',',':'))+';\nexport const EXTENDED_UNITS = '+json.dumps(units,ensure_ascii=False,separators=(',',':'))+';\n')
print(len(plans),'term plans',sum(len(p['weeks'])*2 for p in plans),'weekly objectives',len(units),'new lessons',sum(len(u['checks']) for u in units),'practice questions')
