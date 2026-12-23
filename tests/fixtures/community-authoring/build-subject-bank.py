from pathlib import Path
import json
folder=Path(__file__).parent
root=folder.parents[2]
rows=[]
seen=set()
for line in (folder/'subject-bank.txt').read_text().splitlines():
    if not line or line.startswith('#'):continue
    subject,band,term,title,note,example,question,answer=line.split('|')
    key=subject,band,int(term)
    assert key not in seen and band in ('*','N','P','J','S') and int(term) in (1,2,3),key
    seen.add(key)
    assert all(len(s)>8 for s in [title,note,example,question]) and answer, key
    rows.append([subject,band,int(term),title,note,example,question,answer])
(root/'js/community-subject-bank.js').write_text('// Original cross-grade starter modules. Teacher review and detailed curriculum mapping pending.\nexport const SUBJECT_BANK='+json.dumps(rows,ensure_ascii=False,separators=(',',':'))+';\n')
print(len(rows),'distinct starter modules')
