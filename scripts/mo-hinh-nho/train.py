"""Huấn luyện multilingual-e5-small bằng câu mẫu của trợ lý, chạy được bằng CPU.
python train.py <dev|full> <số bước> <tốc độ học> <data.json> <mô hình gốc> <thư mục ra>
dev: chừa bộ 7, 8 và một phần tư câu giao việc để đo. full: học hết, trừ bộ 9.
"""
import json, random, re, sys, unicodedata, time
import torch, torch.nn.functional as F
from transformers import AutoModel, AutoTokenizer
mode, steps, lr, DATA, BASE, OUT = sys.argv[1], int(sys.argv[2]), float(sys.argv[3]), *sys.argv[4:7]
random.seed(7); torch.manual_seed(7)
d = json.load(open(DATA)); rows = d['rows']
key = {}; cls = lambda r: ('j', r['job']) if r.get('job') else ('s', tie[r['item']])
# Tình huống hai bản (sinh viên / giảng viên) có cùng câu mẫu là một lớp.
ex = {}
for r in rows:
    if r['item'] is not None: ex.setdefault(r['item'], []).append(r['text'])
tie, seen = {}, {}
for i, e in ex.items(): tie[i] = seen.setdefault('|'.join(e), i)
R = {'student': 1, 'lecturer': 2, 'admin': 4}
def sample(text, roles, c): return (text, sum(R[r] for r in roles), c)
train = [sample(r['text'], r['roles'], cls(r)) for r in rows]
sets = ['five', 'six'] + (['seven', 'eight'] if mode == 'full' else [])
for s in sets:
    for r in d[s]:
        if r['items']: train.append(sample(r['text'], [r['role']], ('s', tie[r['items'][0]])))
jobs = d['jobs']; cut = len(jobs) if mode == 'full' else len(jobs) * 3 // 4
train += [sample(j['text'], j['roles'], ('j', j['job'])) for j in jobs[:cut] if not j['job'].startswith('@')]
by = {}
for t in train: by.setdefault(t[2], []).append(t)
ids = {c: i for i, c in enumerate(by)}
strip = lambda t: unicodedata.normalize('NFD', t.replace('đ', 'd').replace('Đ', 'D')).encode('ascii', 'ignore').decode()
AB = [('không', ['ko', 'k', 'hông', 'hem', 'kg']), ('được', ['dc', 'đc']), ('sinh viên', ['sv']), ('giảng viên', ['gv']), ('điện thoại', ['đt', 'dt', 'điện thoại']), ('điểm danh', ['đd', 'điểm danh']), ('gì', ['j', 'gì']), ('rồi', ['r', 'rùi']), ('với', ['vs']), ('bây giờ', ['h', 'giờ']), ('sao', ['seo', 'sao']), ('em', ['e', 'mình', 'tôi', 'tui', 'tớ']), ('tôi', ['mình', 't', 'tui']), ('thầy', ['thầy', 'cô', 'gv']), ('mật khẩu', ['mk', 'pass']), ('bài tập', ['bt']), ('lớp', ['lớp', 'lop']), ('biết', ['bít']), ('vậy', ['v', 'z'])]
PRE = ['cho hỏi', 'ad ơi', 'bạn ơi', 'ơ', 'alo', 'dạ', 'bot ơi', 'giúp với', 'cho em hỏi', 'này', 'à']
SUF = ['vậy', 'ạ', 'thế', 'nhỉ', 'với', 'ta', 'hả bạn', '?', 'đi', 'nha', 'ha', 'giúp mình']
def aug(t):
    if random.random() < .5: t = t.lower()
    if random.random() < .5: t = re.sub(r'cs101|web02', lambda m: random.choice(['cs101', 'web03', 'int204', 'ktpm01', 'csdl2', 'java01']), t, flags=re.I)
    for a, b in AB:
        if random.random() < .2: t = re.sub(r'(?<!\w)' + a + r'(?!\w)', random.choice(b), t)
    w = t.split()
    if len(w) > 4 and random.random() < .2: w.pop(random.randrange(len(w)))
    if len(w) > 3 and random.random() < .12: i = random.randrange(len(w) - 1); w[i], w[i + 1] = w[i + 1], w[i]
    if random.random() < .12:
        i = random.randrange(len(w)); x = w[i]
        if len(x) > 3: k = random.randrange(len(x) - 1); w[i] = x[:k] + x[k + 1] + x[k] + x[k + 2:]
    if random.random() < .2: w = [random.choice(PRE)] + w
    if random.random() < .2: w = w + [random.choice(SUF)]
    t = ' '.join(w)
    return strip(t) if random.random() < .3 else t
