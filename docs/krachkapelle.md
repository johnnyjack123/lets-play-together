# KRACHKAPELLE: Spezifikation

Stand: Version 2.4.0. Dieses Dokument beschreibt, was der Code heute tut. Die Bedienung ist im [Menüplan](krachkapelle-menue.md) begründet. Ideen und bekannte Lücken stehen getrennt am Ende.

## 1. Worum es geht

Alle Spieler sind zusammen eine Band. Sie bauen an gemeinsamen **Teilen: je ein Takt mit 16 Schritten und eine Akkordfolge**, reihen sie zu einem Song, spielen live Geräusche dazu und erfüllen Wünsche des Publikums. Erfüllte Wünsche bringen Fans, Fans bringen größere Bühnen. Es gibt kein Ende, keine Bots und keine Wertung einzelner Spieler.

Leitlinien, an denen sich Änderungen messen sollten:

- Kooperativ und albern. Niemand kann verlieren, das Publikum kann höchstens buhen.
- Handy zuerst: Hochformat, ein Daumen, große Flächen. PC geht auch.
- Zufällige Eingaben sollen trotzdem nach Musik klingen (Akkorde und Pentatonik statt freier Töne).
- Alle hören denselben Beat zur selben Zeit.

## 2. Dateien

| Datei | Inhalt |
|---|---|
| `src/band-game.js` | Klasse `BandGame`: Spiellogik auf dem Server, ohne Netz und ohne Ton |
| `src/band-tools.js` | Funktion `bandTools()`: Stile, Akkorde, Zufall, Kurven und die Frage, was an welchem Schritt spielt. Server und Browser benutzen dieselbe Datei |
| `src/band-grips.js` | Funktion `bandGrips(tools)`: Griffe für Ukulele, Bariton-Ukulele und Gitarre und ihre Bilder. Nur im Browser benutzt, auch von der Akkordanzeige im PLATTENBAU (`src/deck-chords.js`). Neues Instrument: Eintrag in `INSTRUMENTS` und eine Quelle für Griffe in `gripOf` |
| `src/band-sound.js` | Funktion `createBand(audio, out, tools)`: Synthesizer, live und für die WAV-Datei |
| `src/band-client.js` | Funktion `runBand(createKit, createBand, tools)`: Menüs, Raster, Soundboard, Bühne |
| `src/band-page.js` | HTML und CSS der Seite, baut auf `gamePage` aus `src/shell.js` auf |
| `src/band-changes.js` | Changelog, Seite `/kapelle/neues`. **Jede neue Version bekommt oben einen Eintrag** |
| `src/roster.js` | Basisklasse `Roster`: Spieler, Farben, Namen, Punkte |
| `src/kit.js` | `createKit`: Verbindung, Beitritt, Banner, Feed, Audio-Grundlage |
| `test/band.test.js` | Test der Serverlogik |
| `server.js` | Räume, Zugriffsschutz, Takt, Speichern. Der Raumname des Spiels ist `kapelle` |

### Regeln, die man leicht verletzt

- **`runBand`, `createBand` und `bandTools` werden als Quelltext an den Browser geschickt** (`Function.toString()`). Diese Funktionen dürfen nichts von außerhalb benutzen, auch keine Konstanten aus dem Modul. Gemeinsame Daten kommen als Parameter hinein, siehe `routes` in `server.js`.
- Die einzige Abhängigkeit des Projekts ist `better-auth`. Kein Build-Schritt, keine Audiodateien: Alle Klänge werden mit der Web Audio API erzeugt.
- Codestil: Kommentare und JSDoc auf Englisch, JSDoc mit Typen für jeden Export und jedes öffentliche Klassenmitglied, immer geschweifte Klammern. Texte im Spiel sind deutsch.
- Der Server vertraut keiner Nachricht. Jedes Feld wird geprüft, Ungültiges wird stumm ignoriert.

## 3. Einbettung

