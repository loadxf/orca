"""Every non-merge commit in Appendix A must be DESCRIBED in its owning section file.
A SHA counts only when it sits on a prose line inside a `## ` feature section (not Coverage,
Unverified or Verify) that has a **What** paragraph, and that line (SHAs and backticks removed)
has at least 12 words saying what the commit did. Lines that are table rows, `**Commits**` lines
or bare SHA bullets never count.
Limits: this is a mechanical proxy. It proves a SHA sits in a sentence of >= 12 words in the right
section; it cannot prove the sentence is accurate or that the commit's behaviour is fully covered."""
import re,sys,glob,os
D=sys.argv[1]; MIN=12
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
            if '**What' not in p: continue
            for l in p.split('\n'):
                if sha not in l or l.lstrip().startswith('|') or l.startswith('**Commits'): continue
                w=re.sub(r'`?[0-9a-f]{11}`?','',l); w=re.sub(r'[`*_#>\-]','',w)
                if len(w.split())>=MIN: ok=True;break
            if ok: break
    if not ok: bad.append((sha,a))
print(f'described in a prose clause (>= {MIN} words) in owning section: {len(rows)-len(bad)} of {len(rows)}')
for b in bad: print('NOT-DESCRIBED',*b)
sys.exit(1 if bad else 0)
