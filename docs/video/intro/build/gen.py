# Generates huanan/film/index.html: the PULSE intro film (16:9, Chinese, narration + captions, no music, no logo).
import csv, math, re, json
import os
B = os.path.dirname(os.path.abspath(__file__))   # build/
F = os.path.join(os.path.dirname(B), "film")
TOTAL = 140.0
RED, DRED, INK, MUTE, GREEN = "#c8001e", "#8f0011", "#15171c", "#6b7078", "#1a8f3a"

# ---------- narration ----------
rows = list(csv.reader(open(f"{B}/lines.csv", encoding="utf-8")))[1:]
TXT = {r[4][:4]: r[3] for r in rows}
TXT["vo02"] = "PULSE 是華南 AI 財務顧問。一個代理人，同時服務兩邊。對企業，是免費的財務顧問；對銀行，是看得懂企業的授信助手。"
DUR = {"vo01": 7.44, "vo02": 10.88, "vo03": 11.52, "vo04": 7.92, "vo05": 10.88, "vo06": 7.60, "vo07": 8.64,
       "vo08": 14.72, "vo09": 10.40, "vo10": 5.84, "vo11": 6.80, "vo12": 3.20, "vo13": 5.92}
VST = {"vo01": 1.0, "vo02": 10.0, "vo03": 22.6, "vo04": 35.6, "vo05": 45.2, "vo06": 58.0, "vo07": 67.2,
       "vo08": 78.0, "vo09": 94.4, "vo10": 106.6, "vo11": 114.2, "vo12": 122.8, "vo13": 128.4}
SCN = [(0, 9.6), (9.6, 21.8), (21.8, 35.0), (35.0, 44.6), (44.6, 57.4), (57.4, 66.6), (66.6, 77.4),
       (77.4, 93.6), (93.6, 105.8), (105.8, 113.6), (113.6, 122.4), (122.4, 127.6), (127.6, TOTAL)]

def chunks(t):
    parts = [p for p in re.split(r"(?<=[。；：])", t) if p.strip()]
    out = []
    for p in parts:
        while len(p) > 24:
            cs = [m.end() for m in re.finditer(r"[，、]", p)]
            if not cs: break
            c = min(cs, key=lambda i: abs(i - len(p) / 2)); out.append(p[:c]); p = p[c:]
        out.append(p)
    return out

caps = []
for k in VST:
    cs = chunks(TXT[k]); tot = sum(len(c) for c in cs); acc = 0
    for i, c in enumerate(cs):
        st = VST[k] + DUR[k] * acc / tot; acc += len(c)
        en = VST[k] + DUR[k] * acc / tot + (0.35 if i == len(cs) - 1 else 0)
        caps.append((round(st, 2), round(en - st, 2), c.rstrip("。；：，、")))

H = []   # html
T = []   # timeline js lines
def tl(s): T.append(s)
def fin(sel, t, d=0.5, y=24, x=0, ease="power3.out"):
    tl(f'tl.fromTo("{sel}",{{opacity:0,y:{y},x:{x}}},{{opacity:1,y:0,x:0,duration:{d},ease:"{ease}"}},{t:.2f});')
def fout(sel, t, d=0.35):
    tl(f'tl.to("{sel}",{{opacity:0,duration:{d},ease:"power2.in"}},{t:.2f});')
def pop(sel, t, d=0.5):
    tl(f'tl.fromTo("{sel}",{{opacity:0,scale:.86}},{{opacity:1,scale:1,duration:{d},ease:"back.out(1.6)"}},{t:.2f});')

def scene(i, inner, chip=None, head=None):
    a, b = SCN[i]
    H.append(f'<div class="clip sc" id="s{i+1}" data-start="{a}" data-duration="{round(b-a,2)}" data-track-index="1" data-track-kind="graphics"><div class="in" id="s{i+1}in">')
    if chip:
        cls = "c" if chip == "客戶端" else "b"
        H.append(f'<div class="chip {cls}"><i></i>{chip}</div>')
        if head: H.append(f'<div class="head">{head}</div>')
    H.append(inner)
    H.append('</div></div>')
    tl(f'tl.fromTo("#s{i+1}in",{{opacity:0}},{{opacity:1,duration:.4,ease:"power1.out"}},{a:.2f});')
    if i < len(SCN) - 1:
        tl(f'tl.to("#s{i+1}in",{{opacity:0,duration:.35,ease:"power1.in"}},{b-0.36:.2f});')

# ---------- real screen frame with camera, spotlight boxes ----------
FW, FH = 1220, 762
S0 = FW / 1440
def cam_for(r, maxs=2.3):
    x, y, w, h = r
    s = max(S0, min(FW * 0.82 / w, FH * 0.72 / h, maxs))
    tx = FW / 2 - (x + w / 2) * s; ty = FH / 2 - (y + h / 2) * s
    tx = min(0, max(FW - 1440 * s, tx)); ty = min(0, max(FH - 900 * s, ty))
    return round(tx, 1), round(ty, 1), round(s, 4)