- Gespielt wird nur in Lobbys. Adresse: `/kapelle?lobby=CODE`, WebSocket-Pfad: `/kapelle~CODE`. Anmeldung und Freundschaft prüft `server.js`, das Spiel weiß davon nichts.
- Pro Lobby gibt es einen Raum, höchstens 16 Spieler (Grenze in `Roster`).
- Der Gastgeber kann mehrere benannte Spielstände haben. Jeder Raum bekommt beim Öffnen die Daten eines Spielstands im Konstruktor.
- `server.js` ruft `step(1/60)` 60-mal pro Sekunde auf und verschickt etwa 30-mal pro Sekunde `snapshot()`. Ohne Spieler tut `step` nichts.
- Gespeichert wird alle 5 Sekunden, wenn `changed` gesetzt ist, außerdem beim Beenden.

## 4. Datenmodell auf dem Server

| Feld | Bedeutung |
|---|---|
| `parts` | 1 bis 8 Teile `{id, prog, bars, tracks}`. `id` ist ein Buchstabe A bis H. `prog` sind 1 bis 8 Akkorde `{d, q}`: Halbtöne über der Tonart und Index in `QUALITIES`. `bars` sind Takte je Akkord, 1 oder 2 |
| `tracks` in einem Teil | Objekt mit `beat`, `bass`, `keys`, `lead`, `zoo`. Jede Spur ist ein Array mit 16 Bitmasken von 0 bis 255. Bit `r` = Zeile `r`, Zeile 0 ist unten |
| `active` | Buchstabe des Teils, an dem alle arbeiten. `current` ist der Teil, `tracks` dessen Spuren |
| `order` | Der Song als Liste von Buchstaben, höchstens 16 |
| `now`, `before` | Was ab welchem Schritt spielt und was davor: `{at, song, part}`. Neues beginnt immer am Taktanfang |
| `key`, `mode` | Tonart 0 bis 11 ab C, 0 = Dur, 1 = Moll. Gilt für alle Teile |
| `sound`, `style`, `own` | Klang mit allen Reglern, Index des Stils (eigene folgen auf die fünf eingebauten, -1 = gewürfelt), eigene Stile |
| `muted`, `solo`, `safe` | `Set` der stummen, der allein spielenden und der vor 🎲 Alles geschützten Spuren |
| `volume`, `speed` | Je Spur: Lautstärke 0 bis 1 (0,8 ist normal) und Tempo 0,5 / 1 / 2 |
| `fans` | Zahl der Fans, nie negativ |
| `hype` | 0 bis 1, füllt den DROP |
| `drop` | `null` oder `{start}`: Schritt, an dem der Drop beginnt |
| `dropVotes`, `dropVoteAt` | Wer für den Drop gestimmt hat und seit wann |
| `wish`, `wishPause`, `lastWish` | Aktueller Wunsch, Pause bis zum nächsten in Sekunden, letzter Wunsch |
| `events` | Ereignisse für die nächste Übertragung |
| `fresh`, `whole` | Noten haben sich geändert und müssen mit; `whole` = alle Teile statt nur des offenen |
| `dirty` | `info()` hat sich geändert |
| `changed` | Es gibt etwas zu speichern |

Je Spieler zusätzlich zu `Roster`: `hornAt` (letzte Tröte), `placed` (gesetzte Töne seit dem letzten Wunsch), `padBudget` (Guthaben fürs Soundboard), `track` (offene Seite), `doing` (letzte Aktion), `undo` (höchstens 30 eigene Änderungen).

**Rückgängig:** `remember` legt einen Eintrag an oder hängt sich an den letzten, wenn dieselbe Sache innerhalb von 1,5 Sekunden weiter geändert wird. Bei Noten merkt sich `write` die geänderten Bits. `undo` dreht nur diese zurück, Töne der anderen bleiben stehen. Alles andere stellt die Funktion `back` wieder her.

**Gespeichert werden** Teile, Song, Tonart, Klang, eigene Stile, Lautstärken, Spurtempo, Schutz und Fans. Stummschaltung, Solo, Hype, Wunsch und Drop beginnen nach einem Neustart neu. Der Konstruktor muss mit kaputten Daten zurechtkommen. Spielstände von vor 2.4.0 (nur `tracks`, `fans`, `style`) werden zu Teil A mit den Akkorden, die der Stil damals hatte. Ein neuer Spielstand startet mit einem einfachen Beat, 0 Fans und Stil 0.

## 5. Uhr und Takt

Der Server schickt keinen Ton und keine Taktschläge, sondern nur die Uhr. Jeder Browser berechnet daraus die Position und erzeugt den Klang selbst.

