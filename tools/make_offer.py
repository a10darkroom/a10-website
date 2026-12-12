#!/usr/bin/env python3
"""Build the one-page (continuous, no page breaks) A10 offer PDF in EN and PL from data/prices.json.
Usage: python3 tools/make_offer.py   (needs Google Chrome installed)"""
import json, html, pathlib, subprocess, datetime
ROOT = pathlib.Path(__file__).resolve().parent.parent
P = json.loads((ROOT / "data/prices.json").read_text())
LOGO = (ROOT / "assets/a10-wordmark-black.svg").read_text()
SYM = (ROOT / "assets/a10-symbol-black.svg").read_text()
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

T = {
 "en": dict(title="Offer", sub="Colour film darkroom · Chmielna 10A/21B, Warsaw", intro="Everything we do, on one page. Prices are gross (VAT included) in PLN.",
   dev="Developing", devt="Colour, B&W, slide and cinema film. 35mm, 120 and 4x5\".", scan="Scanning", scant="Three sizes: STANDARD for sharing, MEDIUM for small prints, MAX for big prints. .tif or .jpg.",
   extras="Scan extras", sizes="Which size do I need?", sizest="Pixels, and the largest sharp print at 300 dpi. Not sure? Take MEDIUM.", upto="print up to", print="Darkroom prints (RA-4)", printt="Printed by hand from your negative, glossy or matte paper.", digi="Digital prints", digit="Sizes in cm, price per piece.",
   rental="Rental", rentalt="Work in our darkroom, pay by the hour.", bundles="Bundles", bundlest="Packs of hours and visits. Use them at your own pace.",
   work="Workshops", workt="*Price per person.", lbnl="Last but not least", lbnlt="**We back up all your digital files indefinitely.", store="NOT 1-SHOT cameras", storet="Our own reusable “disposable” cameras, loaded with film.",
   contact="Contact", more="Need more? Bigger orders get a discount, invoices are no problem, and anything not listed we price individually.", see="See you there :))", upd="Prices valid from"),
 "pl": dict(title="Oferta", sub="Ciemnia filmowa · Chmielna 10A/21B, Warszawa", intro="Wszystko, co robimy, na jednej stronie. Ceny brutto (z VAT) w złotych.",
   dev="Wywołanie", devt="Filmy kolorowe, cz-b, slajdy i filmy kinowe. 35mm, 120 i 4x5\".", scan="Skanowanie", scant="Trzy rozmiary: STANDARD do udostępniania, MEDIUM do małych odbitek, MAX do dużych wydruków. .tif lub .jpg.",
   extras="Dodatki do skanów", sizes="Jaki rozmiar wybrać?", sizest="Piksele i największy ostry wydruk (300 dpi). Nie wiesz? Bierz MEDIUM.", upto="wydruk do", print="Odbitki z ciemni (RA-4)", printt="Robione ręcznie z Twojego negatywu, papier błyszczący lub matowy.", digi="Wydruki cyfrowe", digit="Wymiary w cm, cena za sztukę.",
   rental="Wynajem", rentalt="Pracuj w naszej ciemni, płacisz za godzinę.", bundles="Pakiety", bundlest="Godziny i wejścia w pakiecie. Wykorzystujesz je we własnym tempie.",
   work="Warsztaty", workt="*Cena za osobę.", lbnl="Last but not least", lbnlt="**Przechowujemy kopie Twoich plików bezterminowo.", store="Aparaty NOT 1-SHOT", storet="Nasze aparaty wielokrotnego użytku w stylu „jednorazówek”, z filmem w środku.",
   contact="Kontakt", more="Potrzebujesz więcej? Przy większych zleceniach jest rabat, faktura to żaden problem, a usługi spoza cennika wyceniamy indywidualnie.", see="See you there :))", upd="Ceny ważne od"),
}
PLD = {"/ roll":"/ rolka","/ sheet":"/ arkusz","/ 1 stop +/-":"/ 1 przysłona","of service":"usługi","/ 1h":"/ 1 h","/ 5h":"/ 5 h","/ 9h":"/ 9 h","/ 8h":"/ 8 h","/ 6h":"/ 6 h",
 "B&W (35mm / 120)":"Cz-b (35mm / 120)","4x5\" B&W":"4x5\" cz-b","35mm (1 roll)":"35mm (1 rolka)","35mm (6-frame strip)":"35mm (pasek 6 klatek)","35mm (1 frame)":"35mm (1 klatka)",
 "35mm Xpan / horizontal":"35mm Xpan / panorama","35mm full perforation":"35mm pełna perforacja","120 (1 roll)":"120 (1 rolka)","120 (1 frame)":"120 (1 klatka)","4x5\" (1 sheet)":"4x5\" (1 arkusz)",
 "A4 print":"Odbitka A4","A3 print":"Odbitka A3","Digital contact sheet":"Cyfrowa stykówka","No-crop scans":"Skany bez kadrowania","Whole film cut into strips":"Cały film pocięty na paski",
 "Full perforation scan":"Skan z pełną perforacją",".tif + .jpg export":"Eksport .tif + .jpg","Handprint A4":"Odbitka ręczna A4","Handprint A4 + scan":"Odbitka ręczna A4 + skan","Handprint A3":"Odbitka ręczna A3",
 "Handprint A3 + scan":"Odbitka ręczna A3 + skan","Contact sheet":"Stykówka","Contact sheet + scan":"Stykówka + skan","A4 sheet":"Arkusz A4","A3 sheet":"Arkusz A3","15 x 21 + scan":"15 x 21 + skan",
 "Individual (color, basics)":"Indywidualne (kolor, podstawy)","Individual (color, advanced)":"Indywidualne (kolor, zaawansowane)","Groups* (color, basics, 2 ppl. max)":"Grupowe* (kolor, podstawy, maks. 2 os.)",
 "Individual (B&W)":"Indywidualne (cz-b)","Groups* (B&W, 2 ppl. max)":"Grupowe* (cz-b, maks. 2 os.)","all formats, film & paper":"wszystkie formaty, film i papier","Darkroom":"Ciemnia","Darkroom + scanners":"Ciemnia + skanery",
 "Darkroom + scanners with assist":"Ciemnia + skanery z asystą","min. 2h":"min. 2 h","min. 3h":"min. 3 h","Assistant (darkroom / scanners)":"Asystent (ciemnia / skanery)","Quick know-how (scanners)":"Szybkie szkolenie (skanery)",
 "Quick know-how (darkroom)":"Szybkie szkolenie (ciemnia)","C-41 colour, 36 exp.":"C-41 kolor, 36 klatek","C-41 colour, 24 exp.":"C-41 kolor, 24 klatki","B&W, 36 exp.":"Cz-b, 36 klatek",".tif + .jpg scan export":"Eksport skanów .tif + .jpg","Restoring files from backup**":"Odzyskanie plików z kopii**",
 "5h · 1 visit · darkroom / scanners":"5 h · 1 wejście · ciemnia / skanery","15h · 3 visits · darkroom / scanners":"15 h · 3 wejścia · ciemnia / skanery","25h · 5 visits · darkroom & scanners":"25 h · 5 wejść · ciemnia i skanery",
 "40h · 10 visits · darkroom & scanners + 1h of assistant’s work":"40 h · 10 wejść · ciemnia i skanery + 1 h pracy asystenta","111h · 15 visits · whole darkroom for you + 5h of assistant’s work":"111 h · 15 wejść · cała ciemnia dla Ciebie + 5 h pracy asystenta"}