def frame(fid, img, boxes, left=80, top=150, w=FW, h=FH):
    bx = "".join(f'<div class="hl" id="{fid}{k}" style="left:{x}px;top:{y}px;width:{bw}px;height:{bh}px"><i></i><b>{n}</b></div>'
                 for k, (n, (x, y, bw, bh)) in boxes.items())
    return (f'<div class="frame" style="left:{left}px;top:{top}px;width:{w}px;height:{h}px"><div class="cam" id="{fid}">'
            f'<img src="assets/shots/{img}.png" width="1440" height="900" alt="">{bx}</div></div>')
def cam(fid, t, r, d=1.1, maxs=2.3):
    tx, ty, s = cam_for(r, maxs)
    tl(f'tl.to("#{fid}",{{x:{tx},y:{ty},scale:{s},duration:{d},ease:"power3.inOut"}},{t:.2f});')
def cam0(fid, t=0):
    tl(f'tl.set("#{fid}",{{x:0,y:0,scale:{S0:.4f},transformOrigin:"0 0"}},{t});')
def box(sel, t):
    tl(f'tl.fromTo("{sel}",{{opacity:0,scale:1.12}},{{opacity:1,scale:1,duration:.45,ease:"power3.out"}},{t:.2f});')
def unbox(sel, t):  # keep the red outline faintly, drop the dim
    tl(f'tl.to("{sel} i",{{opacity:0,duration:.3}},{t:.2f});tl.to("{sel}",{{borderColor:"rgba(200,0,30,.45)",duration:.3}},{t:.2f});tl.to("{sel} b",{{opacity:.5,duration:.3}},{t:.2f});')
def callout(cid, n, title, body, left=1350, top=200, w=490, extra=""):
    nb = f'<span class="n">{n}</span>' if n else ""
    return f'<div class="co" id="{cid}" style="left:{left}px;top:{top}px;width:{w}px">{nb}<h3>{title}</h3>{f"<p>{body}</p>" if body else ""}{extra}</div>'

def poly_len(pts):
    return sum(math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1))
def steps(pts):  # value points -> step polyline
    out = [pts[0]]
    for (x, y) in pts[1:]:
        out.append((x, out[-1][1])); out.append((x, y))
    return out
def P(pts): return " ".join(f"{x:.1f},{y:.1f}" for x, y in pts)

# ======================= S1: the problem =======================
W1, Z1 = 1600, 300
pts = [(0, 60), (90, 60), (90, 95), (230, 95), (230, 70), (330, 70), (330, 130), (470, 130), (470, 120), (600, 120), (600, 175),
       (720, 175), (720, 205), (840, 205), (840, 260), (980, 260), (980, 330), (1100, 330), (1100, 395), (1230, 395), (1230, 380), (1400, 380), (1400, 420), (1600, 420)]
L1 = poly_len(pts)
H1 = f'''<div class="h1" id="t1">現金快用完，<span class="r">才發現需要融資</span></div>
<svg class="abs" style="left:160px;top:330px" width="{W1}" height="520" viewBox="0 0 {W1} 520">
 <rect id="neg1" x="0" y="{Z1}" width="{W1}" height="220" fill="#fde8eb"/>
 <line x1="0" y1="{Z1}" x2="{W1}" y2="{Z1}" stroke="#9aa0a8" stroke-width="2"/>
 <text x="0" y="{Z1-12}" class="ax">NT$0</text><text x="0" y="30" class="ax">現金</text>
 <polyline id="ln1" points="{P(pts)}" fill="none" stroke="{RED}" stroke-width="6" stroke-linejoin="round" stroke-dasharray="{L1:.0f}" stroke-dashoffset="{L1:.0f}"/>
 <g id="m1a"><line x1="480" y1="40" x2="480" y2="480" stroke="{GREEN}" stroke-width="3" stroke-dasharray="10 8"/><rect x="494" y="40" width="250" height="56" rx="12" fill="{GREEN}"/><text x="619" y="78" text-anchor="middle" class="lb w">其實早就看得出來</text></g>
 <g id="m1b"><circle cx="980" cy="{Z1}" r="14" fill="{RED}"/><text x="980" y="{Z1+60}" text-anchor="middle" class="lb r">現金用完</text></g>
 <g id="m1c"><line x1="1400" y1="60" x2="1400" y2="480" stroke="{INK}" stroke-width="3"/>
   <g transform="translate(1352,120)"><path d="M48 0 L96 26 L0 26 Z" fill="{INK}"/><rect x="8" y="30" width="80" height="8" fill="{INK}"/><rect x="14" y="42" width="12" height="40" fill="{INK}"/><rect x="42" y="42" width="12" height="40" fill="{INK}"/><rect x="70" y="42" width="12" height="40" fill="{INK}"/><rect x="2" y="86" width="92" height="10" fill="{INK}"/></g>
   <text x="1400" y="250" text-anchor="middle" class="lb">走進分行</text></g>
 <g id="m1d"><path d="M985 {Z1-90} L985 {Z1-110} L1395 {Z1-110} L1395 {Z1-90}" fill="none" stroke="{RED}" stroke-width="4"/><text x="1190" y="{Z1-128}" text-anchor="middle" class="lb r big">往往已經太晚</text></g>
</svg>'''
scene(0, H1)
fin("#t1", 0.5)
tl(f'tl.to("#ln1",{{strokeDashoffset:0,duration:4.2,ease:"none"}},1.0);')
pop("#m1b", 4.0); fin("#m1c", 5.4); fin("#m1d", 6.4); fin("#m1a", 8.2, x=-20, y=0)