```
Position in Schritten = origin.step + (Serverzeit - origin.at) / 60000 * sound.bpm * 4
Schrittlänge in ms    = 15000 / bpm
```

- Beim Stilwechsel wird `origin` auf die aktuelle Position gesetzt. So springt der Beat beim Tempowechsel nicht (im Test geprüft).
- **Uhrabgleich:** Der Client schickt alle 400 ms `{t:'i', n: performance.now()}`. Der Server hängt an die nächste Übertragung `ack: [n, Wartezeit auf dem Server, Netzlaufzeit]`. Daraus folgt der Umlauf, und `offset = message.at + Umlauf / 2 - jetzt`. Übernommen wird die Messung mit dem kürzesten Umlauf; nach 15 Sekunden verfällt sie, weil Uhren auseinanderlaufen.
- **Vorausplanung:** Alle 25 ms plant der Client die Schritte der nächsten 130 ms mit exakter Audiozeit. Die Ausgabelatenz des Geräts (`outputLatency`, höchstens 100 ms) wird abgezogen. Schritte, die mehr als 40 ms zu spät wären, entfallen.
- Ist die Planung zu weit weg (zum Beispiel nach Schlafmodus), springt sie auf die aktuelle Position, statt alles nachzuholen.
- **Swing:** Ungerade Schritte werden um den Swing-Anteil des Stils verzögert.

## 6. Instrumente

Im Raster steht die Zeit nach rechts, die Tonhöhe nach oben.

| Spur | Zeilen 0 bis 7 (unten nach oben) |
|---|---|
| `beat` | Bumm, Tschak, Klatsch, Hi-Hat, Offen, Tom, Glocke, Rassel |
| `bass` | Töne des aktuellen Akkords, Grundton zwischen E1 und Eb2 (`rootHz`) |
| `keys` | Töne des aktuellen Akkords, zwei Oktaven höher, mit Echo und Hall |
| `lead` | Pentatonik der Tonart, passend zu Dur oder Moll, drei Oktaven über dem Bass, mit Echo und Hall |
| `zoo` | Katze, Hund, Kuh, Ente, Rülpser, Kuckuck, Frosch, Pups |

`bass` und `keys` folgen der Akkordfolge des Teils: Zeile `r` spielt den Ton `r % n` des Akkords, `floor(r / n)` Oktaven höher. `n` ist 3, bei Akkorden mit 7 sind es 4.

### Stile und Klang

Alles steht in `STYLES` in `band-tools.js`: Tempo, Swing, Beat-Klang (weich, normal, Chip), Wellen für Bass, Tasten und Melodie, Filter, Echo, Hall und die Regeln für 🎲 Neu beim Beat (`hat`, `clap`, `open`, `tom`, `kick`). Grenzen der Regler stehen in `RANGES`. Die Lautstärke je Welle steht in `LEVELS` in `band-sound.js`, sie ist nach Messung ausgeglichen.

### Kurven

`fromCurve` macht aus Einstellungen ein Muster: Die Welle bestimmt die Höhe, ein euklidischer Rhythmus die Schritte, die Hüllkurve wahlweise Ausschlag oder Dichte. Die Einstellungen gehören dem Spieler und werden nicht übertragen, nur das fertige Muster (`fill`).

### Soundboard

Zwölf Geräusche, Reihenfolge fest: Tröte, Applaus, Bumm, Sirene, Laser, Scratch, Ba-dum-tss, Gelächter, Hupe, Klirr, Huuu, Power-up.

- Der eigene Klang startet sofort im Browser, die anderen hören ihn über das Ereignis `pad`.
- Guthaben auf dem Server: höchstens 10 auf einmal, 8 pro Sekunde kommen nach. Alles darüber wird verworfen.
- Jedes Geräusch gibt 0,004 Hype und lässt ein Emoji über die Bühne fliegen.

### Zufall (Würfel)

`invent(track, sound, random)` erzeugt eine Spur mit musikalischen Regeln. Beim Beat gelten die Regeln des Klangs. Sonst: ein Motiv von 8 Schritten, das wiederholt und beim zweiten Mal leicht ausgedünnt wird. Der Bass bleibt nah am Grundton, `keys` bekommt Dreiklänge. `more`, `fewer`, `vary` und `shift` ändern ein vorhandenes Muster, `randomChords` wählt Akkorde, die gut aufeinander folgen.

