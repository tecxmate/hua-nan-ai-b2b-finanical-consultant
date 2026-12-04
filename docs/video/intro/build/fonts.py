import re, sys, shutil, os
proj, fontsrc = sys.argv[1], sys.argv[2]
html = open(f"{proj}/index.html", encoding="utf-8").read()
chars = set(html)
out = []
def parse(css):
    for blk in re.findall(r"@font-face\s*{[^}]*}", css):
        src = re.search(r"url\(\./files/([^)]+)\)", blk).group(1)
        ur = re.search(r"unicode-range:\s*([^;]+);", blk)
        yield blk, src, (ur.group(1) if ur else None)
def hits(ur):
    for part in ur.split(","):
        part = part.strip()[2:]
        a, _, b = part.partition("-"); a = int(a, 16); b = int(b, 16) if b else a
        if any(a <= ord(c) <= b for c in chars): return True
    return False
os.makedirs(f"{proj}/assets/fonts", exist_ok=True)
for pkg, css in [("fontsource-variable-noto-sans-tc-5.3.1", "index.css"), ("fontsource-variable-sora-5.3.0", "index.css"), ("inter", "index.css")]:
    for blk, src, ur in parse(open(f"{fontsrc}/{pkg}/package/{css}").read()):
        if "italic" in src: continue
        if ur and not hits(ur): continue
        shutil.copy(f"{fontsrc}/{pkg}/package/files/{src}", f"{proj}/assets/fonts/{src}")
        out.append(blk.replace("./files/", "assets/fonts/").replace("font-display: swap;", "font-display: block;"))
html = re.sub(r"/\*FONTS\*/.*?/\*/FONTS\*/|/\*FONTS\*/", "/*FONTS*/\n" + "\n".join(out) + "\n/*/FONTS*/", html, flags=re.S)
open(f"{proj}/index.html", "w", encoding="utf-8").write(html)
print(len(out), "faces")