# ======================= S2: one agent, two sides =======================
H2 = f'''<div class="h2c" id="t2">一個代理人，同時服務兩邊</div>
<svg class="abs" style="left:0;top:0" width="1920" height="1080">
 <line x1="660" y1="560" x2="830" y2="560" stroke="#d5d7db" stroke-width="6"/><line x1="1090" y1="560" x2="1260" y2="560" stroke="#d5d7db" stroke-width="6"/>
</svg>
<div class="dot" id="d2a" style="left:660px;top:552px"></div><div class="dot" id="d2b" style="left:660px;top:552px"></div>
<div class="dot" id="d2c" style="left:1090px;top:552px"></div><div class="dot" id="d2d" style="left:1090px;top:552px"></div>
<div class="hub" id="hub2"><div class="hp">PULSE</div></div><div class="hubl" id="hubl2">華南 AI 財務顧問</div>
<div class="side" id="sd2a" style="left:140px"><div class="ic">🏪</div><h4>企業</h4><div class="role">免費的財務顧問</div>
 <div class="tags"><span>現金流預測</span><span>改善建議</span><span>預填申辦</span></div></div>
<div class="side dk" id="sd2b" style="left:1260px"><div class="ic">🏦</div><h4>銀行</h4><div class="role">看得懂企業的授信助手</div>
 <div class="tags"><span>評分卡</span><span>建議額度</span><span>分層核決</span></div></div>'''
scene(1, H2)
pop("#hub2", 10.0, 0.7); fin("#hubl2", 10.6)
fin("#t2", 12.6)
for d, x0, x1, t in [("d2a", 0, 160, 13.2), ("d2b", 0, 160, 13.9), ("d2c", 0, 160, 13.5), ("d2d", 0, 160, 14.2)]:
    rev = d in ("d2b", "d2d")
    a, b = (x1, x0) if rev else (x0, x1)
    tl(f'tl.fromTo("#{d}",{{x:{a},opacity:1}},{{x:{b},duration:1.3,ease:"none",repeat:5}},{t});')
fin("#sd2a", 15.6, x=-30, y=0); fin("#sd2b", 18.2, x=30, y=0)

# ======================= S3: bank sees a prospect =======================
seg = lambda on: "".join(f'<div class="sg {c}"><span>{l}</span></div>' for l, c in on)
H3 = frame("cm3", "f-bank", {"a": (1, (24, 117, 461, 71)), "b": (2, (396, 224, 92, 28))}) + \
    callout("co3a", 1, "旭日食品貿易", "還不是華南的客戶", top=190) + \
    callout("co3b", None, "銀行手上的資料", None, top=360, extra=f'<div class="seg" id="sg3">{seg([("公開登記","on"),("健檢授權",""),("開放銀行",""),("聯徵","")])}</div><p class="sm">目前只有公開登記資料</p>') + \
    callout("co3c", 2, "邀請做免費企業健檢", "名單上的下一步：建議邀請健檢", top=600)
scene(2, H3, "行內", "潛在客戶名單")
cam0("cm3"); cam("cm3", 23.2, (14, 100, 500, 250), maxs=1.9)
box("#cm3a", 24.6); fin("#co3a", 25.0)
fin("#co3b", 29.0)
unbox("#cm3a", 31.2); box("#cm3b", 31.2); fin("#co3c", 31.6)

# ======================= S4: consent =======================
H4 = frame("cm4", "a-consent", {"a": (1, (30, 350, 812, 88)), "b": (2, (30, 262, 812, 76)), "c": (3, (30, 458, 812, 36))}) + \
    callout("co4a", 1, "讀哪些資料", "融資服務平台 · 他行開放銀行（示範）", top=160) + \
    callout("co4b", 2, "用在哪裡", "健檢給企業 · 授信評估給銀行", top=305) + \
    callout("co4c", 3, "用多久", "90 天，可隨時撤回", top=450) + \
    callout("co4d", None, "讀取範圍", None, top=610, extra=f'<div class="seg" id="sg4">{seg([("公開登記","on"),("健檢授權","on2"),("開放銀行","on2"),("聯徵","lock")])}</div><p class="sm"><b class="r">聯徵：客戶端一律不讀</b></p>')
