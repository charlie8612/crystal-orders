# 打包試玩版：python3 -I tools/pack.py 來源 目的(不可已存在) 版號 開始頁小字
# 1) 照 index.html 列的 <script> 收檔  2) 帶上圖（beast/、face/）  3) 改版號  4) 把兵名換成跟畫一致的名字（只動打包出來的那份）
import sys, os, shutil, re
src, out, ver, sub = sys.argv[1:5]; assert not os.path.exists(out), '目的資料夾已存在，換個名字'
c = src + '/cards_proto/'; html = open(c + 'index.html').read()
for q in re.findall(r'<script src="([^"]+)"', html):
    b = q.split('?')[0]; os.makedirs(os.path.dirname(out + '/' + b) or out, exist_ok=True); shutil.copyfile(os.path.realpath(c + b), out + '/' + b)
for d in ('beast', 'face'):
    if os.path.isdir(c + d): shutil.copytree(c + d, out + '/' + d, dirs_exist_ok=True)
open(out + '/index.html', 'w').write(html)
def ed(f, L, must=True):
    s = open(out + '/' + f).read()
    for a, b in L:
        n = s.count(a); assert n == 1 or (n == 0 and not must), (f, n, a); s = s.replace(a, b)
    open(out + '/' + f, 'w').write(s)
ed('cards.js', [("ver: '0.11'", "ver: '%s'" % ver)])
ed('game.js', [('<small>不選就跟以前一樣</small>', '<small>%s</small>' % sub)], must=False)
# 順序有關係：長的、有量詞的先換。補貨車、停車、上車這些不能碰，所以不可以直接換「車」
NAMES = [("'槍'], ['fast', '車'], ['art', '砲']", "'射'], ['fast', '衝'], ['art', '砲']"), ('台衝車', '隻衝獸'), ('台砲車', '隻砲獸'), ('台突襲車', '隻衝獸'), ('台車偷', '隻衝獸偷'), ('台車', '隻衝獸'), ('突襲車', '衝獸'), ('衝車', '衝獸'), ('砲車', '砲獸'), ('槍兵', '射手'), ('車隊', '獸群')]
total = 0
for r, _, fs in os.walk(out):
    for f in fs:
        if not f.endswith(('.js', '.html')): continue
        p = os.path.join(r, f); s = t = open(p).read()
        for a, b in NAMES: t = t.replace(a, b)
        if t != s: open(p, 'w').write(t); total += 1
print(sum(len(f) for _, _, f in os.walk(out)), '個檔；換過兵名的', total, '個')
