from pathlib import Path
import json
root=Path(__file__).resolve().parents[3]
levels={**{f'N{i}':f'Nursery {i}' for i in range(1,4)},**{f'P{i}':f'Primary {i}' for i in range(1,7)},**{f'J{i}':f'JSS {i}' for i in range(1,4)},**{f'S{i}':f'SS {i}' for i in range(1,4)}}
rows=[];seen=set()
for line in (Path(__file__).with_name('curriculum-units.txt')).read_text().splitlines():
    if not line or line.startswith('#'):continue
    code,term,subject,title,explanation,example,practice,answer,activity=line.split('|')
    grade=levels[code]
    ident=f'{code.lower()}-t{term}-'+''.join(ch.lower() if ch.isalnum() else '-' for ch in subject).strip('-')
    assert ident not in seen,ident
    seen.add(ident)
    assert term in {'1','2','3'} and min(map(len,[explanation,example,practice,answer,activity]))>=15
    rows.append(dict(id=ident,grade=grade,term=int(term),subject=subject,title=title,explanation=explanation,example=example,practice=practice,answer=answer,activity=activity,reviewStatus='educator-review-pending',alignment='subject-framework-only'))
(root/'js/community-curriculum-data.js').write_text('// SpeakOut original supplementary teaching previews. Generated from tests/fixtures/community-authoring/curriculum-units.txt; review not yet received.\nexport const ORIGINAL_UNITS = '+json.dumps(rows,ensure_ascii=False,separators=(',',':'))+';\n')
print(len(rows),'original draft units')
