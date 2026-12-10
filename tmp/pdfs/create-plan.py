from pathlib import Path
from html import escape
import re
s=Path('Three phase plan through January 1.md').read_text()
sections=s.split('## ')[1:]
cards=[]
for i,section in enumerate(sections,1):
 lines=section.strip().splitlines(); title=lines[0]; dates=title.split('·')[1].strip()
 items=[l[2:] for l in lines if l.startswith('- ')]
 cards.append(f'<section><div class="phase"><span class="number">0{i}</span><div><h2>Phase {i}</h2><div class="dates">{escape(dates)}</div></div></div><ul>'+''.join('<li>'+escape(t)+'</li>' for t in items)+'</ul></section>')
css='''@import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');
@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;background:#faf8ff;color:#131b2e;font-family:'Plus Jakarta Sans',sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}main{padding:40px 48px}.brand{font-weight:800;font-size:18px;color:#155E75;letter-spacing:-.5px}.eyebrow{font-size:10px;letter-spacing:1.5px;text-transform:uppercase;color:#155E75;font-weight:700;margin-top:24px}h1{font-size:32px;line-height:1.2;letter-spacing:-1.1px;margin:9px 0 8px}.range{font-size:12px;color:#3e484d;margin-bottom:25px}section{background:white;border:1px solid #e2e7ff;border-radius:18px;padding:20px 22px;margin-bottom:14px;break-inside:avoid}.phase{display:flex;align-items:center;gap:12px}.number{display:flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:11px;background:#CFFAFE;color:#155E75;font-weight:800;font-size:12px}h2{font-size:16px;margin:0 0 3px;color:#155E75}.dates{font-size:10px;color:#3e484d;font-weight:500}ul{list-style:none;padding:0;margin:13px 0 0}li{position:relative;padding-left:13px;margin:7px 0;font-size:11.5px;line-height:1.55}li:before{content:'';position:absolute;left:0;top:7px;width:4px;height:4px;border-radius:50%;background:#2DD4BF}footer{display:flex;justify-content:space-between;margin-top:22px;font-size:9px;color:#6e797e}.target{color:#155E75;font-weight:700}'''
Path('output/pdf/splashpass-three-phase-plan.html').write_text('<!doctype html><html lang="en"><meta charset="utf-8"><title>SplashPass three phase plan</title><style>'+css+'</style><body><main><div class="brand">SplashPass</div><div class="eyebrow">Project timeline</div><h1>Three phase plan</h1><div class="range">November 24, 2026 - January 1, 2027</div>'+''.join(cards)+'<footer><span class="target">Target end date: January 1, 2027</span><span>SplashPass</span></footer></main></body></html>')
p=Path('tmp/pdfs/render.cjs').read_text().replace('splashpass-overview','splashpass-three-phase-plan')
Path('tmp/pdfs/render-plan.cjs').write_text(p)
