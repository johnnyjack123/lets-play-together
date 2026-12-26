# KRACHKAPELLE: Spezifikation

Stand: Version 2.0.0. Dieses Dokument beschreibt, was der Code heute tut. Ideen und bekannte Lücken stehen getrennt am Ende.

## 1. Worum es geht

Alle Spieler sind zusammen eine Band. Sie bauen an **einem gemeinsamen Loop aus einem Takt mit 16 Schritten**, spielen live Geräusche dazu und erfüllen Wünsche des Publikums. Erfüllte Wünsche bringen Fans, Fans bringen größere Bühnen. Es gibt kein Ende, keine Bots und keine Wertung einzelner Spieler.

Leitlinien, an denen sich Änderungen messen sollten:

- Kooperativ und albern. Niemand kann verlieren, das Publikum kann höchstens buhen.
- Handy zuerst: Hochformat, ein Daumen, große Flächen. PC geht auch.
- Zufällige Eingaben sollen trotzdem nach Musik klingen (Akkorde und Pentatonik statt freier Töne).
- Alle hören denselben Beat zur selben Zeit.

## 2. Dateien

| Datei | Inhalt |
|---|---|
| `src/band-game.js` | Klasse `BandGame`: Spiellogik auf dem Server, ohne Netz und ohne Ton |
| `src/band-client.js` | Funktion `runBand(createKit)`: Synthesizer, Raster, Soundboard, Bühne |
| `src/band-page.js` | HTML und CSS der Seite, baut auf `gamePage` aus `src/shell.js` auf |
| `src/roster.js` | Basisklasse `Roster`: Spieler, Farben, Namen, Punkte |
| `src/kit.js` | `createKit`: Verbindung, Beitritt, Banner, Feed, Audio-Grundlage |
| `test/band.test.js` | Test der Serverlogik |
| `server.js` | Räume, Zugriffsschutz, Takt, Speichern. Der Raumname des Spiels ist `kapelle` |

### Regeln, die man leicht verletzt

- **`runBand` wird als Quelltext an den Browser geschickt** (`Function.toString()`). Die Funktion darf nichts von außerhalb benutzen, auch keine Konstanten aus dem Modul. Gemeinsame Daten kommen als Parameter hinein, siehe `routes` in `server.js`.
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
| `tracks` | Objekt mit `beat`, `bass`, `keys`, `lead`, `zoo`. Jede Spur ist ein Array mit 16 Bitmasken von 0 bis 255. Bit `r` = Zeile `r`, Zeile 0 ist unten |
| `muted` | `Set` der stummen Spuren, gilt für alle |
| `style` | Index des Stils, 0 bis 4 |
| `origin` | `{at, step}`: Bezugspunkt der gemeinsamen Uhr |
| `fans` | Zahl der Fans, nie negativ |
| `hype` | 0 bis 1, füllt den DROP |
| `drop` | `null` oder `{start}`: Schritt, an dem der Drop beginnt |
| `dropVotes`, `dropVoteAt` | Wer für den Drop gestimmt hat und seit wann |
| `wish`, `wishPause`, `lastWish` | Aktueller Wunsch, Pause bis zum nächsten in Sekunden, letzter Wunsch |
| `events` | Ereignisse für die nächste Übertragung |
| `fresh` | Raster hat sich geändert und muss mit |
| `dirty` | `info()` hat sich geändert |
| `changed` | Es gibt etwas zu speichern |

Je Spieler zusätzlich zu `Roster`: `hornAt` (letzte Tröte), `placed` (gesetzte Töne seit dem letzten Wunsch), `padBudget` (Guthaben fürs Soundboard), `track` (gewählter Reiter), `doing` (letzte Aktion).

**Gespeichert werden nur** `tracks`, `fans` und `style`. Stummschaltung, Hype, Wunsch und Drop beginnen nach einem Neustart neu. Der Konstruktor muss mit kaputten Daten zurechtkommen. Ein neuer Spielstand startet mit einem einfachen Beat, 0 Fans und Stil 0.

## 5. Uhr und Takt

Der Server schickt keinen Ton und keine Taktschläge, sondern nur die Uhr. Jeder Browser berechnet daraus die Position und erzeugt den Klang selbst.