def build(lang):
    t = T[lang]; e = html.escape
    tr = (lambda s: PLD.get(s, s)) if lang == "pl" else (lambda s: s)
    cur = "zł" if lang == "pl" else "pln"
    def fp(v):
        if v is None: return "—"
        if isinstance(v, (int, float)): return f"{v:,}".replace(",", " ") + " " + cur
        return v if v.endswith("%") else f"{v} {cur}"
    def rows(items, sub=None):
        out = []
        for r in items:
            note = r.get(sub) if sub else r.get("note")
            out.append(f'<div class="row"><b>{e(tr(r["name"]))}{f"<small>{e(tr(note))}</small>" if note else ""}</b><span>{e(fp(r["price"]))} <i>{e(tr(r.get("unit","")))}</i></span></div>')
        return "".join(out)
    n = [0]
    def sec(title, text, body):
        n[0] += 1
        return f'<section><p class="lbl">▸ {n[0]:02d}<br><b>{e(title)}</b></p><div><h2>{e(title)}</h2><p class="tx">{e(text)}</p>{body}</div></section>'
    scan = '<div class="g h"><span></span><span>STANDARD</span><span>MEDIUM</span><span>MAX</span></div>' + "".join(
        f'<div class="g"><b>{e(tr(r["name"]))}</b><span>{e(fp(r["std"]))}</span><span>{e(fp(r["med"]))}</span><span>{e(fp(r["max"]))}</span></div>' for r in P["scan"])
    cm = lambda px: round(px / 300 * 2.54)
    sizes = '<div class="g h"><span></span><span>STANDARD</span><span>MEDIUM</span><span>MAX</span></div>' + "".join(
        f'<div class="g"><b>{e(r["name"])}</b>' + "".join(f'<span>{r[k][0]}×{r[k][1]} px<small>{e(t["upto"])} {cm(r[k][0])}×{cm(r[k][1])} cm</small></span>' for k in ("std","med","max")) + '</div>' for r in P["scan_sizes"])
    bundles = rows(P["bundles"], "what")
    body = "".join([
        sec(t["dev"], t["devt"], rows(P["dev"])),
        sec(t["scan"], t["scant"], f'<div class="grid">{scan}</div><h3>{e(t["sizes"])}</h3><p class="tx">{e(t["sizest"])}</p><div class="grid sz">{sizes}</div><h3>{e(t["extras"])}</h3>' + rows(P["scanx"])),
        sec(t["print"], t["printt"], rows(P["print1"])),
        sec(t["digi"], t["digit"], rows(P["print2"])),
        sec(t["rental"], t["rentalt"], rows(P["rental"])),
        sec(t["bundles"], t["bundlest"], bundles),
        sec(t["work"], t["workt"], rows(P["work"])),
        sec(t["store"], t["storet"], rows(P["store"])),
        sec(t["lbnl"], t["lbnlt"], rows(P["lbnl"])),
    ])
    d = datetime.date.fromisoformat(P["updated"]).strftime("%d.%m.%Y")
    return f"""<!DOCTYPE html><html lang="{'pl' if lang=='pl' else 'en-US'}"><head><meta charset="utf-8"><title>A10 DARKROOM — {e(t['title'])}</title>
<link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;600;700;800&display=swap" rel="stylesheet">
<style>
@page{{margin:0}}
*{{box-sizing:border-box}}html,body{{margin:0;background:#ECE9E2;color:#1C1B1B;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
body{{width:210mm;font:300 15px/1.55 Outfit,sans-serif}}
header{{background:#1C1B1B;color:#ECE9E2;padding:16mm 16mm 14mm;position:relative}}
.sym svg{{display:block;height:auto}} .sym svg *{{fill:currentColor}}
header .sym{{position:absolute;top:16mm;right:16mm;width:30mm;color:#ECE9E2}}
footer{{position:relative}} footer .sym{{position:absolute;right:16mm;top:14mm;width:22mm;color:#E3FF01}}
.sym svg{{width:100%}}
header svg{{height:13mm;width:auto;display:block;margin-bottom:14mm}} header svg *{{fill:#ECE9E2}}
h1{{font-size:64px;line-height:.95;margin:0;font-weight:800;letter-spacing:-.02em}}
header p{{margin:6mm 0 0;font-size:17px;opacity:.8}} .intro{{font-size:21px;font-weight:400;opacity:1}}
main{{padding:4mm 16mm 6mm}}
section{{display:grid;grid-template-columns:34mm 1fr;gap:8mm;padding:11mm 0;border-bottom:1px solid #CFCBC2}}
.lbl{{margin:0;padding-top:3mm;border-top:3px solid #1C1B1B;font-size:11px;font-weight:600;letter-spacing:.16em;color:#6E6B66;line-height:1.7}}
.lbl b{{font-size:13px;color:#1C1B1B;letter-spacing:.1em;text-transform:uppercase}}
h2{{margin:0;font-size:34px;line-height:1.05;font-weight:700;letter-spacing:-.01em}}
h3{{margin:8mm 0 0;font-size:20px;font-weight:700}}
.tx{{margin:2mm 0 4mm;color:#6E6B66}}
.row{{display:flex;justify-content:space-between;gap:6mm;padding:2.6mm 0;border-bottom:1px solid #CFCBC2;font-size:16px;break-inside:avoid}}
.row b{{font-weight:600}} .row small{{display:block;font-weight:300;color:#6E6B66;font-size:12.5px}}
.row span{{white-space:nowrap;font-weight:600}} .row i{{font-style:normal;font-weight:300;color:#6E6B66;font-size:12.5px}}
.g{{display:grid;grid-template-columns:2fr 1fr 1fr 1fr;gap:3mm;padding:2.4mm 0;border-bottom:1px solid #CFCBC2;font-size:15px}}
.g span{{text-align:right;font-weight:600;white-space:nowrap}} .sz .g span{{font-size:13px}} .sz .g small{{display:block;font-weight:300;color:#6E6B66;font-size:11px}} .g b{{font-weight:600}} .g.h span{{font-size:11px;letter-spacing:.12em;color:#6E6B66}}
footer{{background:#1C1B1B;color:#ECE9E2;padding:14mm 16mm}}
footer h2{{font-size:40px}} footer h2 em{{font-style:normal;color:#E3FF01}}
footer .c{{display:grid;grid-template-columns:1fr 1fr;gap:2mm 8mm;margin-top:8mm;font-size:17px;font-weight:600}}
footer .m{{margin:8mm 0 0;font-size:14px;opacity:.75;max-width:150mm}} footer .u{{margin:4mm 0 0;font-size:12px;opacity:.5}}
</style></head><body>
<header>{LOGO}<div class="sym">{SYM}</div><h1>{e(t['title'])}</h1><p>{e(t['sub'])}</p><p class="intro">{e(t['intro'])}</p></header>
<main>{body}</main>
<footer><div class="sym">{SYM}</div><h2>{e(t['see'][:-3])}<em>:))</em></h2>
<div class="c"><span>Chmielna 10A/21B</span><span>+48 698-791-455</span><span>a10darkroom@gmail.com</span><span>@a10_darkroom</span></div>
<p class="m">{e(t['more'])}</p><p class="u">{e(t['upd'])} {d} · a10darkroom.com</p></footer>
<script>document.fonts.ready.then(()=>{{const h=Math.ceil(document.documentElement.scrollHeight);const s=document.createElement('style');s.textContent='@page{{size:210mm '+h+'px;margin:0}}';document.head.append(s);}});</script>
</body></html>"""

for lang in ("en", "pl"):
    src = ROOT / f"offer/offer-{lang}.html"
    src.write_text(build(lang))
    out = ROOT / f"offer/A10_DARKROOM_offer_{lang.upper()}.pdf"
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--no-pdf-header-footer", "--virtual-time-budget=8000",
                    f"--print-to-pdf={out}", src.as_uri()], check=True, capture_output=True)
    print(out)