scene(3, H4, "客戶端", "資料授權")
cam0("cm4"); cam("cm4", 35.3, (20, 210, 840, 300), maxs=1.4)
box("#cm4a", 36.8); fin("#co4a", 37.0)
unbox("#cm4a", 37.9); box("#cm4b", 37.9); fin("#co4b", 38.1)
unbox("#cm4b", 38.9); box("#cm4c", 38.9); fin("#co4c", 39.1)
fin("#co4d", 40.6)
tl('tl.fromTo("#sg4 .on2",{scaleX:0},{scaleX:1,duration:.5,stagger:.15,transformOrigin:"0 50%",ease:"power2.out"},41.0);')
tl('tl.fromTo("#sg4 .lock",{opacity:.2},{opacity:1,duration:.3},41.4);')

# ======================= S5: check-up chart =======================
CW, CH = 1160, 600
X0, X1 = 170, 1070
def X(d): return X0 + (X1 - X0) * d / 60
Y0v, Ymax, Ymin = 400, 115, -80
def Y(v): return 60 + (Ymax - v) * (CH - 140) / (Ymax - Ymin)
solid = [(0, 115), (0.8, 75), (12, 55.3), (14.7, 80.9), (19.7, 72.3), (27.4, 55.3), (27.7, -4.3), (30.9, -46.1), (39.9, -16.0), (44.9, -31.9), (56.7, -42.6), (60, -42.6)]
dash = [(0, 115), (0.8, 75), (12, 55.3), (19.7, 44.7), (26.8, 40.4), (27.7, -29.8), (30.9, -72.3), (44.9, -61.7), (56.7, -73.1), (60, -73.1)]
sp = [(X(d), Y(v)) for d, v in steps(solid)]; dp = [(X(d), Y(v)) for d, v in steps(dash)]
Ls, Ld = poly_len(sp), poly_len(dp)
H5 = f'''<div class="card" id="cd5" style="left:80px;top:150px;width:{CW}px;height:{CH+120}px">
 <div class="ct">現金流預測（未來 60 天）<span class="sub">截至 2026-12-04 · 示範資料</span></div>
 <svg width="{CW}" height="{CH}" viewBox="0 0 {CW} {CH}" style="position:absolute;left:0;top:90px">
  <rect id="neg5" x="{X0}" y="{Y(0):.1f}" width="{X1-X0}" height="{Y(Ymin)-Y(0):.1f}" fill="#fde8eb"/>
  <line x1="{X0}" y1="{Y(0):.1f}" x2="{X1}" y2="{Y(0):.1f}" stroke="#b9bdc4" stroke-width="2"/>
  <text x="{X0-16}" y="{Y(115)+8:.1f}" class="ax" text-anchor="end">115 萬</text><text x="{X0-16}" y="{Y(0)+8:.1f}" class="ax" text-anchor="end">NT$0</text><text x="{X0-16}" y="{Y(-73.1)+8:.1f}" class="ax" text-anchor="end">−73.1 萬</text>
  <text x="{X(0)}" y="{CH-44}" class="ax" text-anchor="middle">第 0 天</text><text x="{X(30)}" y="{CH-44}" class="ax" text-anchor="middle">第 30 天</text><text x="{X(60)}" y="{CH-44}" class="ax" text-anchor="middle">第 60 天</text>
  <clipPath id="rv5"><rect id="rv5r" x="0" y="0" width="{CW}" height="{CH}"/></clipPath><g clip-path="url(#rv5)"><polyline points="{P(dp)}" fill="none" stroke="#8a8f98" stroke-width="4" stroke-dasharray="12 9"/>
  <polyline points="{P(sp)}" fill="none" stroke="{RED}" stroke-width="6"/></g>
  <g id="mk5"><line x1="{X(27.7):.1f}" y1="40" x2="{X(27.7):.1f}" y2="{Y(Ymin):.1f}" stroke="{RED}" stroke-width="3" stroke-dasharray="8 6"/>
   <rect x="{X(27.7)+12:.1f}" y="34" width="300" height="52" rx="10" fill="{RED}"/><text x="{X(27.7)+162:.1f}" y="70" text-anchor="middle" class="lb w">第 28 天轉負</text></g>
  <g id="gp5"><circle cx="{X(30.9):.1f}" cy="{Y(-46.1):.1f}" r="12" fill="{RED}"/><line x1="{X(30.9):.1f}" y1="{Y(-46.1):.1f}" x2="{X(34):.1f}" y2="{Y(30):.1f}" stroke="{INK}" stroke-width="3"/>
   <rect x="{X(34):.1f}" y="{Y(30)-34:.1f}" width="400" height="58" rx="12" fill="#fff" stroke="#e3e5e8" stroke-width="2"/><text x="{X(34)+20:.1f}" y="{Y(30)+6:.1f}" class="lb">最大缺口 <tspan class="r">NT$461,300</tspan></text></g>
  <g transform="translate({X0},{CH-6})"><line x1="0" y1="-6" x2="40" y2="-6" stroke="{RED}" stroke-width="5"/><text x="52" y="2" class="ax">準時收款</text>
   <line x1="200" y1="-6" x2="240" y2="-6" stroke="#8a8f98" stroke-width="4" stroke-dasharray="8 6"/><text x="252" y="2" class="ax">收款延遲</text></g>
 </svg></div>
<div class="stat" id="st5a" style="top:170px"><div class="k">轉負日</div><div class="v">2027-01-01</div></div>
<div class="stat" id="st5b" style="top:330px"><div class="k">日圓貨款到期</div><div class="v">JPY 3,000,000</div></div>
<div class="stat" id="st5c" style="top:490px"><div class="k">最大缺口</div><div class="v r">NT$461,300</div></div>
<div class="stat" id="st5d" style="top:650px;height:200px"><div class="kr"><span class="k">逾期應收</span><span class="v r sm2">超過三成</span></div>
 <div class="bar"><div class="fill" id="of5"></div><div class="tick" style="left:30%"></div></div><div class="tl">警戒線 30%</div></div>'''
