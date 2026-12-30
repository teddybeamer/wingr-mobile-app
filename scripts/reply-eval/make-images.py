# Draws the invented screenshots added on 2026-12-29 (profil-03, chat-12 to 14,
# note-01) as HTML. Render each to a 780x1688 PNG with headless Chrome:
#   chrome --headless=new --hide-scrollbars --force-device-scale-factor=2 \
#     --window-size=390,844 --screenshot=NAME.png file://.../NAME.html
import html, pathlib
base = """<!DOCTYPE html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box}html,body{margin:0}.app{position:relative;width:390px;height:844px;overflow:hidden;font-family:-apple-system,"Helvetica Neue",Arial,sans-serif}
%s</style></head><body><div class="app">%s</div></body></html>"""
def esc(t): return html.escape(t)

def imessage(name, msgs, delivered):
    css = """.app{background:#fff;color:#000}.top{height:96px;border-bottom:1px solid #ddd;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;padding-bottom:8px}
.av{width:44px;height:44px;border-radius:50%;background:linear-gradient(#a7b3c2,#7d8a9b);color:#fff;display:flex;align-items:center;justify-content:center;font-size:18px}
.nm{font-size:12px;margin-top:4px}.log{position:absolute;bottom:70px;left:0;right:0;padding:0 12px;display:flex;flex-direction:column;gap:3px}
.b{max-width:72%;padding:8px 13px;border-radius:18px;font-size:16px;line-height:1.3}.me{align-self:flex-end;background:#0a84ff;color:#fff}.th{align-self:flex-start;background:#e9e9eb}
.d{align-self:flex-end;font-size:11px;color:#8e8e93;margin-top:2px}.ts{align-self:center;font-size:11px;color:#8e8e93;margin:6px 0}
.bar{position:absolute;bottom:14px;left:12px;right:12px;height:36px;border:1px solid #ccc;border-radius:18px;color:#bbb;padding:8px 14px;font-size:15px}"""
    body = f'<div class="top"><div class="av">{esc(name[0])}</div><div class="nm">{esc(name)} ›</div></div><div class="log"><div class="ts">iMessage<br>Today 21:37</div>'
    body += "".join(f'<div class="b {"me" if f=="me" else "th"}">{esc(t)}</div>' for f,t in msgs)
    if delivered: body += '<div class="d">Delivered</div>'
    body += '</div><div class="bar">iMessage</div>'
    return base % (css, body)

def whatsapp(name, msgs):
    css = """.app{background:#efe7de;color:#111}.top{height:92px;background:#f6f6f6;border-bottom:1px solid #ddd;display:flex;align-items:flex-end;padding:0 14px 10px;gap:10px}
.av{width:36px;height:36px;border-radius:50%;background:#c9b8a6}.nm{font-weight:600;font-size:16px}.st{font-size:12px;color:#777}
.log{position:absolute;bottom:66px;left:0;right:0;padding:0 10px;display:flex;flex-direction:column;gap:4px}
.b{max-width:78%;padding:6px 9px 16px;border-radius:8px;font-size:15.5px;line-height:1.3;position:relative;min-width:70px;box-shadow:0 1px 0 rgba(0,0,0,.08)}
.me{align-self:flex-end;background:#d9fdd3}.th{align-self:flex-start;background:#fff}.t{position:absolute;right:7px;bottom:3px;font-size:10.5px;color:#667}
.bar{position:absolute;bottom:12px;left:10px;right:60px;height:40px;background:#fff;border-radius:20px;color:#999;padding:10px 16px;font-size:15px}"""
    body = f'<div class="top"><div class="av"></div><div><div class="nm">{esc(name)}</div><div class="st">online</div></div></div><div class="log">'
    times = ["19:02","19:03","19:05","19:05","19:06","19:06"]
    body += "".join(f'<div class="b {"me" if f=="me" else "th"}">{esc(t)}<span class="t">{times[i]}{" ✓✓" if f=="me" else ""}</span></div>' for i,(f,t) in enumerate(msgs))
    body += '</div><div class="bar">Message</div>'
    return base % (css, body)

