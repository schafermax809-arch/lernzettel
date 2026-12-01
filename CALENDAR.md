# Gemeinsamer Klausurkalender

`kalender.html` ergänzt das bestehende Lernportal um ein Wochenraster mit Uhrzeiten wie bei Untis. Gelbe Klausurblöcke werden nach Beginn und Dauer positioniert; überlappende Termine stehen nebeneinander. Die Standardwoche zeigt Montag bis Freitag und bei Wochenendklausuren zusätzlich Samstag und Sonntag. Kalenderwochen, Datumsauswahl sowie Monats- und Listenansicht erleichtern die Navigation. Auf schmalen Bildschirmen lässt sich das Wochenraster seitlich scrollen.

Eine Klausur kann einer Lernseite und dem Status „vorhanden“, „in Arbeit“ oder „fehlt“ zugeordnet werden. Automatische Vorschläge müssen vor der Übernahme bestätigt werden.

Auf der Startseite steht derselbe Kalender direkt unter dem Karussell. `kalender.html?embed=1` blendet im eingebetteten Kalender den eigenen Seitenkopf und Fußbereich aus. `calendar-embed.js` passt die Höhe an den Inhalt an und akzeptiert Größenmeldungen ausschließlich vom Kalenderfenster derselben Origin. Die normale Kalenderseite bleibt über „Kalender öffnen“ erreichbar.

Alle Besucher sehen denselben Kalender ohne Anmeldung. Die Termine stehen nicht als Dateien im Repository; die Seite lädt eine öffentliche Leseprojektion aus Supabase. Nur das bestätigte Betreiberkonto kann Lernseiten zuordnen oder einen Untis-Abruf auslösen. Der Untis-Zugang bleibt ausschließlich in den Supabase Function Secrets.

Die parameterlose RPC `weiter_public_calendar()` veröffentlicht Datum, Uhrzeit, Fach, Raum, einen allgemeinen Klausurtitel und passende Lernseiten. Interne Quellen-IDs werden durch öffentliche IDs ersetzt; Kontodaten, rohe Untis-Titel, Zugangsdaten und interne Fehlermeldungen bleiben privat. Die zugrunde liegenden Tabellen erlauben weiterhin keinen anonymen Zugriff. Auch angemeldete fremde Konten erhalten keine Schreibrechte.

## Dateien

- `calendar-app.js`, `calendar-model.mjs`, `calendar.css`, `timetable.css`: Oberfläche, zeitgenaues Wochenraster und Zuordnung der Lernseiten.
- `calendar-config.js`: Projekt-URL und öffentlicher Publishable-Schlüssel. Hier dürfen keine geheimen Schlüssel stehen.
- `supabase/migrations/202612010001_calendar.sql`: Tabellen, Zugriffsregeln und ausschließlich serverseitig aufrufbare Synchronisierungsfunktionen.
- `supabase/migrations/202612010002_public_calendar.sql`: öffentliche Leseprojektion ohne Kontoinformationen oder Schreibzugriff.
- `supabase/functions/_shared/`: getesteter Untis-Client und Kalenderdienst.
- `supabase/functions/weiter-untis/index.ts`: erzeugte Edge Function für angemeldete Benutzer.
- `supabase/functions/weiter-untis-cron/index.ts`: getrennte interne Abruffunktion; sie verlangt den geheimen Cron-Token und gibt keine Kalenderdaten zurück.
- `supabase/setup-calendar.sql`: Einrichtungsvorlage für Eigentümer und automatischen Abruf.

## Lokal prüfen

Node.js 24 und pnpm verwenden:

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm test
pnpm run build:edge
pnpm start
```

Der Server ist ausschließlich unter `http://127.0.0.1:49382/` erreichbar. Die normale Kalenderseite verwendet den konfigurierten Supabase-Dienst. `kalender.html?preview=1` ist eine lokale Vorschau; sie funktioniert nur mit dem außerhalb dieses Repositorys gespeicherten privaten Testcache. Dieser Cache gehört nicht in GitHub. Änderungen an Zuordnungen in dieser Vorschau bleiben nur im Arbeitsspeicher.

## Supabase einrichten