```
Position in Schritten = origin.step + (Serverzeit - origin.at) / 60000 * bpm * 4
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
| `bass` | Töne des aktuellen Akkords ab 55 Hz |
| `keys` | Töne des aktuellen Akkords ab 220 Hz, mit Echo |
| `lead` | Moll-Pentatonik ab 440 Hz: Halbtöne 0, 3, 5, 7, 10, 12, 15, 17, mit Echo |
| `zoo` | Katze, Hund, Kuh, Ente, Rülpser, Kuckuck, Frosch, Pups |

`bass` und `keys` folgen einer Akkordfolge über vier Takte: Zeile `r` spielt den Ton `r % 3` des Dreiklangs, `floor(r / 3)` Oktaven höher. Deshalb klingt ein Takt über vier Takte verschieden.

### Stile

Tempo in `TEMPOS` (Server), Klang in `STYLES` (Client). **Beide Listen müssen gleich lang sein und dieselbe Reihenfolge haben.**

| Index | Name | BPM | Swing | Wellen: Bass, Tasten, Melodie | Filter Bass |
|---|---|---|---|---|---|
| 0 | Lo-Fi | 88 | 0,16 | triangle, sine, triangle | 700 Hz |
| 1 | Disco | 118 | 0,04 | sawtooth, sawtooth, square | 1100 Hz |
| 2 | Techno | 134 | 0 | sawtooth, square, sawtooth | 600 Hz |
| 3 | 8-Bit | 150 | 0 | square, square, square | 3000 Hz |
| 4 | Dschungel | 102 | 0,1 | sine, triangle, sine | 900 Hz |

### Soundboard

Zwölf Geräusche, Reihenfolge fest: Tröte, Applaus, Bumm, Sirene, Laser, Scratch, Ba-dum-tss, Gelächter, Hupe, Klirr, Huuu, Power-up.

- Der eigene Klang startet sofort im Browser, die anderen hören ihn über das Ereignis `pad`.
- Guthaben auf dem Server: höchstens 10 auf einmal, 8 pro Sekunde kommen nach. Alles darüber wird verworfen.
- Jedes Geräusch gibt 0,004 Hype und lässt ein Emoji über die Bühne fliegen.

### Zufall (Würfel)

`invent(track)` erzeugt eine Spur mit musikalischen Regeln. Beim Beat: Bumm sicher auf 1 und 9, Tschak oder Klatsch auf 5 und 13, viele Hi-Hats. Sonst: ein Motif von 8 Schritten, das wiederholt und beim zweiten Mal leicht ausgedünnt wird. `keys` bekommt Dreiklänge.

## 7. Wünsche

Es ist immer höchstens ein Wunsch offen. Nach Beitritt dauert es 6 Sekunden bis zum ersten, danach je 5 Sekunden Pause.

- **Schwierigkeit** (`difficulty`, 0 bis 3, stellt der Gastgeber in der Lobby ein): Zeit × 1,6 / 1 / 0,75 / 0,55, Fans je Wunsch × 0,8 / 1 / 1,3 / 1,7, Verlust 0 / 3 / 5 / 8 %. Die Zahlen hier gelten für Normal.
- **Raster-Wünsche** (50 Sekunden): Die Bedingung muss 2,5 Sekunden am Stück erfüllt sein, damit man sie auch hört. Stumme Spuren zählen nicht.
- **Live-Wünsche** (`live: true`, 35 Sekunden): zählen Aktionen seit Beginn des Wunsches und gelten praktisch sofort.
- Ein Raster-Wunsch, der schon erfüllt ist, und der zuletzt gestellte werden nicht ausgewählt.
- **Erfüllt:** 12 bis 20 % des Abstands zur nächsten Bühne als Fans (schneller = mehr), mindestens 1, dazu 0,28 Hype.
- **Abgelaufen:** 3 % der Fans gehen, aber nie unter die Schwelle der aktuellen Bühne.

Die Liste mit derzeit 22 Wünschen steht in `WISHES`. Ein Eintrag hat `text`, `check(game, wish)` und wahlweise `live`. Hilfsfunktionen für Bedingungen: `live(track)`, `has(track, step, row)`, `count(track, row)`, `notes(track)`, `total()`, `climbs(1 oder -1)`.

## 8. Hype, Drop und Bühnen

- Hype steigt durch Wünsche und Geräusche und fällt um 0,002 pro Sekunde, solange er nicht voll ist.
- Bei vollem Hype erscheint DROP!. **Alle** müssen innerhalb von 6 Sekunden drücken, sonst verfallen die Stimmen.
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
| `cell` | `track`, `s` 0–15, `r` 0–7, `on` | Ton setzen (`on === true`) oder löschen |
| `track` | `track`, auch `pads` | Reiter gewählt, nur für die Anzeige auf der Bühne |
| `mute` | `track` | Spur für alle stumm oder laut |
| `clear` | `track` | Spur leeren |
| `dice` | `track` | Spur neu würfeln |
| `style` | | Nächster Stil |
| `pad` | `n` 0–11 | Geräusch |
| `drop` | | Stimme für den Drop, nur bei vollem Hype |

`cell` sendet bewusst den Zielzustand und kein Umschalten. So heben sich gleichzeitige Eingaben zweier Spieler nicht gegenseitig auf.

### Server an Browser

| Nachricht | Wann | Inhalt |
|---|---|---|
| `info` | bei Beitritt und wenn `dirty` | `style`, `bpm`, `origin`, `muted`, `drop`, `votes`, `players` mit `id`, `name`, `color`, `track` |
| `song` | für neue oder abgehängte Clients | `tracks` komplett (aus `sync()`) |
| `s` | etwa 30-mal pro Sekunde | `at` Serverzeit, `hype`, `fans`, `venue`, `from`, `next`, `wish` `[Text, Restzeit, Gesamtzeit, Haltefortschritt]` oder `null`, `busy` Spieler mit Aktion in den letzten 350 ms, `e` Ereignisse, `tracks` nur nach Änderungen, `ack` |

Ereignisse in `e`: `['pad', Spieler, n]`, `['dice', Spieler, Spur]`, `['style', Spieler]`, `['wish', neueFans]`, `['boo', verloreneFans]`, `['venue', Bühne]`, `['drop']`.

Eingaben im Raster zeigt der Client sofort an und hält sie 500 ms lang gegen ältere Serverstände (`pending`).

## 10. Oberfläche

Von oben nach unten:

1. **Bühne** (Canvas): Musiker mit Sonnenbrille und Instrument, Scheinwerfer, Publikum, Hype-Balken an der Unterkante. Das Publikum wächst mit Bühne und Hype. Oben links Fans, Bühne und Fortschritt.
2. **Wunschkarte** mit Balken: rosa = Restzeit, grün = Haltefortschritt. Darüber bei vollem Hype der DROP-Knopf.
3. **Raster** (Canvas) oder **Soundboard** (Knöpfe).
4. **Leiste:** Teil 1/2, Zufall, Stumm, Leeren, Stil.
5. **Reiter:** Beat, Bass, Tasten, Melodie, Zoo, Board.

- Unter 700 px Breite zeigt das Raster 8 Schritte, umschaltbar mit „Teil 1/2“. Ab 700 px alle 16.
- Unter 520 px Höhe (Handy quer) schrumpft die Bühne auf 62 px.
- Tippen setzt oder löscht, Ziehen malt weiter mit demselben Zustand. Mehrere Finger gehen.
- Tasten 1 bis 9 und 0 spielen die ersten zehn Geräusche.
- Bei „Bewegung reduzieren“ (`kit.calm`) entfällt das Farbflackern im Drop.
- 🔇 schaltet nur das eigene Gerät stumm. 💬 (Taste C) öffnet den Chat der Lobby, er gehört nicht zum Spiel (`src/social-client.js`). Taste V öffnet dort die Sounds. Solange er offen ist, gehen die Zahlentasten an den Chat. Die letzten Zeilen stehen unten links; damit sie das Raster nicht verdecken, setzt `band-client.js` die CSS-Variable `--chat-bottom`. Empfohlen: PC an die Boxen, Handys stumm.

## 11. Häufige Erweiterungen

| Ziel | Was zu ändern ist |
|---|---|
| Neuer Wunsch | Eintrag in `WISHES`. Er muss auch allein und auf dem Handy in der Zeit lösbar sein |
| Neuer Stil | `TEMPOS` im Server und `STYLES` im Client, gleicher Index |
| Neues Geräusch | `PADS` (Anzahl) im Server, `PADS` und `LIVE` im Client. Am Ende anfügen, Tröte und Applaus haben feste Nummern |
| Neue Bühne | `VENUES` in beiden Dateien, dazu die Größe des Publikums in `drawStage` prüfen |
| Neue Spur | `TRACKS` in beiden Dateien, Klang in `playStep`, Dichte in `invent`, Raster von `#tabs` in `band-page.js` |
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

