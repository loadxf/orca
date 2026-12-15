"""Every non-merge commit in Appendix A must be described in prose in its OWNING section file:
the SHA appears inside a `## ` feature section (not Coverage/Unverified/Verify) that has a
**What** paragraph and more than 500 characters of non-table, non-"**Commits**" text."""
import re,sys,glob,os
D=sys.argv[1]
names={os.path.basename(f)[:2]:f for f in glob.glob(D+'/[0-9][0-9]-*.md')}
rows=re.findall(r'^\| \d+ \| `([0-9a-f]+)` \| [^|]+ \| .* \| \[(\d\d)\]\(',open(D+'/appendix-a-commits.md',encoding='utf-8').read().split('## A.2')[0],re.M)
cache={}
def sections(a):
    if a not in cache:
        txt=open(names[a],encoding='utf-8').read()
        cache[a]=[p for p in re.split(r'(?m)^## ',txt)[1:] if not re.match(r'(Coverage|Unverified|Verify)',p)]
    return cache[a]
bad=[]
for sha,a in rows:
    ok=False
    if a in names:
        for p in sections(a):
            if sha in p and '**What' in p:
                prose=' '.join(l for l in p.split('\n') if l.strip() and not l.lstrip().startswith('|') and not l.startswith('**Commits'))
                if len(prose)>500: ok=True;break
    if not ok: bad.append((sha,a))
print(f'described in prose in owning section: {len(rows)-len(bad)} of {len(rows)}')
for b in bad: print('NOT-DESCRIBED',*b)
sys.exit(1 if bad else 0)