## 7. Wünsche

Es ist immer höchstens ein Wunsch offen. Nach Beitritt dauert es 6 Sekunden bis zum ersten, danach je 5 Sekunden Pause.

- **Schwierigkeit** (`difficulty`, 0 bis 3, stellt der Gastgeber in der Lobby ein): Zeit × 1,6 / 1 / 0,75 / 0,55, Fans je Wunsch × 0,8 / 1 / 1,3 / 1,7, Verlust 0 / 3 / 5 / 8 %. Die Zahlen hier gelten für Normal.
- **Raster-Wünsche** (50 Sekunden): Die Bedingung muss 2,5 Sekunden am Stück erfüllt sein, damit man sie auch hört. Stumme Spuren zählen nicht.
- **Live-Wünsche** (`live: true`, 35 Sekunden): zählen Aktionen seit Beginn des Wunsches und gelten praktisch sofort.
- Ein Raster-Wunsch, der schon erfüllt ist, und der zuletzt gestellte werden nicht ausgewählt.
- **Erfüllt:** 12 bis 20 % des Abstands zur nächsten Bühne als Fans (schneller = mehr), mindestens 1, dazu 0,28 Hype.
- **Abgelaufen:** 3 % der Fans gehen, aber nie unter die Schwelle der aktuellen Bühne.

- **Im Song-Modus** pausieren die Wünsche. Das Publikum hört zu, und ein Song aus mindestens zwei verschiedenen Teilen steigert langsam den Hype.

Die Liste mit derzeit 31 Wünschen steht in `WISHES`. Ein Eintrag hat `text`, `check(game, wish)` und wahlweise `live`. Geprüft wird, was gerade zu hören ist (`heard()`). Hilfsfunktionen für Bedingungen: `live(track)`, `has(track, step, row)`, `count(track, row)`, `notes(track)`, `total()`, `climbs(1 oder -1)`.

## 8. Hype, Drop und Bühnen

- Hype steigt durch Wünsche und Geräusche und fällt um 0,002 pro Sekunde, solange er nicht voll ist.
- Bei vollem Hype erscheint DROP!. **Mehr als die Hälfte** muss innerhalb von 6 Sekunden drücken, sonst verfallen die Stimmen.
- Der Drop beginnt am nächsten Taktanfang: 1 Takt Spannung (`rise`: nur Rauschen, Sirene und Trommelwirbel), dann 4 Takte Eskalation (`bang`: zusätzliche Bass-Drum, Bass und Hi-Hat, Lichtshow).
- Belohnung: 35 % des Abstands zur nächsten Bühne. Hype fällt auf 0,15.

| Bühne | Name | Fans ab |
|---|---|---|
| 0 | Garage | 0 |
| 1 | Kindergeburtstag | 25 |
| 2 | Dorfkneipe | 80 |
| 3 | Hochzeit | 200 |
| 4 | Kellerclub | 450 |
| 5 | Stadion | 1000 |
| 6 | Festival | 2200 |
| 7 | Auf dem Mond | 5000 |

Schwellen stehen im Server (`VENUES`), Namen und Farben im Client (`VENUES`). Auch hier müssen Länge und Reihenfolge übereinstimmen. Auf der letzten Bühne zählt als Abstand 5000.

## 9. Netzwerkprotokoll

JSON über WebSocket. Ersatzweise Server-Sent Events und POST, das erledigt `kit.js`.

### Browser an Server

