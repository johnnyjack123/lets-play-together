# Lichtshow im PLATTENBAU

Alle Lampen rechnen aus derselben Uhr wie die Musik und laufen deshalb im Takt. Die Lichtshow zeigt Farben der laufenden Platten, Puls auf den Vierteln, im Aufbau füllt sich das Licht, direkt vor dem Drop wird es dunkel, beim Drop hell. Auch Töne, Horn, Laser, Hey, Scratch und Bremse sind zu sehen.

**Achtung, blinkendes Licht.** Volle Flächen blitzen höchstens dreimal pro Sekunde, zu schnelle Blitze lässt das Spiel aus (`test/deck.test.js` prüft das). Wer empfindlich auf blinkendes Licht reagiert, sollte die Lichtshow trotzdem auslassen.

## Handy als Lampe

1. Mit dem Handy die Lobby und PLATTENBAU öffnen, auf dem Startbild **💡 Als Lampe** antippen. Es darf dasselbe Konto wie am PC sein: Lampen zählen nicht als Mitspieler. Wer schon mitspielt, tippt auf 💡 und wird vom Mitspieler zur Lampe.
2. Helligkeit hochstellen und das Handy hinlegen oder aufhängen. Der Ton dieses Handys ist solange aus.
3. Zweimal tippen beendet die Lampe.

Mehrere Handys zeigen verschiedene Teile der Show. iPhones können Webseiten nicht im Vollbild zeigen, dort bleibt die Leiste des Browsers sichtbar. Wach bleibt das Display nur über HTTPS, sonst die automatische Displaysperre ausschalten.

## Lichtpult

Am PC oben rechts **💡 Licht**. Steuern kann nur der Gastgeber der Lobby. Das Pult liegt über der Bühne, die Decks bleiben bedienbar. Links wählt man, was gesteuert wird: alles zusammen, den LED-Streifen oder ein einzelnes Handy. „👋 Welche ist das?“ zeigt die Nummer groß auf dem Handy.

| Vorlage | Wirkung |
|---|---|
| Lichtshow | Bewegte Muster in den Farben der Platten |
| Beat + Burst | Alles leuchtet als eine Fläche auf den Beat, wird im Aufbau heller, geht vor dem Drop aus und knallt beim Drop weiß auf |
| Bass-Farben | Helligkeit folgt dem Bass, jeder kräftige Schlag schaltet die Farbe weiter |
| Regenbogen | Läuft langsam durchs Spektrum |
| Dauerlicht | Feste Farbe, reagiert auf nichts |
| Aus | Dunkel |

Jede Vorlage lässt sich ändern:

- **Helligkeit** hat einen Grundwert und reagiert auf Beat, Bass, Mitten, Höhen, Lautstärke oder eine langsame Welle. „Stärke“ bestimmt, wie weit es dazwischen dunkel wird.
- **Farbe** bleibt fest, läuft durchs Spektrum, springt ab der Schwelle weiter oder läuft, solange das Signal über der Schwelle ist.
- **Schwelle**: Der Balken zeigt das Signal live, der gelbe Griff ist die Schwelle. Über der Schwelle wird der Balken pink.

**Blackout** macht alles dunkel, ohne die Einstellungen zu verlieren. Blackout und Vorlagen lassen sich auch auf das Streamdeck legen, die Helligkeit auf einen Regler. Neue Handys übernehmen, was zuletzt für „Alles“ eingestellt wurde. Die Einstellungen gehören zum Spielstand.

Bass, Mitten, Höhen und Lautstärke misst der PC des Gastgebers im eigenen Ton, deshalb muss der Ton dort an sein. Beat und Drop kommen aus der gemeinsamen Uhr und brauchen keinen Ton.

## WLED

Browser können kein UDP, und der Server steht vielleicht nicht zu Hause. Deshalb läuft auf einem PC im Heimnetz ein kleines Hilfsprogramm:

```
Server → Browser am PC → Hilfsprogramm (ws://127.0.0.1:21325) → UDP → WLED
```

1. [Node.js](https://nodejs.org) 20 oder neuer auf dem PC installieren.
2. Im Spiel unter **💡 Licht**, „LED-Streifen mit WLED“ das Hilfsprogramm herunterladen und die Adresse der Lampe eintragen.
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
