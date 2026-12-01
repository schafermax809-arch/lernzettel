# weiter. – Dein Lernraum

Der private Klausurkalender und seine Einrichtung sind in [CALENDAR.md](CALENDAR.md) beschrieben. Termine und Lernseiten-Zuordnungen werden nach der Anmeldung aus Supabase geladen.

Persönliches Portal für zehn vorhandene Lernwebsites in sechs Fächern. Live unter https://schafermax809-arch.github.io/lernzettel/.

## Aktuelle Ansicht (29.11.2026)

Das Cylinder Carousel ersetzt das Bücherregal. Die Seiten liegen auf einem räumlichen Ring mit echten Startseiten-Aufnahmen. Über jeder Vorschau stehen Fach, Klausurnummer und Thema. Die mittlere Vorschau öffnet die Lernseite in einem neuen Tab; Nachbarkarten wählen zunächst die entsprechende Vorschau aus. Alternativ gibt es ein Raster.

Bedienung: ziehen, horizontal wischen, horizontales Trackpad-Scrollen, Vor-/Zurück-Buttons oder Pfeiltasten. Home und End springen zur ersten beziehungsweise letzten Vorschau. Es gibt keine automatische Rotation. Reduzierte Bewegung deaktiviert Übergänge. Suche mit `/` fokussieren, Escape leert sie.

Fachfilter, Suche, Favoriten, die vier zuletzt geöffneten Seiten und gespeicherte Lernkapitel bleiben erhalten. „Direkt ins Thema“ zeigt die echten Kapitelziele. Favoriten, Verlauf und Lernkapitel werden nur in diesem Browser auf der gemeinsamen GitHub-Pages-Origin gespeichert. Andere Geräte oder Browserprofile teilen diesen Stand nicht.

## Klausurnummern

Nummern sind pro Fach fest vergeben und ändern sich durch Filter oder Sortierung nicht:

| Fach | Nr. 1 | Nr. 2 |
| --- | --- | --- |
| Informatik | Webdesign & Algorithmen | PHP & Programmabläufe |
| Mathe | Statistik & Binomialverteilung | Normalverteilung & Intervalle |
| VWL | Inflation & Geldpolitik | Geldpolitik verstehen |
| BRC | Beschaffung & Lager | Kostenrechnung & Kalkulation |

Biologie hat derzeit nur eine Lernseite. Weitere Klausuren erhalten die nächste freie Nummer desselben Fachs.

## Dateien und Erweiterung

Statische Website ohne Build-Schritt. Im Ordner einen HTTP-Server starten, z. B. `python -m http.server 4174`.

- `index.html`: Einstieg, Filter, Karussell und Linkliste ohne JavaScript.
- `sites.js`: Seitenkatalog, feste Klausurnummern und Themen.
- `portal.js`: Karussell, Raster, Suche, Favoriten und Verlauf.
- `carousel.css`: Gestaltung und responsive Darstellung in Nachtblau, Elfenbein und Gold.
- `previews/`: echte Website-Aufnahmen vom 29.11.2026, mit unveränderten Seiteninhalten.
- `library.js`: geteilter Kapitelkatalog und die vorhandene Merkhilfe für Lernseiten. Diese Datei ist auch direkt in den Lernwebsites eingebunden.
- `fonts/`: selbst gehostete Syne und Instrument Sans mit OFL-Lizenzen.

Neue Seite in `LEARNING_SITES` ergänzen, eine feste Klausurnummer in der `exams`-Zuordnung setzen, `bookTitle` als Thema pflegen und eine passende Aufnahme unter `previews/<id>.jpg` ablegen. Neue Kapitel in `library.js`, neue Fächer gegebenenfalls in `portal.js` ergänzen. Die Anzahl im Einführungstext und die Linkliste ohne JavaScript aktualisieren.

Bestehende Kapitel-Hash-Routen und BRC-Kurskontexte bleiben erhalten. Die Datei `library.js` selbst wurde für das Karussell nicht verändert.

Die bisherigen Regaldateien bleiben als historische Quelle im Repository und werden vom neuen Einstieg nicht geladen. Den alten Stand erhält man außerdem aus dem Git-Verlauf.

## Veröffentlichung

Das vorhandene öffentliche Repository `schafermax809-arch/lernzettel` verwendet GitHub Pages mit `main` und `/ (root)`. Alle Dateien einschließlich `previews/`, `fonts/` und `.nojekyll` gehören zur Veröffentlichung. Bestehende Lernseiten behalten ihre Adressen.