| Nachricht | Felder | Wirkung |
|---|---|---|
| `join` | `name` | Beitritt (allgemein, in `server.js`) |
| `i` | `x`, `y`, `n` | Nur für den Uhrabgleich, `x` und `y` sind 0 |
| `cell` | `part`, `track`, `s` 0–15, `r` 0–7, `on` | Ton setzen (`on === true`) oder löschen |
| `fill` | `part`, `track`, `steps` (16 Masken), `how` | Ganzes Muster ersetzen. `how`: `curve`, `vary`, `more`, `fewer`, `shift`, `draw` |
| `clear`, `dice` | `track` | Spur leeren oder neu würfeln |
| `all` | | Alle ungeschützten Spuren und die Akkorde des Teils würfeln |
| `undo` | | Letzte eigene Änderung zurücknehmen |
| `mute`, `solo`, `safe` | `track` | Umschalten. `solo` ohne `track` beendet alle Solos |
| `volume`, `speed` | `track`, `v` | Lautstärke, Spurtempo |
| `chords` | `part`, `prog`, `bars` | Akkordfolge ersetzen |
| `key`, `mode` | `v` | Tonart, Dur/Moll (übersetzt die Akkorde aller Teile) |
| `style` | `n` | Stil wählen, ohne `n` der nächste |
| `restyle` | | Klang würfeln |
| `sound` | `key`, `v` | Ein Regler oder eine Klangfarbe |
| `kick` | `s` | Schritt in der Beat-Regel „Bumm“ umschalten |
| `keep`, `forget` | `name` / `n` | Eigenen Stil speichern oder löschen |
| `part` | `id` | Teil für alle öffnen |
| `copy`, `remove` | – / `id` | Teil kopieren und öffnen, Teil löschen |
| `order` | `add` (Buchstabe) oder `cut` (Stelle) | Song verlängern oder kürzen |
| `song` | `on` | Ganzen Song oder nur den offenen Teil spielen |
| `track` | `track`, auch `chords`, `sound`, `mix`, `song`, `pads` | Offene Seite, nur für die Anzeige auf der Bühne |
| `pad` | `n` 0–11 | Geräusch |
| `drop` | | Stimme für den Drop, nur bei vollem Hype |

`cell` sendet bewusst den Zielzustand und kein Umschalten. So heben sich gleichzeitige Eingaben zweier Spieler nicht gegenseitig auf. `cell`, `fill` und `chords` nennen den Teil: Hat inzwischen jemand einen anderen geöffnet, verfällt die Eingabe, statt im falschen Teil zu landen.

### Server an Browser

| Nachricht | Wann | Inhalt |
|---|---|---|
| `info` | bei Beitritt und wenn `dirty` | Alles aus Abschnitt 4 außer den Noten, dazu `votes` und `players` mit `id`, `name`, `color`, `track`, `undo` (was ↶ zurücknähme) |
| `song` | für neue oder abgehängte Clients | `patterns`: Noten aller Teile nach Buchstabe (aus `sync()`) |
| `s` | etwa 30-mal pro Sekunde | `at` Serverzeit, `hype`, `fans`, `venue`, `from`, `next`, `wish` `[Text, Restzeit, Gesamtzeit, Haltefortschritt]` oder `null`, `busy` Spieler mit Aktion in den letzten 350 ms, `e` Ereignisse, `patterns` nur nach Änderungen (alle Teile, wenn `whole`), `ack` |

Ereignisse in `e`: `['pad', Spieler, n]`, `['did', Spieler, Text]` (für den Verlauf), `['wish', neueFans]`, `['boo', verloreneFans]`, `['venue', Bühne]`, `['drop']`.

Eingaben im Raster zeigt der Client sofort an und hält sie 500 ms lang gegen ältere Serverstände (`pending` für einzelne Töne, `filled` für ganze Muster).

## 10. Oberfläche

Aufbau, Seiten, Wörter und Zustände stehen im [Menüplan](krachkapelle-menue.md). Technisch wichtig:

