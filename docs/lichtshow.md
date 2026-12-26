# Lichtshow im PLATTENBAU

Alle Lampen rechnen aus derselben Uhr wie die Musik und laufen deshalb im Takt: Farben der laufenden Platten, Puls auf den Vierteln, im Aufbau füllt sich das Licht, direkt vor dem Drop wird es dunkel, beim Drop hell. Auch Töne, Horn, Laser, Hey, Scratch und Bremse sind zu sehen.

**Achtung, blinkendes Licht.** Volle Flächen blitzen im normalen Spiel höchstens dreimal pro Sekunde (`test/deck.test.js` prüft das). Wer empfindlich auf blinkendes Licht reagiert, sollte die Lichtshow trotzdem auslassen.

## Handy als Lampe

1. Mit dem Handy die Lobby und PLATTENBAU öffnen, auf dem Startbild **💡 Als Lampe** antippen. Es darf dasselbe Konto wie am PC sein: Lampen zählen nicht als Mitspieler. Wer schon mitspielt, tippt auf 💡 und wird vom Mitspieler zur Lampe.
2. Helligkeit hochstellen und das Handy hinlegen oder aufhängen. Der Ton dieses Handys ist solange aus.
3. Zweimal tippen beendet die Lampe.

Mehrere Handys zeigen verschiedene Teile der Show. iPhones können Webseiten nicht im Vollbild zeigen, dort bleibt die Leiste des Browsers sichtbar. Wach bleibt das Display nur über HTTPS, sonst die automatische Displaysperre ausschalten.

## Lampen steuern

Das geht nur am PC und nur für den Gastgeber der Lobby: **💡 Lampen** oben rechts. Für alle zusammen oder jede einzeln gibt es Lichtshow, Dauerlicht (feste Farbe, reagiert auf nichts) und Aus, dazu Farbe und Helligkeit. „👋 Welche?“ zeigt die Nummer groß auf dem Gerät. Neue Lampen übernehmen die Einstellung von „Alle Lampen“, und nach einer kurzen Unterbrechung behält jede ihre eigene. WLED-Lampen zeigen immer die Lichtshow.

## WLED

Browser können kein UDP, und der Server steht vielleicht nicht zu Hause. Deshalb läuft auf einem PC im Heimnetz ein kleines Hilfsprogramm:

```
Server → Browser am PC → Hilfsprogramm (ws://127.0.0.1:21325) → UDP → WLED
```

1. [Node.js](https://nodejs.org) 20 oder neuer auf dem PC installieren.
2. Im Spiel unter **🎛 Controller**, „WLED-Lampen“ das Hilfsprogramm herunterladen und die Adresse der Lampe eintragen.
3. Im Download-Ordner den angezeigten Befehl starten, zum Beispiel `node wled-relay.mjs https://spiele.example.org 192.168.1.50`. Mehrere Lampen hintereinander schreiben, mit Leerzeichen getrennt.
4. Im selben PC-Browser **WLED verbinden**. Fragt er nach dem Zugriff auf das lokale Netzwerk, erlauben.

Die Zahl der LEDs und den Port fragt das Hilfsprogramm bei WLED ab. Es ist nur vom eigenen PC aus erreichbar und nimmt nur Farben von der angegebenen Adresse des Spiels an. Etwa zwei Sekunden nach dem letzten Paket macht WLED mit seinem eigenen Effekt weiter.

| Problem | Ursache |
|---|---|
| „Suche das Hilfsprogramm …“ bleibt stehen | Es läuft nicht, sucht noch die Lampe, oder der Browser hat den Zugriff auf das lokale Netzwerk gesperrt (Symbol neben der Adresse). Safari erlaubt die Verbindung von einer HTTPS-Seite nicht. |
| „Abgelehnt: …“ im Fenster des Hilfsprogramms | Die Adresse im Befehl ist nicht die, unter der das Spiel offen ist. |
| „ist nicht erreichbar“ | Falsche Adresse der Lampe, oder PC und Lampe sind in verschiedenen Netzen (Gast-WLAN). |
| Verbunden, aber dunkel | In den Sync-Einstellungen von WLED muss der Empfang von Echtzeitdaten über UDP an sein, und die Helligkeit in WLED darf nicht auf null stehen. |
| Licht ruckelt | Das Spiel steckt in einem Tab im Hintergrund ohne Ton. Fenster sichtbar lassen oder Ton anlassen. |
