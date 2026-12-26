# PLATTENBAU mit Streamdeck und eigenen Reglern

Das Spiel spricht beide Geräte direkt über USB an. deej und die Elgato-Software sind dafür nicht nötig und dürfen nicht gleichzeitig laufen, denn nur ein Programm kann ein Gerät benutzen.

## Voraussetzungen

- Chrome oder Edge am PC. Brave und Firefox eignen sich nicht: Brave sperrt den Zugriff ab Werk.
- Das Spiel läuft über **HTTPS** (eigene Domain oder Port 3443). Über `http://…` gibt der Browser keine USB-Geräte frei, Ausnahme ist `http://localhost`.

## Verbinden

1. Lobby öffnen, PLATTENBAU starten, „Ans Pult“, dann oben rechts **🎛 Controller**.
2. **Arduino verbinden** und in der Liste den Arduino wählen, oft „Arduino Leonardo“, „Pro Micro“ oder „USB Serial Port“. Die Balken müssen sich beim Drehen bewegen.
3. **Streamdeck verbinden** und das Streamdeck wählen.

Ab dem zweiten Mal verbindet sich beides von selbst. Belegung, Empfindlichkeit und Drehrichtung (⇄) merkt sich der Browser.

## Regler

Voreingestellt sind Regler 1 = Scratch, 2 = Filter, 3 = Überblenden A ↔ B. Scratch und Filter wirken auf das Deck, das gerade läuft; ein festes Deck lässt sich auswählen. Weitere Aufgaben: Tempo, von 84 bis 152 BPM. Eine neue Platte oder der Tempo-Knopf ändert das Tempo trotzdem, bis wieder am Poti gedreht wird. **Echo** regelt, wie viel Echo auf allem liegt. **Säge** blendet einen Sägezahn-Synth ein, der die Akkorde der laufenden Platte im Takt mitspielt, auch bei eigenen Songs, und immer heller klingt, je weiter man aufdreht. Ganz zugedreht sind beide aus, ebenso wenn der Arduino abgesteckt wird. **Helligkeit vom Licht** dimmt alle Lampen ([Lichtshow](lichtshow.md)). Der Filter ist in der Mitte aus. Ein Regler wirkt erst, wenn er gedreht wird, beim Einstecken springt also nichts.

## Streamdeck

Unterstützt sind die Modelle mit 15 Tasten (V2 und MK.2). Seite 1 hat Start, Platte, Sprung und Loop für beide Decks sowie Echo, DROP, Scratch, Horn, Bremse und Hey. Seite 2 hat die Spuren beider Decks, Laser, Aufnahme, Löschen, Instrument und Tempo. DROP, Loop, Echo und Scratch wirken, solange die Taste gedrückt ist. Jede Taste lässt sich im Menü anders belegen. Zur Wahl stehen auch Lichtpult, Blackout, die Vorlagen fürs Licht und die Länge der Akkorde.

Andere Modelle: In der Elgato-Software die Aktion „Hotkey“ nehmen und die Tasten unten eintragen. Dafür muss das Browserfenster im Vordergrund sein.

| Aktion | Deck A | Deck B |
|---|---|---|
| Start / Stopp | Q | P |
| Nächste Platte | W | O |
| Sprung | E | I |
| Loop (halten) | R | U |
| Beat, Bass, Akkorde, Melodie | 1 2 3 4 | 7 8 9 0 |

DROP: Leertaste (halten). Scratch: Y (halten). Horn: X. Echo: B (halten). Bremse: N. Hey: Komma. Laser: Punkt. Aufnahme: M. Aufnahme löschen: -. Instrument: 5 und 6. Tempo: + und #.

## Arduino Pro Micro oder Nano

Der Sketch liegt in [`tools/arduino/plattenbau-regler`](../tools/arduino/plattenbau-regler/plattenbau-regler.ino). Er sendet dasselbe Format wie deej, also läuft auch deej selbst damit.

1. Potis anschließen: außen VCC und GND, Mitte an A0, A1 und A2. Andere Pins oben im Sketch bei `KNOBS` eintragen.
2. Arduino IDE: Board „Arduino Leonardo“ (Pro Micro) oder „Arduino Nano“, den Port auswählen, hochladen. Das ersetzt den Sketch, der bisher auf dem Arduino ist.
3. Seriellen Monitor öffnen (9600 Baud): Dort müssen laufend Zeilen wie `512|1023|0` erscheinen. Danach den Monitor schließen.

## Es passiert nichts

| Was du siehst | Ursache |
|---|---|
| Der Arduino fehlt im Geräte-Manager unter „Anschlüsse (COM & LPT)“ | USB-Kabel ohne Datenleitungen (nur zum Laden), Hub oder Buchse. Anderes Kabel nehmen und direkt am PC anstecken. |
| Im Geräte-Manager steht „USB Serial Port“ mit gelbem Warndreieck | Dem FTDI-Chip auf dem Board fehlt der Treiber für den COM-Port, häufig bei Windows auf ARM. Den „VCP Driver“ für die eigene Windows-Art von ftdichip.com laden und entpacken, dann im Geräte-Manager „Treiber aktualisieren“, „Auf meinem Computer suchen“. |
| Er taucht nur für etwa 8 Sekunden auf | Nur der Bootloader läuft. Sketch neu aufspielen: RST zweimal kurz mit GND verbinden, in dieser Zeit den Port wählen und hochladen. |
| „Anschluss ist belegt“ | deej, Arduino IDE oder ein anderes Programm benutzt ihn. |
| „schickt nichts“ oder „nicht im deej-Format“ | Auf dem Arduino ist ein anderer Sketch. |
| Ein Regler löst ohne Drehen etwas aus (Balken wird gelb) | Rauschen. Das Spiel lernt es je Regler und ignoriert es, bei starkem Rauschen hilft die Einstellung „ruhig“ oder „sehr ruhig“. Der Sketch oben mittelt acht Messungen und rauscht weniger als der von deej. |
| Balken springen wild hin und her | Offener Pin oder fehlende Masse. A4 und A5 gibt es am Pro Micro nicht als Anschluss. |
| deej selbst tut nichts | In der `config.yaml` steht unter `com_port` ab Werk COM4. Dort gehört der Port aus dem Geräte-Manager hin. |