- **Bühne und Raster** sind ein Canvas (`#stage`). Das Raster liegt unter dem leeren Feld `#pad`, `layout()` übernimmt dessen Maße.
- **Alles andere** sind normale Elemente in `#desk`, angeordnet mit CSS Grid. Drei Anordnungen: Hochformat, ab 1100 px Breite mit festem Mischer, unter 520 px Höhe mit Navigation links.
- **Menüs** entstehen einmal beim Laden aus `button`, `choice` und `fader`. Jedes Element meldet mit `refresh` eine Funktion an, die es an den Serverstand angleicht. `render()` ruft alle auf.
- Regler senden höchstens etwa 14-mal pro Sekunde (`soon`), der letzte Wert kommt immer an.
- Ist das Raster schmaler als 560 px, zeigt es 8 Schritte, umschaltbar mit „1–8 / 9–16“. Bei offener Kurve immer 16.
- Tippen setzt oder löscht, Ziehen malt weiter mit demselben Zustand. Mehrere Finger gehen. Die rechte Maustaste löscht 3 × 3 Felder.
- Tasten: A S D F G Instrumente, H J K L Seiten, N neu, B variieren, + und −, X Kurve, M stumm, ← →, Entf leeren, Z rückgängig, 1 bis 0 Geräusche. C und V gehören dem Chat. Neue Tasten in `SHORTCUTS` eintragen und auf dem Knopf zeigen.
- Bei „Bewegung reduzieren“ (`kit.calm`) entfällt das Farbflackern im Drop.
- 🔇 schaltet nur das eigene Gerät stumm. Empfohlen: PC an die Boxen, Handys stumm.
- 💬 (Taste C) öffnet den Chat der Lobby, er gehört nicht zum Spiel (`src/social-client.js`). Solange er offen ist, gehen die Zahlentasten an den Chat. Damit die letzten Zeilen das Raster nicht verdecken, setzt `band-client.js` die CSS-Variable `--chat-bottom`.

## 11. Häufige Erweiterungen

| Ziel | Was zu ändern ist |
|---|---|
| Neuer Wunsch | Eintrag in `WISHES`. Er muss auch allein und auf dem Handy in der Zeit lösbar sein |
| Neuer Stil | Eintrag am Ende von `STYLES` in `band-tools.js`. Achtung: Eigene Stile zählen ab der Länge dieser Liste, alte Spielstände müssen dann umgerechnet werden |
| Neuer Regler | `RANGES` und alle Einträge in `STYLES`, Wirkung in `band-sound.js`, `soundFader` auf der Seite Klang |
| Neue Akkordart | Am Ende von `QUALITIES` |
| Neuer Knopf | Erst den Menüplan prüfen, dann `HANDLERS` im Server und die Seite im Client |
| Neues Geräusch | `PADS` (Anzahl) im Server, `PADS` und `LIVE` im Client. Am Ende anfügen, Tröte und Applaus haben feste Nummern |
| Neue Bühne | `VENUES` in beiden Dateien, dazu die Größe des Publikums in `drawStage` prüfen |
| Neue Spur | `TRACKS` in `band-tools.js` und im Client, Klang in `band-sound.js`, Dichte in `invent`, Name in `LABELS`, Zahl der Reihen im Mischer in `band-page.js` |
| Neue Nachricht | `receive` mit vollständiger Prüfung, passender Test mit feindlichen Eingaben |

Alte Spielstände müssen weiter laden: Neue Felder brauchen im Konstruktor einen Standardwert.

## 12. Starten und prüfen

```sh
npm ci
node server.js
node --test test/band.test.js   # nur dieses Spiel
npm test                        # alles
```

Zum Ausprobieren anmelden, in der Lobby KRACHKAPELLE wählen und starten. Für Versuche einen eigenen Datenordner nehmen, zum Beispiel mit der Umgebungsvariable `SAVE_DIR`, damit echte Spielstände unberührt bleiben.

Die Tests decken ab: Töne setzen, 40.000 zufällige feindliche Nachrichten, Würfeln, Tempowechsel ohne Sprung, Wunsch, Drop, Rückgängig mit zwei Spielern, Teile und Song, Speichern, alte und kaputte Spielstände. Eine Uhr und ein Zufallsgenerator lassen sich dem Konstruktor übergeben.

**Nicht automatisch geprüft:** Klang, Gleichlauf zwischen mehreren Geräten, Raster und Bühne im Browser. Nach Änderungen am Ton mit zwei echten Geräten nebeneinander anhören.

## 13. Bekannte Grenzen

- Zwei Leute können nicht gleichzeitig an verschiedenen Teilen arbeiten.
- Es gibt kein Wiederherstellen nach ↶.
- Kurven hat jeder für sich: Die Einstellungen der anderen sieht man nicht, nur das Ergebnis.
- Die WAV-Datei enthält höchstens 7 Minuten und keine Geräusche vom Board.
- Das Raster ist ein Canvas und lässt sich nicht per Tastatur oder Screenreader bedienen.
- Bluetooth-Boxen können hörbar nachlaufen, wenn der Browser ihre Latenz nicht richtig meldet.
- Nach der letzten Bühne ab 5000 Fans kommt kein neues Ziel mehr.
