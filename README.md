# A10DARKROOM.COM

Strona A10 DARKROOM. Statyczna, bez builda: `index.html` + `assets/` + `data/prices.json`.

- `index.html` — aktualna wersja: układ PAPIER (wybrany 2026-12-10): złamana biel, czarne wypełnienia, znaczniki sekcji w stylu brzegu kliszy (▸ 06A OTHERS).
- `filmstrip.html` — pierwsza wersja (FILM STRIP), archiwum.
- `inspiracje/` — zestawienie stron-inspiracji.
- Języki: EN (American English, domyślny) i PL.

## Ceny
Źródło prawdy: arkusz Google **A10 DARKROOM SYSTEM**, zakładka **🛑 CENNIK**. Do `data/prices.json` kopiujemy wyłącznie ID, nazwę usługi i cenę brutto — **nigdy kosztów, cen netto, zysków ani marż**. Godziny i wejścia w pakietach (bundles) nie są w arkuszu — pochodzą z grafiki IG.
Aktualizacja: Claude czyta zakładkę przez Google Sheets i podmienia `data/prices.json`, potem push na `main`.

Wersja DEV (gałąź `development`): **https://a10darkroom.com/dev/** — publikuje ją workflow `.github/workflows/strona.yml` razem ze stroną główną (`main`).

Podgląd lokalny: `python3 -m http.server 8710` w tym folderze → http://127.0.0.1:8710

## Oferta PDF
`offer/A10_DARKROOM_offer_EN.pdf` i `_PL.pdf` — jedna ciągła strona (bez podziału na kartki), generowana z `data/prices.json`:
`python3 tools/make_offer.py` (wymaga Google Chrome). Po każdej zmianie cen: zaktualizuj `data/prices.json`, uruchom skrypt, commit.

## Agenci AI
Zasady pracy agentów: `AGENTS.md` (ta strona) i `docs/agenci/ZASADY.md` (wspólne dla wszystkich projektów A10). Pliki te nie są publikowane na stronie (`_config.yml`).