def instagram(name, msgs):
    css = """.app{background:#000;color:#fff}.top{height:96px;display:flex;align-items:flex-end;padding:0 16px 12px;gap:10px;border-bottom:1px solid #222}
.av{width:30px;height:30px;border-radius:50%;background:linear-gradient(45deg,#f58529,#dd2a7b)}.nm{font-weight:600;font-size:15px}.st{font-size:11px;color:#a8a8a8}
.log{position:absolute;bottom:72px;left:0;right:0;padding:0 14px;display:flex;flex-direction:column;gap:4px}
.row{display:flex;align-items:flex-end;gap:6px}.sm{width:24px;height:24px;border-radius:50%;background:linear-gradient(45deg,#f58529,#dd2a7b);flex:none}.sp{width:24px;flex:none}
.b{max-width:70%;padding:9px 13px;border-radius:22px;font-size:15px;line-height:1.3}.me{align-self:flex-end;background:linear-gradient(90deg,#7b2ff7,#5b4cf0);}.th{background:#262626}
.bar{position:absolute;bottom:16px;left:14px;right:14px;height:42px;border-radius:21px;background:#262626;color:#a8a8a8;padding:11px 16px;font-size:15px}"""
    body = f'<div class="top"><div class="av"></div><div><div class="nm">{esc(name)}</div><div class="st">Active 3m ago</div></div></div><div class="log">'
    for i,(f,t) in enumerate(msgs):
        if f=="me": body += f'<div class="b me">{esc(t)}</div>'
        else:
            last = i==len(msgs)-1 or msgs[i+1][0]=="me"
            body += f'<div class="row">{"<div class=sm></div>" if last else "<div class=sp></div>"}<div class="b th">{esc(t)}</div></div>'
    body += '</div><div class="bar">Message...</div>'
    return base % (css, body)

def profile():
    css = """.app{background:#fbf8f4;color:#1b1b1b}.hd{padding:56px 20px 10px;font-size:28px;font-weight:700}
.ph{margin:0 14px;height:330px;border-radius:12px;background:linear-gradient(180deg,#f7b267 0%,#f4845f 55%,#5f4b8b 100%);position:relative;overflow:hidden}
.sun{position:absolute;width:90px;height:90px;border-radius:50%;background:#ffe8a3;left:150px;top:150px}.sea{position:absolute;bottom:0;left:0;right:0;height:110px;background:#3d5a80}
.fig{position:absolute;bottom:110px;left:70px;width:26px;height:70px;background:#2b2b2b;border-radius:13px 13px 3px 3px}
.basics{margin:12px 14px;background:#fff;border-radius:12px;padding:12px 14px;font-size:14px;color:#444;display:flex;gap:14px;flex-wrap:wrap}
.card{margin:12px 14px;background:#fff;border-radius:12px;padding:16px 16px 22px}.q{font-size:13px;font-weight:600;color:#333}.a{font-size:24px;font-family:Georgia,serif;margin-top:8px;line-height:1.25}"""
    body = """<div class="hd">Maja</div><div class="ph"><div class="sun"></div><div class="sea"></div><div class="fig"></div></div>
<div class="basics"><span>🎂 27</span><span>📍 Copenhagen</span><span>💼 Set designer</span><span>🍷 Sometimes</span></div>
<div class="card"><div class="q">My most irrational fear</div><div class="a">Geese. They know what they did.</div></div>
<div class="card"><div class="q">Typical Sunday</div><div class="a">Flea market, then pretending I'll fix the chair I bought</div></div>"""
    return base % (css, body)

def note():
    css = """.app{background:#fff;color:#111}.top{height:92px;display:flex;align-items:flex-end;justify-content:space-between;padding:0 16px 10px;color:#e0a800;font-size:17px}
.t{padding:6px 20px 4px;font-size:28px;font-weight:700}.d{padding:0 20px 14px;color:#999;font-size:13px}
ul{margin:0;padding:0 20px;list-style:none;font-size:17px;line-height:2}li:before{content:"○  ";color:#bbb}"""
    body = """<div class="top"><span>‹ Notes</span><span>Done</span></div><div class="t">Weekend</div><div class="d">29 December 2026 at 10:14</div>
<ul><li>oat milk + eggs</li><li>return the lamp (receipt in drawer)</li><li>call grandma about Sunday</li><li>book padel court 10am?</li><li>finish the Murakami book</li><li>buy a plant that survives me</li></ul>"""
    return base % (css, body)