1. Ein eigenes Supabase-Projekt verwenden. Die Migration vor dem Ausführen prüfen. Die neue Datenbank benötigt `pgcrypto`, `pg_cron`, `pg_net` und Supabase Vault.
2. Lokal die ignorierte Datei `private/setup-config.json` mit `email`, `url` und `publicKey` anlegen. `publicKey` muss der öffentliche **Publishable key** desselben Projekts sein. Das Vorbereitungsskript lehnt geheime Schlüssel ab.
3. `node scripts/prepare-setup.mjs` ausführen. Dies erzeugt `private/setup.sql` und ergänzt die öffentliche `calendar-config.js`. `private/setup.sql` enthält die persönliche E-Mail-Adresse und wird nicht veröffentlicht.
4. Das erzeugte SQL im SQL Editor des eigenen Projekts ausführen. Der geheime Cron-Token wird innerhalb der Datenbank erzeugt und in Vault abgelegt. Die Ausgabe enthält nur Name, Zeitplan und Aktivierung des Jobs.
5. Die erzeugten Dateien als Edge Functions **weiter-untis** und **weiter-untis-cron** bereitstellen. Für **weiter-untis** bleibt die JWT-Prüfung aktiviert (`verify_jwt=true`); zusätzlich prüft der Handler die bestätigte Identität und Eigentümerfreigabe. Die getrennte Cron-Funktion verwendet `verify_jwt=false`, damit der interne Webhook mit modernen Schlüsseln erreichbar ist. Ihr Handler akzeptiert ausschließlich den zufälligen 256-Bit-Token mit serverseitig geprüftem Hash und die Aktion `sync`. Er gibt keine Klausurtermine zurück. Ohne diesen Token bleibt sie gesperrt.
6. Im Supabase-Dashboard unter Edge Functions → Secrets selbst `UNTIS_USERNAME` und `UNTIS_PASSWORD` eintragen. Diese Werte gehören weder in die Website noch in SQL, GitHub oder Chatnachrichten. Die Supabase-Service-Zugangsdaten bezieht die Function aus ihrer serverseitigen Umgebung.
7. Unter Authentication → URL Configuration die Adresse der Kalenderseite als Site URL und zulässige Weiterleitung setzen. Für dieses Portal: `https://schafermax809-arch.github.io/lernzettel/kalender.html`. Zum lokalen Prüfen außerdem `http://127.0.0.1:49382/kalender.html` zulassen.
8. Ein vorhandenes bestätigtes Betreiberkonto mit der in Schritt 2 angegebenen E-Mail-Adresse beibehalten; bei einer neuen Einrichtung in Authentication → Users ein bestätigtes Konto anlegen. Das Kalender-Passwort selbst festlegen. Auf der Kalenderseite unter „Verwalten“ anmelden und „Untis aktualisieren“ wählen. Besucher benötigen kein Konto.
9. Erst nach erfolgreichem Cloud-Test die geprüften öffentlichen Änderungen über GitHub Pages veröffentlichen. Keine Dateien aus `private/`, keine Testdaten und keine Untis-Zugangsdaten übernehmen.

## Abruf und Datenumfang

Der Dienst liest nur die als `EXAM` gekennzeichneten Einträge des eigenen Schülerstundenplans der BBS Buxtehude. Zusammenhängende Aufsichtsblöcke werden zu einer Klausur zusammengefasst. Personenlisten und Sitzungstokens werden nicht gespeichert. Die inoffizielle WebUntis-Schnittstelle kann sich ändern.

Beim ersten Abruf wird ab dem 1. August des Schuljahres bis sechs Wochen in die Zukunft gelesen. Spätere Abrufe aktualisieren die vergangenen zwei und kommenden sechs Wochen; ältere Klausuren bleiben als Archiv erhalten. Stornierungen werden auf lesbaren Tagen übernommen. Nicht freigegebene Tage und fehlgeschlagene Abrufe überschreiben keine vorhandenen Termine.

Der Cron-Job läuft alle zwei Stunden zur Minute 17 in UTC. Er beginnt erst nach der ersten Anmeldung des bestätigten Eigentümers. Parallele oder unmittelbar wiederholte Abrufe werden gebremst. Bei einem pausierten Projekt erfolgt keine automatische Aktualisierung.

Die Einrichtung verwendet moderne Publishable-/Secret-Schlüssel; sie hängt nicht von den für Anfang 2027 abgekündigten Legacy-API-Schlüsseln ab. Grundlage: [Supabase-Migrationsanleitung](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys) und [Authentifizierung von Edge Functions](https://supabase.com/docs/guides/functions/auth). Der interne Token berechtigt nur zum Abruf dieses Kalenders und ist kein allgemeiner Supabase-Administratorschlüssel.

## Validierung

Die Node-Tests prüfen ISO-Kalenderwochen über Jahresgrenzen, Position und Dauer der Wochenblöcke, Überlappungen, Wochenendtermine, Zeiträume, ISO-Uhrzeiten, Zusammenfassung von Klausurblöcken, eigene Schülerressource, Abmeldung bei Fehlern, Zugriffsprüfung und Erhalt des letzten Stands. Die Datenbanktests führen beide tatsächlichen Migrationen zweimal in PGlite/PostgreSQL aus. Sie prüfen öffentliche Leserechte, Abgleich der Lernseiten, Ausschluss fremder Daten und den Schutz vor anonymen Schreib- oder Synchronisierungsaufrufen. PGlite ersetzt lediglich den SHA-256-Einstieg von `pgcrypto`; Cron, Vault und der tatsächliche Cloud-Abruf benötigen zusätzlich einen Test im Supabase-Projekt.