scene(4, H5, "客戶端", "經營健檢")
fin("#cd5", 44.7)
tl(f'tl.fromTo("#rv5r",{{attr:{{width:{X0}}}}},{{attr:{{width:{CW}}},duration:2.6,ease:"none"}},45.3);')
fin("#mk5", 47.0); fin("#st5a", 47.2, x=30, y=0); fin("#st5b", 48.3, x=30, y=0)
tl('tl.fromTo("#neg5",{opacity:0},{opacity:1,duration:.6},49.4);')
pop("#gp5", 50.6); fin("#st5c", 50.8, x=30, y=0)
fin("#st5d", 53.2, x=30, y=0)
tl('tl.fromTo("#of5",{scaleX:0},{scaleX:1,duration:1.0,transformOrigin:"0 50%",ease:"power2.out"},53.6);')

# ======================= S6: the plan on a timeline =======================
steps6 = [("1", "催收逾期帳款", "收回可縮小缺口", 0.0), ("2", "開法人帳戶", "AI 以登記資料預填", 0.24), ("3", "信保週轉金預審", "依缺口與還款能力試算", 0.48), ("4", "外匯付款", "JPY 3,000,000", 0.76)]
AX0, AX1 = 170, 1610
cards6 = ""
for n, t1, t2, f in steps6:
    x = AX0 + (AX1 - AX0) * f
    cards6 += f'<div class="stp" id="p6{n}" style="left:{x-10:.0f}px"><span class="n">{n}</span><h5>{t1}</h5><p>{t2}</p></div><div class="pin" id="q6{n}" style="left:{x+14:.0f}px"></div>'
H6 = f'''<div class="h2c l" id="t6"><span class="strike" id="sk6">推銷</span> <span class="arr">→</span> <span class="r">方案</span></div>
<div class="axis6" id="ax6" style="left:{AX0}px;width:{AX1-AX0+80}px"><span class="a0">今天</span><span class="a1">第 28 天 · 貨款到期</span></div>
<div class="dl6" id="dl6" style="left:{AX0+(AX1-AX0)*1.02:.0f}px"></div>
{cards6}'''
scene(5, H6, "客戶端", "AI 給的方案")
fin("#t6", 57.7)
tl('tl.fromTo("#sk6 i",{scaleX:0},{scaleX:1,duration:.4,transformOrigin:"0 50%"},58.9);') if False else None
tl('tl.fromTo("#sk6",{"--k":0},{"--k":1,duration:.4},58.9);')
tl('tl.fromTo("#ax6",{scaleX:0},{scaleX:1,duration:.8,transformOrigin:"0 50%",ease:"power2.out"},59.6);')
fin("#dl6", 60.2)
for (n, *_), t in zip(steps6, [60.6, 61.4, 62.5, 63.9]):
    fin(f"#p6{n}", t); pop(f"#q6{n}", t)

# ======================= S7: talk, prefill, the owner releases =======================
wave = "".join(f'<i style="height:{12+int(26*abs(math.sin(k*1.7)))}px"></i>' for k in range(14))
H7 = frame("cm7", "c-account", {"a": (2, (18, 212, 430, 142)), "b": (3, (895, 283, 214, 30))}) + \
    callout("co7a", 1, "用說的", None, top=170, extra=f'<div class="mic"><div class="mb" id="mb7">🎙</div><div class="wv">{wave}</div></div><div class="said" id="sd7"></div>') + \
    callout("co7b", 2, "AI 預填，企業確認後送出", "「您可修改任何欄位」", top=420) + \
    callout("co7c", 3, "動用資金：本人放行", None, top=600, extra='<div class="flow"><span>AI 準備</span><b>→</b><span>本人確認</span><b>→</b><span class="r">才執行</span></div>')
