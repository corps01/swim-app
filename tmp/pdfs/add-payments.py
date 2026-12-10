from pathlib import Path
p=Path('output/pdf/splashpass-three-phase-plan.html')
s=p.read_text()
css='''main.payment-page{break-before:page}.intro{font-size:12px;line-height:1.7;color:#3e484d;margin:0 0 24px}.summary-row,.payment-row{display:flex;justify-content:space-between;gap:20px;align-items:center}.summary-row{font-size:12px;padding:10px 0;border-bottom:1px solid #eaedff}.summary-row:last-child{border:0}.summary-row strong{font-size:13px;color:#155E75}.amount{font-size:24px;font-weight:800;color:#155E75;white-space:nowrap}.section-label{font-size:13px;margin:28px 0 13px;color:#3e484d}.note{font-size:10px;line-height:1.7;color:#6e797e;margin-top:18px}'''
s=s.replace('</style>',css+'</style>')
page='''<main class="payment-page"><div class="brand">SplashPass</div><div class="eyebrow">Project payments</div><h1>Payment schedule</h1><p class="intro">The remaining project balance is divided across the three planned phases.</p><section><div class="summary-row"><span>Project total</span><strong>$1,800 USD</strong></div><div class="summary-row"><span>Payments received · 2 × $375</span><strong>$750 USD</strong></div><div class="summary-row"><span>Remaining balance</span><strong>$1,050 USD</strong></div></section><h2 class="section-label">Remaining payments by phase</h2>'''
for i,date,amount in [(1,'November 24 to December 6',375),(2,'December 7 to December 20',375),(3,'December 21 to January 1',300)]:
 page+=f'<section class="payment-row"><div class="phase"><span class="number">0{i}</span><div><h2>Phase {i}</h2><div class="dates">{date}</div></div></div><div class="amount">${amount} <span style="font-size:10px;font-weight:500">USD</span></div></section>'
page+='<p class="note">Project total includes the original $1,500 and $300 for additional work.<br>Phase dates follow the project plan; payment timing to be confirmed together.</p><footer><span>SplashPass · Three phase plan</span><span>All amounts in USD</span></footer></main>'
s=s.replace('</body>',page+'</body>')
p.write_text(s)
p=Path('Three phase plan through January 1.md')
with p.open('a') as f:f.write('''

## Payment schedule

| Summary | USD |
| --- | ---: |
| Project total (original $1,500 + $300 additional work) | $1,800 |
| Payments received (2 × $375) | $750 |
| Remaining balance | $1,050 |

| Phase | Payment in USD |
| --- | ---: |
| Phase 1 | $375 |
| Phase 2 | $375 |
| Phase 3 | $300 |

Payment timing to be confirmed together.
''')
