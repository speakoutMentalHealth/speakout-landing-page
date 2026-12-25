"""Build explicit class-specific term outlines and linked subject concepts and independent assessments; never infer unreviewed official alignment."""
import json
from pathlib import Path
here=Path(__file__).resolve().parent
root=here.parents[2]
subject_codes={
'NH':'Health and social habits','NC':'Creative and physical development','NN':'Nature and observation',
'BS':'Basic Science','BST':'Basic Science and Technology','IS':'Intermediate Science','NL':'One Nigerian language',
'PHE':'Physical & Health Education','FA':'Christian Religious Studies or Islamic Studies (as applicable)','HIS':'Nigerian History',
'SOC':'Social and Citizenship Studies','ART':'Cultural & Creative Arts','AR':'Arabic Language','FR':'French','BD':'Basic Digital Literacy',
'PV':'Pre-vocational Studies','DT':'Digital Technologies','BUS':'Business Studies','SOL':'Solar photovoltaic installation and maintenance',
'FAS':'Fashion design and garment making','LIV':'Livestock farming','BEA':'Beauty and cosmetology','REP':'Computer hardware and GSM repairs',
'HOR':'Horticulture and crop production','CIT':'Citizenship and Heritage Studies','BIO':'Biology','CHE':'Chemistry','PHY':'Physics',
'AGR':'Agriculture','FM':'Further Mathematics','PE':'Physical Education','HE':'Health Education','FN':'Foods & Nutrition','GEO':'Geography',
'TD':'Technical Drawing','GOV':'Government','CRS':'Christian Religious Studies','ISR':'Islamic Studies','VA':'Visual Arts','MUS':'Music',
'LIT':'Literature in English','HM':'Home Management','CAT':'Catering craft','ACC':'Accounting','COM':'Commerce','MKT':'Marketing','ECO':'Economics'}
def subject(code,grade):
    return 'Arabic' if code=='AR' and grade.startswith('S') else subject_codes[code]
def grade_name(code):
    assert code[0] in 'NPJ S'.replace(' ','') and code[1:].isdigit()
    n=int(code[1:]); assert 1<=n<=(6 if code[0]=='P' else 3)
    return {'N':'Nursery','P':'Primary','J':'JSS','S':'SS'}[code[0]]+' '+str(n)
outlines={}
for i,line in enumerate((here/'course-outline.txt').read_text().splitlines(),1):
    if not line or line.startswith('#'):continue
    code,grade,*terms=line.split('|')
    assert code in subject_codes and len(terms)==3,(i,line)
    key=(code,grade)
    assert key not in outlines,key
    topics=[[x.strip() for x in term.split(', ')] for term in terms]
    assert all(len(t)==5 and len(set(t))==5 and all(len(x)>3 for x in t) for t in topics),(key,topics)
    grade_name(grade)
    outlines[key]=topics
assert len(outlines)==219,len(outlines)
rows=[]
key=None
seen=set()
concepts=[]
def flush():
    if key is None:return
    assert len(concepts)==5,(key,len(concepts))
    code,grade,term=key
    for i,c in enumerate(concepts,1):
        rows.append([grade_name(grade),subject(code,grade),term,i,*c])
for i,line in enumerate((here/'subject-lessons.txt').read_text().splitlines(),1):
    if not line or line.startswith('#'):continue
    if '|' in line and ' / ' not in line:
        flush()
        code,grade,t=line.split('|');term=int(t);key=(code,grade,term)
        assert (code,grade) in outlines and term in (1,2,3) and key not in seen,key
        seen.add(key);concepts=[]
    else:
        c=line.split(' / ')
        assert len(c)==6 and all(x.strip() for x in c),(i,line)
        assert len(c[0])>=75 and c[2]!=c[3] and c[4]!=c[5],(i,line)
        concepts.append(c)
flush()
assert len(rows)==270 and len(seen)==54
assert len(set(row[4] for row in rows))==len(rows)
# Keep the prior science dataset byte-stable; new authored sources have separate
# assessment tasks and rubrics so the paper never simply reuses a weekly check.
expansion=[]
assessments=[]
for filename in sorted(here.glob('course-lessons-*.txt')):
    current=None
    items=[]
    def flush_expansion():
        if current is None:return
        assert len(items)==5,(filename,current,len(items))
        code,grade,term=current
        for i,c in enumerate(items,1):
            prefix=[grade_name(grade),subject(code,grade),term,i]
            expansion.append(prefix+c[:6]+c[8:10])
            assessments.append(prefix+c[6:8]+([8] if len(c)==10 else []))
    for i,line in enumerate(filename.read_text().splitlines(),1):
        if not line or line.startswith('#'):continue
        if '|' in line and ' / ' not in line:
            flush_expansion()
            code,grade,t=line.split('|');term=int(t);current=(code,grade,term)
            assert (code,grade) in outlines and term in (1,2,3) and current not in seen,(filename,i,current)
            seen.add(current);items=[]
        else:
            c=line.split(' / ')
            assert current is not None and len(c) in (8,10) and all(x.strip() for x in c),(filename,i,line)
            assert len(c[0])>=100 and len(c[6])>=15 and len(c[7])>=20,(filename,i)
            assert len({c[2],c[4],c[6]})==3 and c[2]!=c[3] and c[4]!=c[5],(filename,i)
            if not current[1].startswith('N'):assert 'mark' in c[7],(filename,i)
            if len(c)==10:
                assert not current[1].startswith('N') and len(c[0])>=180 and len(c[8])>=35 and len(c[9])>=120 and '8 marks' in c[7],(filename,i)
            items.append(c)
    flush_expansion()
assert len(expansion)==len(assessments) and len(rows)+len(expansion)==len(seen)*5
# Every linked class-subject pair must contain all three terms.
assert all(sum((code,grade,t) in seen for t in (1,2,3)) in (0,3) for code,grade in outlines)
assert len({row[4] for row in rows+expansion})==len(rows)+len(expansion)
assert len({tuple(row[:4]) for row in assessments})==len(assessments)
result=[[grade_name(g),subject(c,g),*topics] for (c,g),topics in outlines.items()]
target=root/'js/community-course-data.js'
target.write_text('// Generated from original proposed course outlines and authored science modules. Educator review pending.\n'
    +'export const COURSE_OUTLINE_ROWS='+json.dumps(result,ensure_ascii=False,separators=(',',':'))+';\n'
    +'export const COURSE_CONCEPT_ROWS='+json.dumps(rows,ensure_ascii=False,separators=(',',':'))+';\n')
(root/'js/community-course-expansion-data.js').write_text(
    '// Generated from original class-specific teaching and assessment drafts. Educator review pending.\n'
    +'export const EXPANSION_CONCEPT_ROWS='+json.dumps(expansion,ensure_ascii=False,separators=(',',':'))+';\n'
    +'export const EXPANSION_ASSESSMENT_ROWS='+json.dumps(assessments,ensure_ascii=False,separators=(',',':'))+';\n')
print(f'{len(result)} class-subject sequences; {len(result)*3} term plans; {len(rows)+len(expansion)} paired concept lessons; {(len(rows)+len(expansion))*2} linked weeks; {len(assessments)} independent assessment tasks.')