pages = {
 "profil-03-en.html": profile(),
 "chat-12-last-me-en.html": imessage("Ellie", [("them","i've never actually been to a jazz bar"),("me","ok that needs fixing"),("me","there's one by the station with a terrible piano and very good drinks")], True),
 "chat-13-pizza-en.html": whatsapp("Priya", [("me","settle a debate for me"),("them","go on"),("me","pineapple on pizza"),("them","depends who's asking 👀"),("them","and choose your next words carefully")]),
 "chat-14-kikset-da.html": instagram("signe.k", [("me","har du planer i weekenden?"),("them","skal til fødselsdag hos min moster"),("them","det bliver så kikset lol"),("them","redd mig")]),
 "note-01-en.html": note(),
}
for n,c in pages.items(): pathlib.Path(n).write_text(c)
print("\n".join(pages))


# --- Danish images for the opener samples only (not in cases.ts), 2026-12-30 ---
def hinge_da():
    css = """.app{background:#fbf8f4;color:#1b1b1b}.hd{padding:56px 20px 10px;font-size:28px;font-weight:700}
.ph{margin:0 14px;height:300px;border-radius:12px;background:linear-gradient(180deg,#9ad1d4 0%,#cfe8e0 60%,#e9d8a6 100%);position:relative;overflow:hidden}
.dog{position:absolute;bottom:40px;left:150px;width:90px;height:60px;background:#8d6346;border-radius:40px 40px 20px 20px}.ear{position:absolute;bottom:88px;left:215px;width:34px;height:34px;background:#8d6346;border-radius:50%}
.basics{margin:12px 14px;background:#fff;border-radius:12px;padding:12px 14px;font-size:14px;color:#444;display:flex;gap:14px;flex-wrap:wrap}
.card{margin:12px 14px;background:#fff;border-radius:12px;padding:16px 16px 22px}.q{font-size:13px;font-weight:600;color:#333}.a{font-size:23px;font-family:Georgia,serif;margin-top:8px;line-height:1.25}"""
    body = """<div class="hd">Sofie</div><div class="ph"><div class="dog"></div><div class="ear"></div></div>
<div class="basics"><span>🎂 26</span><span>📍 Aarhus</span><span>💼 Sygeplejerske</span></div>
<div class="card"><div class="q">Min mest kontroversielle holdning</div><div class="a">Rugbrød slår pizza. Hver gang.</div></div>
<div class="card"><div class="q">En typisk søndag</div><div class="a">Kaffe ved havnen og en alt for lang gåtur med min hund Bølle</div></div>"""
    return base % (css, body)
def tinder_da():
    css = """.app{background:#111;color:#fff}.ph{position:absolute;inset:0;background:linear-gradient(160deg,#3a506b 0%,#1c2541 60%,#0b132b 100%)}
.moon{position:absolute;top:120px;right:60px;width:70px;height:70px;border-radius:50%;background:#f1e3c8}
.grad{position:absolute;left:0;right:0;bottom:0;height:420px;background:linear-gradient(transparent,rgba(0,0,0,.92))}
.info{position:absolute;left:20px;right:20px;bottom:110px}.nm{font-size:32px;font-weight:700}.nm span{font-weight:400}
.loc{font-size:15px;color:#ddd;margin:6px 0 12px}.bio{font-size:16px;line-height:1.4;color:#eee}
.btns{position:absolute;bottom:30px;left:0;right:0;display:flex;justify-content:center;gap:28px}.b{width:58px;height:58px;border-radius:50%;border:2px solid #555;display:flex;align-items:center;justify-content:center;font-size:26px}"""
    body = """<div class="ph"></div><div class="moon"></div><div class="grad"></div>
<div class="info"><div class="nm">Ida <span>24</span></div><div class="loc">📍 København · 3 km væk</div>
<div class="bio">Loppemarkeder, dårlige ordspil og en surdej, der aldrig hæver. Søger en, der kan slå mig i kortspil (held og lykke).</div></div>
<div class="btns"><div class="b">✕</div><div class="b">★</div><div class="b">♥</div></div>"""
    return base % (css, body)
