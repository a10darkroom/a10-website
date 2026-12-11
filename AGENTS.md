# AGENTS.md — A10DARKROOM.COM (zasady tego repozytorium)

> **Wspólne zasady wszystkich projektów A10 DARKROOM: [`docs/agenci/ZASADY.md`](docs/agenci/ZASADY.md)
> (wzorzec `a10darkroom/standard-agentow`) — obowiązują w całości.** Ten plik opisuje tylko specyfikę strony.

## 1. Czym jest projekt
Strona **a10darkroom.com** — statyczna, bez builda: `index.html` + `assets/` + `data/prices.json`, publikowana przez
GitHub Pages z gałęzi `main` (domena w `CNAME`). Języki: EN (American English, domyślny) i PL. Szczegóły: `README.md`.

## 2. Strefy plików
| Strefa | Pliki |
|---|---|
| Strona | `index.html`, `assets/`, `filmstrip.html` (archiwum), `inspiracje/` |
| Ceny i oferta | `data/prices.json`, `offer/`, `tools/make_offer.py` |
| Zasady agentów | `AGENTS.md`, `CLAUDE.md`, `docs/agenci/ZASADY.md` (nie edytuj tutaj — zmiany we wzorcu) |

## 3. Kontrole przed PR
```
python3 -m json.tool data/prices.json > /dev/null      # poprawny JSON cen
python3 -m http.server 8710                            # podgląd: http://127.0.0.1:8710 (EN i PL)
python3 tools/make_offer.py                            # po zmianie cen: PDF oferty (wymaga Google Chrome)
```

## 4. Dane i publiczność (zaostrzenie ZASADY §7)
- **Repozytorium jest PUBLICZNE** (GitHub Pages) — świadome odstępstwo od zasady „repozytoria firmowe są prywatne”.
  Nie zapisuj tu niczego wewnętrznego: kosztów, cen netto, zysków, marż, danych klientów, ID arkuszy, tokenów,
  ścieżek z komputera właściciela.
- Ceny: źródło prawdy to arkusz „A10 DARKROOM SYSTEM”, zakładka „🛑 CENNIK”. Do `data/prices.json` trafia wyłącznie
  ID, nazwa usługi i cena brutto. Godziny i wejścia w pakietach pochodzą z grafiki IG cennika.
- `_config.yml` wyklucza pliki agentów i narzędzia z publikacji na stronie — dopisuj tam nowe pliki wewnętrzne.

## 5. Wydania (publikacja strony)
- Brak gałęzi `development`: zmiany na gałęzi `agent/<agent>/<opis>` → PR do `main`. **Scalenie do `main` = publikacja
  strony** (ZASADY §8: wydanie dla ludzi — scala właściciel albo agent prowadzący po jego zgodzie w rozmowie).
- Po zmianie cen: `data/prices.json` + `python3 tools/make_offer.py` + PDF-y w `offer/` w tym samym PR.

## 6. Odstępstwa i stałe zgody
- Publiczne repozytorium (§4) i PR-y bezpośrednio do `main` bez `development` (§5).
- Stałych zgód brak.