tok = AutoTokenizer.from_pretrained(BASE); model = AutoModel.from_pretrained(BASE)
def enc(texts):
    b = tok(['query: ' + unicodedata.normalize('NFC', t) for t in texts], padding=True, truncation=True, max_length=48, return_tensors='pt')
    h = model(**b).last_hidden_state; m = b['attention_mask'][..., None]
    return F.normalize((h * m).sum(1) / m.sum(1), dim=-1)
def evaluate(names):
    model.eval()
    with torch.no_grad():
        bank = rows
        extra = [dict(text=r['text'], roles=[r['role']], item=r['items'][0], job=None) for s in sets for r in d[s] if r['items']]
        bank = bank + extra
        E = torch.cat([enc([r['text'] for r in bank[i:i + 128]]) for i in range(0, len(bank), 128)])
        for n in names:
            test = d[n] if n != 'jobs' else [dict(text=j['text'], role=('lecturer' if 'lecturer' in j['roles'] else j['roles'][0]), items=None) for j in jobs[len(jobs) * 3 // 4:] if not j['job'].startswith('@')]
            Q = torch.cat([enc([r['text'] for r in test[i:i + 128]]) for i in range(0, len(test), 128)]); S = Q @ E.T
            hit = 0; pts = []
            for r, s in zip(test, S):
                best = {}
                for i, b in enumerate(bank):
                    if r['role'] in b['roles']:
                        k = ('s', b['item']) if b['item'] is not None else ('j',)
                        best[k] = max(best.get(k, -1), float(s[i]))
                o = sorted(best.items(), key=lambda x: -x[1]); ok = (o[0][0] == ('j',)) if r['items'] is None else o[0][0][0] == 's' and o[0][0][1] in r['items']
                hit += ok
                if o[0][0][0] == 's': pts.append((o[0][1], o[0][1] - o[1][1], ok))
            line = []
            for a in (.5, .6, .7, .75, .8, .85, .9):
                for g in (.02, .05, .1, .15):
                    z = [p[2] for p in pts if p[0] >= a and p[1] >= g]; line.append(f'{a}/{g}:{sum(z)}+{len(z) - sum(z)}')
            print(n, hit, '/', len(test), ' '.join(line), flush=True)
    model.train()
if __name__ == '__main__':
    names = ['seven', 'eight', 'jobs'] if mode == 'dev' else ['jobs']
    if steps == 0 or mode == 'dev': evaluate(names)
    emb = model.embeddings.word_embeddings.weight; emb.requires_grad_(False)  # Giữ bảng từ gốc: từ chưa dạy vẫn đúng nghĩa.
    ps = [p for p in model.parameters() if p.requires_grad]; opt = torch.optim.AdamW(ps, lr=lr, weight_decay=.01)
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1, (s + 1) / 100) * max(.05, 1 - s / max(1, steps)))
    many = [c for c in by if len(by[c]) > 1]; w = [len(by[c]) ** .5 for c in many]; t0 = time.time(); model.train(); run = 0
    for step in range(steps):
        pick = list(dict.fromkeys(random.choices(many, w, k=30))); batch = [x for c in pick for x in random.sample(by[c], min(3, len(by[c])))]
        z = enc([aug(x[0]) for x in batch]); y = torch.tensor([ids[x[2]] for x in batch]); r = torch.tensor([x[1] for x in batch])
        n = len(batch); me = torch.eye(n, dtype=bool); pos = (y[:, None] == y[None]) & ~me; ok = ((r[:, None] & r[None]) > 0) | pos
        s = (z @ z.T / .06).masked_fill(~ok | me, -1e4); lp = s - torch.logsumexp(s, 1, keepdim=True); has = pos.any(1)
        loss = -((lp * pos).sum(1)[has] / pos.sum(1)[has]).mean()
        opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(ps, 1.); opt.step(); sched.step(); run += loss.item()
        if step % 100 == 99: print(step + 1, round(run / 100, 3), round(time.time() - t0), 's', flush=True); run = 0
        if mode == 'dev' and step % 400 == 399: evaluate(names)
    if mode == 'full': evaluate(names); model.save_pretrained(OUT); tok.save_pretrained(OUT)