scene(6, H7, "客戶端", "用說的就能辦")
cam0("cm7"); fin("#co7a", 66.9)
tl('const said="日本貨款，現金不夠";const sp7={n:0};tl.to(sp7,{n:said.length,duration:1.6,ease:"none",onUpdate:()=>{document.querySelector("#sd7").textContent="「"+said.slice(0,Math.round(sp7.n))+"」";}},67.3);')
tl('tl.fromTo("#co7a .wv i",{scaleY:.3},{scaleY:1,duration:.25,stagger:{each:.05,repeat:5,yoyo:true},ease:"sine.inOut"},67.2);')
cam("cm7", 69.0, (10, 200, 460, 170), maxs=2.0); box("#cm7a", 69.6); fin("#co7b", 69.8)
cam("cm7", 72.0, (880, 165, 525, 300), maxs=1.9); unbox("#cm7a", 72.0); box("#cm7b", 72.8); fin("#co7c", 73.0)

# ======================= S8: same conversation, bank view, scorecard =======================
fac = [("償債能力 DSCR", 25, 25, 84.2), ("負債比（槓桿）", 15, 15, 85.2), ("應收帳款品質", 8, 20, 85.9), ("營收穩定度", 15, 15, 87.0), ("聯徵信用紀錄", None, None, 88.2), ("產業風險", 6, 10, 88.8)]
rows8 = ""
for i, (lab, p, m, t) in enumerate(fac):
    if p is None:
        bar = '<div class="hb hatch"></div>'; val = '<span class="vv mute">待授權查詢</span>'
    else:
        bar = f'<div class="hb"><div class="hf" id="hf8{i}" style="width:{p/m*100:.1f}%"></div></div>'; val = f'<span class="vv">{p}<small>/{m}</small></span>'
    rows8 += f'<div class="fr" id="fr8{i}"><span class="fl">{lab}</span>{bar}{val}</div>'
H8 = f'''<div id="sp8">
 <div class="mini" id="mn8a" style="left:110px"><div class="ml c">客戶端 · 企業看到</div><div class="mf"><img src="assets/shots/b-checkup.png" alt=""></div></div>
 <div class="mini" id="mn8b" style="left:1030px"><div class="ml b">行內 · 銀行看到</div><div class="mf"><img src="assets/shots/f-bank.png" alt=""></div></div>
 <div class="link8" id="lk8">同一段對話</div></div>
<div class="card" id="cd8" style="left:80px;top:150px;width:1240px;height:770px">
 <div class="ct">計分卡<span class="sub">依健檢與平台資料計算（程式，非 AI）</span></div>
 <div class="frs">{rows8}</div></div>
<div class="co" id="co8a" style="left:1360px;top:420px;width:480px"><h3>應收帳款品質 8/20</h3><p>理由：未收應收中，部分已逾期</p><p class="g">改善：收回逾期帳款可改善此因子</p></div>
<div class="co" id="co8b" style="left:1360px;top:640px;width:480px"><h3>聯徵：待授權查詢</h3><p>貸款申請、客戶同意後才查詢</p></div>'''
scene(7, H8, "行內", "同一段對話，另一個畫面")
fin("#mn8a", 77.6, x=-30, y=0); fin("#mn8b", 78.6, x=30, y=0); pop("#lk8", 79.4)
fout("#sp8", 82.2, 0.4)
fin("#cd8", 82.6)
for i, (_, p, m, t) in enumerate(fac):
    fin(f"#fr8{i}", t, 0.4, y=0, x=-20)
    if p is not None:
        tl(f'tl.fromTo("#hf8{i}",{{scaleX:0}},{{scaleX:1,duration:.7,transformOrigin:"0 50%",ease:"power2.out"}},{t+0.1:.2f});')
fin("#co8b", 88.5, x=30, y=0)
fin("#co8a", 90.2, x=30, y=0)
tl('tl.to("#fr82",{backgroundColor:"rgba(200,0,30,.07)",duration:.4},90.2);')

# ======================= S9: grade, limit, tier =======================
GX, GY, GR = 470, 600, 330
def gp(sc, r): th = math.radians(180 - 1.8 * sc); return GX + r * math.cos(th), GY - r * math.sin(th)
def arc(a, b, r1, r2):
    p1, p2, p3, p4 = gp(a, r2), gp(b, r2), gp(b, r1), gp(a, r1)
    return f"M{p1[0]:.1f},{p1[1]:.1f} A{r2},{r2} 0 0 1 {p2[0]:.1f},{p2[1]:.1f} L{p3[0]:.1f},{p3[1]:.1f} A{r1},{r1} 0 0 0 {p4[0]:.1f},{p4[1]:.1f} Z"