Der vorhandene Test deckt ab: Töne setzen, ungültige Eingaben, Würfeln, Tempowechsel ohne Sprung, Wunsch, Drop mit allen Spielern, Speichern und kaputte Spielstände. Eine Uhr und ein Zufallsgenerator lassen sich dem Konstruktor übergeben.

**Nicht automatisch geprüft:** Klang, Gleichlauf zwischen mehreren Geräten, Raster und Bühne im Browser. Nach Änderungen am Ton mit zwei echten Geräten nebeneinander anhören.

## 13. Bekannte Grenzen

- Es gibt nur einen Takt. Strophe und Refrain oder ein Abspielen mehrerer Muster nacheinander fehlen.
- „Leeren“ und „Zufall“ wirken sofort für alle und lassen sich nicht rückgängig machen. Beim Leeren erscheint auch kein Hinweis, wer es war.
- Lautstärken lassen sich nicht mischen, es gibt nur laut oder stumm.
- Der fertige Song lässt sich nicht aufnehmen oder teilen.
- Das Raster ist ein Canvas und lässt sich nicht per Tastatur oder Screenreader bedienen.
- Der DROP braucht jeden Spieler. Wer das Handy weglegt, blockiert ihn.
- Bluetooth-Boxen können hörbar nachlaufen, wenn der Browser ihre Latenz nicht richtig meldet.
- Nach der letzten Bühne ab 5000 Fans kommt kein neues Ziel mehr.
