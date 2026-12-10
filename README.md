# A10DARKROOM.COM — wersja testowa

Strona A10 DARKROOM w układzie **A · FILM STRIP** (wybrany 2026-12-10). Statyczna: `index.html` + `assets/` (logo z księgi znaku v3), bez builda.

- Języki: EN (American English, domyślny) i PL — przełącznik w nagłówku, wybór zapamiętany w przeglądarce.
- Zakładki: PRICELIST (DEV / SCAN / PRINT), COMMUNITY, BUNDLES, STORE, RENTAL, OTHERS, INFO. Każda zakładka to osobny widok, który kończy się stopką (adresy `#dev`, `#scan`, `#print`, `#community`, …).
- Kolory i typografia: #181717 / #FFFFFF / #E3FF01, Outfit (Google Fonts). BD Orange VF nie jest użyty (brak licencji webowej).
- Ceny: z cennika IG z 6.12.2026 (`0_Wrzutki_IG/PRICELIST_NEW/261206_A10_CENNIK_WRZUTKA_IG`), dane w tablicy `D` w `index.html`.
- Treści zastępcze (do uzupełnienia): COMMUNITY (zapis do newslettera niepodłączony), STORE (produkty i ceny).

Podgląd lokalny: `python3 -m http.server 8710` w tym folderze, potem http://127.0.0.1:8710