def story_da():
    css = """.app{background:#000;color:#fff}.ph{position:absolute;inset:0;background:linear-gradient(180deg,#cfd8dc 0%,#90a4ae 45%,#37474f 46%,#263238 100%)}
.bars{position:absolute;top:56px;left:10px;right:10px;display:flex;gap:4px}.bar{flex:1;height:2px;background:rgba(255,255,255,.5)}.bar.on{background:#fff}
.who{position:absolute;top:70px;left:14px;display:flex;align-items:center;gap:8px;font-size:14px;font-weight:600}.av{width:32px;height:32px;border-radius:50%;background:linear-gradient(45deg,#f58529,#dd2a7b)}
.pier{position:absolute;left:110px;top:380px;width:170px;height:16px;background:#5d4037}.ladder{position:absolute;left:250px;top:396px;width:10px;height:120px;background:#795548}
.cap{position:absolute;left:30px;right:30px;top:560px;text-align:center;font-size:22px;font-weight:700;background:rgba(0,0,0,.55);padding:10px 12px;border-radius:10px}
.reply{position:absolute;bottom:26px;left:14px;right:70px;height:44px;border:1px solid rgba(255,255,255,.6);border-radius:22px;color:#ddd;padding:12px 16px;font-size:14px}"""
    body = """<div class="ph"></div><div class="bars"><div class="bar on"></div><div class="bar"></div></div>
<div class="who"><div class="av"></div>freja.mo <span style="font-weight:400;color:#ddd">8 t</span></div>
<div class="pier"></div><div class="ladder"></div>
<div class="cap">årets første vinterbadning 🥶<br>aldrig igen (indtil næste søndag)</div>
<div class="reply">Send besked</div>"""
    return base % (css, body)
def note_da():
    css = """.app{background:#fff;color:#111}.top{height:92px;display:flex;align-items:flex-end;justify-content:space-between;padding:0 16px 10px;color:#e0a800;font-size:17px}
.t{padding:6px 20px 4px;font-size:28px;font-weight:700}.d{padding:0 20px 14px;color:#999;font-size:13px}
ul{margin:0;padding:0 20px;list-style:none;font-size:17px;line-height:2}li:before{content:"○  ";color:#bbb}"""
    body = """<div class="top"><span>‹ Noter</span><span>OK</span></div><div class="t">Inden nytår</div><div class="d">30. december 2026 kl. 09.12</div>
<ul><li>male stuen (den grønne farve)</li><li>lære at lave risalamande ordentligt</li><li>ringe til mormor</li><li>nye løbesko før januar-motivationen dør</li><li>aflevere bøger på biblioteket</li><li>finde ud af, hvad man laver nytårsaften</li></ul>"""
    return base % (css, body)
pages = {"opener-da-01-profil.html": hinge_da(), "opener-da-02-bio.html": tinder_da(), "opener-da-03-story.html": story_da(), "opener-da-04-note.html": note_da()}
for n,c in pages.items(): pathlib.Path(n).write_text(c)


# --- The user wrote last, for last-me.ts (not in cases.ts), 2026-12-30 ---
pages = {
 "chat-15-last-me-da.html": instagram("mathilde.h", [("them","jeg har aldrig prøvet at bouldre"),("them","men det ser sjovt ud"),("me","du ville hade det de første ti minutter"),("me","og så ville du være solgt")]),
 "chat-16-last-me-da.html": whatsapp("Sara", [("me","hvad er din bedste ret"),("them","lasagne, uden tvivl"),("me","det siger alle dem der ikke kan lave lasagne")]),
 "chat-17-last-me-da.html": imessage("Clara", [("them","er lige landet fra lissabon"),("me","så du har spist dig igennem samtlige pastéis de nata")], True),
 "chat-18-last-me-en.html": instagram("nora.lind", [("them","my cat hates everyone"),("me","cats love me, its my only talent"),("them","doubt it"),("me","give me five minutes and a can of tuna")]),
 "chat-19-last-me-en.html": whatsapp("Tess", [("them","finally friday"),("me","what are you up to this weekend")]),
 "chat-20-last-me-da.html": imessage("Julie", [("them","har lige fået fri"),("me","hvad skal du lave i aften")], True),
 "chat-21-last-me-en.html": instagram("amy.r", [("them","im obsessed with this new bakery"),("me","what do you usually order")]),
 "chat-22-last-me-da.html": whatsapp("Emma", [("me","så du er typen der løber maraton"),("them","et halvt er nok til mig haha"),("me","hvad lytter du til når du løber")]),
}
for n,c in pages.items(): pathlib.Path(n).write_text(c)