bands = [("E", 0, 45, "#e3a3a6"), ("D", 45, 60, "#efc8a2"), ("C", 60, 72, "#ecdca4"), ("B", 72, 85, "#3f9b57"), ("A", 85, 100, "#a6cfb2")]
garcs = "".join(f'<path d="{arc(a+0.4,b-0.4,GR-80,GR)}" fill="{c}"/><text x="{gp((a+b)/2,GR-40)[0]:.0f}" y="{gp((a+b)/2,GR-40)[1]+12:.0f}" text-anchor="middle" class="gl{" w" if l=="B" else ""}">{l}</text>' for l, a, b, c in bands)
H9 = f'''<svg class="abs" style="left:0;top:0" width="1920" height="1080">{garcs}
 <g id="nd9"><line x1="{GX}" y1="{GY}" x2="{GX}" y2="{GY-GR+90}" stroke="{INK}" stroke-width="8" stroke-linecap="round"/><circle cx="{GX}" cy="{GY}" r="18" fill="{INK}"/></g></svg>
<div class="score" id="sc9"><span id="sn9">0</span><small>分</small></div><div class="grade" id="gd9">等級 <b>B</b></div>
<div class="lim" id="lm9"><div class="k">建議額度</div><div class="v" id="lv9">NT$0</div></div>
<div class="tier" id="tr9"><div class="k">分層核決（示範）</div>
 <div class="tb"><div class="t1">T1</div><div class="t2" id="t29">T2</div><div class="t3">T3</div><div class="mk" id="mk9" style="left:{0.65/1*33.33:.2f}%"></div></div>
 <div class="tt"><span style="left:0">0</span><span style="left:33.33%">100 萬</span><span style="left:66.67%">500 萬</span></div></div>
<div class="flag" id="fl9">⚠ 逾期應收超過 30% <b>→</b> 提高一級</div>
<div class="sign" id="sg9"><span class="k">簽核</span><span class="nd">經辦</span><b>→</b><span class="nd">主管</span></div>'''
scene(8, H9, "行內", "等級、額度與核決")
tl(f'tl.set("#nd9",{{rotation:-90,svgOrigin:"{GX} {GY}"}},93.6);tl.to("#nd9",{{rotation:{(81-50)*1.8:.1f},duration:1.6,ease:"power3.out"}},94.4);')
tl('const s9={v:0};tl.to(s9,{v:81,duration:1.6,ease:"power3.out",onUpdate:()=>{document.querySelector("#sn9").textContent=Math.round(s9.v);}},94.4);')
fin("#sc9", 94.4); pop("#gd9", 95.8)
fin("#lm9", 96.6)
tl('const l9={v:0};tl.to(l9,{v:650000,duration:1.3,ease:"power3.out",onUpdate:()=>{document.querySelector("#lv9").textContent="NT$"+(Math.round(l9.v/1000)*1000).toLocaleString("en-US");}},96.8);')
fin("#tr9", 98.4)
fin("#fl9", 99.3)
tl('tl.to("#t29",{backgroundColor:"#c9b6f2",color:"#3b1f86",duration:.5},100.4);')
fin("#sg9", 102.6)

# ======================= S10: who sees what =======================
H10 = f'''<div class="pan" id="pn10a" style="left:120px"><div class="ph"><span>👁</span>企業看得到</div>
  <div class="pi" id="pa1">現金流預測與缺口</div><div class="pi" id="pa2">怎麼改善：收回逾期帳款</div><div class="pi" id="pa3">下一步方案</div>
  <div class="pi ghost" id="pa4">等級 · 額度 · 利率　<span class="blur">██ ████</span></div></div>
<div class="wall" id="wl10"></div>
<div class="pan dk" id="pn10b" style="left:1000px"><div class="ph"><span>🔒</span>只有銀行看得到</div>
  <div class="pi" id="pb1">等級 <b>B</b>（81 分）</div><div class="pi" id="pb2">建議額度 <b>NT$650,000</b></div><div class="pi" id="pb3">利率區間（示範）</div></div>'''
scene(9, H10, "行內", "誰看得到什麼")
fin("#pn10a", 106.0, x=-30, y=0)
for k, t in [("pa1", 106.7), ("pa2", 107.2), ("pa3", 107.7)]: fin("#" + k, t, 0.4)
pop("#wl10", 108.6)
fin("#pn10b", 108.8, x=30, y=0)
for k, t in [("pb1", 109.3), ("pb2", 109.8), ("pb3", 110.3)]: fin("#" + k, t, 0.4)
fin("#pa4", 110.9, 0.4)

# ======================= S11: rules gateway + audit =======================
H11 = f'''<div class="nd11" id="n11a" style="left:120px"><h5>AI 經辦</h5><p>只準備，不放行</p></div>
<div class="ar11" id="a11a" style="left:470px">→</div>
<div class="nd11 gw" id="n11b" style="left:560px"><h5>風控閘道</h5><p>獨立規則 · 非 AI</p><div class="ck"><span>✓ 身分已驗證</span><span>✓ 資料使用同意有效</span></div></div>
<div class="ar11" id="a11b" style="left:960px">→</div>
<div class="oc11" id="o11"><span class="ok">允許</span><span>加強驗證</span><span>轉人工審核</span><span class="no">拒絕</span></div>
<div class="ar11" id="a11c" style="left:1370px">→</div>
<div class="nd11 hu" id="n11c" style="left:1460px"><h5>放行：永遠是人</h5><p>客戶本人 · 行員</p></div>
<div class="lbl11" id="lb11">稽核紀錄（實際畫面）</div>''' + \
    frame("cm11", "g-audit", {"a": (1, (529, 427, 871, 30))}, left=120, top=600, w=1680, h=300)
