"""Compile authored weekly mini-lessons. Reject missing, duplicate and mismatched slots."""
from pathlib import Path
import re,json
folder=Path(__file__).parent
root=folder.parents[2]
headers=re.compile(r'^(N[1-3]|P[1-6]|J[1-3]|S[1-3])\|([1-3])\|([ML])$')
known={}
for line in (folder/'weekly-objectives.txt').read_text().splitlines():
    if line.startswith('#') or not line: continue
    code,term,ms,ls=line.split('|')
    for strand,goals in [('M',ms),('L',ls)]:
        for week,goal in enumerate(goals.split(';'),1):
            known[code,int(term),strand,week]=goal
anchors=set()
for line in (folder/'weekly-lessons.txt').read_text().splitlines():
    if line.startswith('#') or not line: continue
    c,t,s,w,*_=line.split('|')
    anchors.add((c,int(t),s,int(w)))
records=[]
seen=set()
for path in sorted(folder.glob('core-*.txt')):
    lines=[x for x in path.read_text().splitlines() if x and not x.startswith('#')]
    assert len(lines)%11==0,path
    for i in range(0,len(lines),11):
        m=headers.fullmatch(lines[i]); assert m,(path,lines[i])
        code,term,strand=m.groups()
        for w,line in enumerate(lines[i+1:i+11],1):
            key=(code,int(term),strand,w)
            assert key in known and key not in seen,key
            seen.add(key)
            if line=='-':
                assert key in anchors, key
                continue
            assert key not in anchors,key
            parts=line.split(' / ')
            assert len(parts)==4 and all(s.strip() for s in parts),(key,line)
            note,example,question,answer=parts
            assert len(note)>=30 and len(example)>=10 and len(question)>=8 and question!=answer,key
            records.append([code,int(term),strand,w,note,example,question,answer])
assert seen==set(known) and len(records)==810 and len(anchors)==90
output=root/'js/community-core-practice-data.js'
output.write_text('// Original supplementary mini-lessons; generated from core-*.txt. Review pending.\nexport const CORE_PRACTICE_ROWS='+json.dumps(records,ensure_ascii=False,separators=(',',':'))+';\n')
print(f'{len(records)} new objective-specific mini-lessons; {len(anchors)} preserved anchors.')