scene(10, H11, "行內", "每個動作都經過規則把關")
tl(f'tl.set("#cm11",{{x:{-500*1.6:.0f},y:{-335*1.6:.0f},scale:1.6,transformOrigin:"0 0"}},113.6);')
fin("#n11a", 114.2); fin("#n11c", 115.6); fin("#a11c", 115.6, y=0)
fin("#a11a", 117.0, y=0); pop("#n11b", 117.2); fin("#a11b", 117.9, y=0)
tl('tl.fromTo("#o11 span",{opacity:0,x:-16},{opacity:1,x:0,duration:.35,stagger:.12},118.1);')
fin("#lb11", 119.4); fin("#cm11", 119.4) if False else None
tl('tl.fromTo("#s11in .frame",{opacity:0,y:30},{opacity:1,y:0,duration:.5,ease:"power3.out"},119.4);')
box("#cm11a", 120.0)

# ======================= S12: says when no loan is needed =======================
donut_r, dc = 84, 2 * math.pi * 84
H12 = frame("cm12", "h-formosa", {"a": (1, (24, 261, 461, 72)), "b": (2, (522, 310, 204, 46))}) + \
    callout("co12a", 1, "福爾摩沙精密：不需融資", "問題在收款，不在資金", top=170) + \
    f'''<div class="co" id="co12b" style="left:1350px;top:340px;width:490px;height:400px"><h3>逾期應收</h3><p class="sm">警戒線 30% · 程式計算（非 AI）</p>
 <svg width="300" height="260" viewBox="0 0 300 260" style="position:absolute;left:95px;top:128px"><circle cx="150" cy="130" r="{donut_r}" fill="none" stroke="#eceef1" stroke-width="28"/>
 <circle id="dn12" cx="150" cy="130" r="{donut_r}" fill="none" stroke="{RED}" stroke-width="28" stroke-dasharray="{dc:.1f}" stroke-dashoffset="{dc:.1f}" transform="rotate(-90 150 130)"/>
 <line x1="210.9" y1="149.8" x2="248.9" y2="162.1" stroke="#15171c" stroke-width="4"/>
 <text x="150" y="146" text-anchor="middle" class="dn">51%</text></svg></div>''' + \
    callout("co12c", 2, "改推應收帳款管理服務", None, top=770)
scene(11, H12, "行內", "不需要融資，也直說")
cam0("cm12"); cam("cm12", 122.5, (14, 90, 720, 290), maxs=1.5)
box("#cm12a", 122.9); fin("#co12a", 123.0)
fin("#co12b", 123.6, x=30, y=0)
tl(f'tl.to("#dn12",{{strokeDashoffset:{dc*(1-0.51):.1f},duration:.9,ease:"power2.out"}},123.8);')
unbox("#cm12a", 124.8); box("#cm12b", 124.8); fin("#co12c", 125.0)

# ======================= S13: close =======================
H13 = '''<div class="end">
 <div class="e1" id="e1">不要等中小企業需要銀行。<div class="en">Don't wait for SMEs to need a bank.</div></div>
 <div class="e2" id="e2">成為最早理解它下一步的銀行。<div class="en">Be the bank that understands what SMEs need next.</div></div>
 <div class="e3" id="e3"><b>PULSE</b> · 華南 AI 財務顧問</div><div class="e4" id="e4">示範資料 · 模擬情境</div></div>'''
scene(12, H13)
fin("#e1", 128.3, 0.7); fin("#e2", 131.0, 0.7); fin("#e3", 135.0, 0.7); fin("#e4", 135.6, 0.7)

# ---------- captions ----------
capH = "".join(f'<div class="clip cap" id="cp{i}" data-start="{s}" data-duration="{d}" data-track-index="3"><span>{c}</span></div>' for i, (s, d, c) in enumerate(caps))
capH = f'<div class="clip caps" id="caps" data-start="0" data-duration="{TOTAL}" data-track-index="2" data-track-kind="captions">{capH}</div>'
audio = "".join(f'<audio id="{k}" src="assets/vo/{k}.mp3" data-start="{VST[k]}" data-duration="{DUR[k]}" data-track-index="5" data-volume="1"></audio>' for k in VST)

CSS = open(f"{B}/film.css", encoding="utf-8").read()
html = f'''<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><title>PULSE intro</title>
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>/*FONTS*/
{CSS}</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-duration="{TOTAL}" data-width="1920" data-height="1080">
<div class="demo">示範資料 · 模擬情境</div>
{"".join(H)}
{capH}
{audio}
</div>
<script>
window.__timelines = window.__timelines || {{}};
const tl = gsap.timeline({{paused:true}});
{chr(10).join(x for x in T if x)}
tl.set({{}},{{}},{TOTAL});
window.__timelines["main"] = tl;
</script></body></html>'''
open(f"{F}/index.html", "w", encoding="utf-8").write(html)
print("ok", len(caps), "captions")
