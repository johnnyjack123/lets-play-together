# Spieleabend

Eine Sammlung von Browserspielen für 1 bis 16 Freunde. Alles läuft über Konten, Freundschaften und Lobbys. Braucht Node.js ab Version 24.

**Starten:** `start.bat` doppelklicken oder `npm ci` und dann `node server.js`. Alle öffnen die angezeigte Adresse und melden sich an. Anderer Port: Umgebungsvariable `PORT` setzen.

| Spiel | Worum es geht | Handy | PC |
|---|---|---|---|
| RAUSSCHMISS | Disco-Sumo, wer rausfliegt wirft Tomaten | links Daumen = laufen, rechts tippen = Rammstoß | WASD, Leertaste |
| SCHLANGENGRUBE | Snake gegeneinander, 2 Minuten pro Runde | Daumen ziehen = lenken, weit ziehen = Turbo | Maus oder WASD, Leertaste |
| SCHRÄGLAGE | 3D-Rennen, 3 Strecken pro Pokal | kippen = lenken, rechts tippen = Item, links halten und lenken = Drift | A/D, Umschalt = Drift, Leertaste = Item, S = Bremse |
| TIEFER | Alle graben zusammen ein endloses Loch, mit Skilltree und Bossen | Block antippen, leuchtende Stellen treffen | Klick oder Leertaste, T = Skilltree |
| HÖHER | Luftschiff zum Mond: 4 Stationen, 12 Etappen, gemeinsame knappe Kasse | je Station tippen | Maus, 1 bis 4 = Station |
| KELLERKINDER | Dungeon Crawler im Team: 8 Regionen (vom Keller über Wald und versunkene Stadt bis zum Raumschiff), jede zweite Ebene ein Bosslevel, finstere Ebenen mit Fackeln, wechselnde Aufgaben, 47 Karten, Händler, Altar, dauerhafte Upgrades, pro Klasse 4 Fähigkeiten zum Freischalten | Daumen = laufen, rechts Fähigkeiten und Rolle | WASD, 1 bis 4 = Fähigkeiten, Leertaste = Rolle, F G H = Karte, R = neu mischen, T = Statistik |
| PLATTENBAU | DJ-Party auf dem Hochhausdach: zwei Decks, 10 eingebaute Songs, eigene Musikdateien, Effekte, Melodietasten und Drums mit Aufnahme, Gästewünsche | Reiter Decks, Melodie, Effekte | A bis Ö = Melodie, Umschalt = höher, M = Aufnahme, Leertaste halten = Drop, Pfeile = Überblenden und Filter, Q W E R und U I O P = Decks, 1 bis 4 und 7 bis 0 = Spuren |
| KRACHKAPELLE | Zusammen Songs bauen: fünf Instrumente, Akkorde mit Griffbildern für Ukulele und Gitarre, Teile, eigener Klang, WAV-Export, Soundboard und Publikumswünsche | Felder antippen oder ziehen | Maus, A bis G = Instrumente, H bis L = Seiten, 1 bis 0 = Soundboard, weitere Tasten stehen auf den Knöpfen |

**Kippen zum Lenken:** Handys geben den Bewegungssensor nur über HTTPS frei. Der Server bietet das auf Port 3443 mit einem selbst erzeugten Zertifikat an, deshalb kommt einmal pro Serverstart eine Browserwarnung.

**Handy kommt nicht drauf?** Node.js in der Windows-Firewall für private Netzwerke zulassen. Gäste-WLANs trennen Geräte oft voneinander.

**Es ruckelt?** Unten links steht die reine Netzwerkzeit zwischen Gerät und Server-PC. Dauerhaft über 30 ms: Server-PC per Kabel anschließen, sonst PC und Handys ins 5-GHz-WLAN bringen.

**Konten:** Ohne Anmeldung gibt es nur den Login, der Server gibt sonst nichts heraus. Der Fortschritt gehört zum Konto und ist auf jedem Gerät da. Wer früher ohne Konto gespielt hat, tritt einmal mit dem bisherigen Spielernamen bei, dann wandert der alte Fortschritt ins Konto. Technik: [Better Auth](https://better-auth.com) mit SQLite. Passwort vergessen: Der Admin vergibt ein neues, oder `node tools/reset-password.js "Name"` (im Container: `docker exec -u node spieleabend node tools/reset-password.js "Name"`).

**Admin:** Beim allerersten Start legt der Server das Konto `admin` an und schreibt das Passwort einmalig in die Ausgabe (im Container: `docker logs spieleabend`). Unter „Verwaltung“ kann der Admin die Registrierung öffnen und schließen, Einladungscodes für je ein Konto erzeugen, Passwörter neu setzen, Konten abmelden und löschen. Solange die Registrierung offen ist, kann sich jeder ein Konto anlegen, der die Adresse kennt.

**Freunde und Lobbys:** Im Freundemenü sucht man Konten, schickt Anfragen und sieht, wer online ist oder spielt. Jeder hat eine eigene Lobby: Freunde einladen, Spiel wählen, starten, alle kommen mit. In eine Lobby kommen nur Freunde des Gastgebers, auf Wunsch nur mit Einladung. Jeder ist immer nur in einer Lobby: Wer eine andere betritt, verlässt die alte samt Spiel.

**Schwierigkeit:** Der Gastgeber stellt sie in der Lobby pro Spiel ein: Leicht, Normal, Schwer oder Albtraum. In RAUSSCHMISS, SCHLANGENGRUBE und SCHRÄGLAGE ändert sie nur die Bots.

**Statistik:** In KELLERKINDER, HÖHER und PLATTENBAU (📊 oder Taste T) und in TIEFER (Knopf „Statistik“) sieht man, wer wie viel beigetragen hat (Schaden, Heilung und mehr). Die Spiele gegeneinander zeigen das auf dem Podium.

**Chat:** Jede Lobby hat einen Chat, in den Spielen unten links mit den letzten Zeilen. 💬 oder Taste C öffnet ihn, Taste V die Sounds. Sprüche und Sounds gehen mit einem Tipp oder den Zahlentasten raus, Enter springt ins Textfeld. Unter „Idee“ landen Wünsche für neue Funktionen beim Admin (Verwaltung, „Ideen“). Nachrichten bleiben nur bis zum Neustart des Servers erhalten, neue Leute sehen nicht, was vorher geschrieben wurde.

**Musik in KELLERKINDER:** Jede Region hat ein eigenes Stück, dazu kommt eins für die Kellertür. Beim Erkunden ist es ruhig, im Kampf kommen Bass und Schlagzeug dazu, beim Boss wird daraus ein Marsch, der mit jeder Phase wilder wird, und in der Finsternis klingt alles gedämpft. Auch hier rechnet der Browser alles selbst (`src/crypt-music.js`), im Takt der Serveruhr, damit mehrere Geräte im Raum zusammen spielen. Der Tonknopf schaltet durch: alles, nur Effekte, stumm.

**Songs im PLATTENBAU:** Die zehn eingebauten Songs berechnet der Browser selbst (`src/deck-songs.js`), es gibt dafür keine Audiodateien und keine fremden Rechte. Alles passt sich in Tempo und Tonart an. In der Plattenkiste kann man eigene Dateien bis 25 MB laden: Tempo, Takt, Tonart und Akkorde werden erkannt. Der Browser speichert die Songs auf diesem Gerät und bietet sie beim nächsten Mal wieder an (mit 🗑 löschen); wer denselben Browser benutzt, sieht sie auch. Auf dem Server bleibt die Datei nur im Arbeitsspeicher, geht nur an Leute im selben Raum und verschwindet mit ihm. Freie Musik gibt es zum Beispiel bei Pixabay Music, Free Music Archive, ccMixter und Incompetech, die Lizenz steht jeweils beim Song. Ein Reverse Proxy muss so große Uploads erlauben (nginx: `client_max_body_size 25m`).

**Streamdeck und eigene Regler im PLATTENBAU:** Chrome und Edge am PC sprechen ein Streamdeck mit 15 Tasten und einen Arduino im deej-Format direkt an, wenn das Spiel über HTTPS läuft. Einrichten im Spiel unter „🎛 Controller“, Anleitung und Fehlersuche in [docs/controller.md](docs/controller.md).

**Mitspielen im PLATTENBAU:** „🎼 Akkorde“ zeigt die Akkorde der laufenden Platte im Takt, auf Wunsch mit Griffen für Ukulele, Bariton-Ukulele und Gitarre und mit Schlagzeugnoten. Jeder Akkord dauert einen oder zwei Takte. Bei eigenen Dateien hört das Spiel pro Takt einen Dur- oder Mollakkord heraus, das kann auch mal danebenliegen.

**Lichtshow im PLATTENBAU:** Handys werden mit „💡 Als Lampe“ zu Lampen im Takt oder mit festem Licht, und WLED-Lampen im Heimnetz machen über ein kleines Hilfsprogramm mit (`tools/wled-relay.mjs`). Der Gastgeber steuert alles am Lichtpult: Helligkeit und Farbe reagieren auf Beat, Bass, Mitten oder Höhen, auf Wunsch erst ab einer Schwelle. Anleitung in [docs/lichtshow.md](docs/lichtshow.md).

**Mehrere Spielstände:** TIEFER, HÖHER, KRACHKAPELLE, PLATTENBAU und KELLERKINDER haben pro Gastgeber bis zu 12 benannte Spielstände, zum Beispiel einen je Gruppe. Gold und dauerhafte Upgrades aus KELLERKINDER gehören zum Konto und gelten in allen.

**Feste Gruppe:** In TIEFER, HÖHER und KELLERKINDER legt der erste Start fest, wer zu einem Spielstand gehört, damit der Fortschritt nicht auseinanderläuft. Dazu zählen alle, die gerade in der Lobby sind oder dort schon gespielt haben. Danach kommt niemand mehr dazu; für eine andere Gruppe legt der Gastgeber einen neuen Spielstand an.

**Weiterspielen:** KELLERKINDER macht genau an der Stelle weiter, an der alle gegangen sind, mit Ebene, Karten, Leben und Gold. In HÖHER bleiben Angebot und Routen am Hafen gleich. In TIEFER kann ein Neustart nicht mehr dadurch ausgelöst werden, dass jemand geht.

**Spielstände:** liegen im Ordner `save`: `spielstand-….json` je Spielstand, `keller.json` mit Gold und Upgrades, `accounts.db` mit Konten, Freunden und Lobbys und `account-key.json` mit dem Schlüssel für die Anmeldungen. Der Ordner enthält Passwort-Hashes und gehört nicht ins Repository.

## Auf dem Server mit Docker

GitHub Actions testet jeden Push auf `main` und veröffentlicht das Image `ghcr.io/johnnyjack123/lets-play-together` für Intel und ARM. Es ist privat, deshalb braucht der Server einmalig ein GitHub-Token mit dem Recht `read:packages`:

```sh
docker login ghcr.io -u johnnyjack123
docker compose up -d
```

Update: `docker compose pull && docker compose up -d`

`latest` ist immer der neueste Stand. Feste Versionen gibt es als `:1.0.0` und so weiter; sie entstehen aus Git-Tags wie `v1.0.0`.

**Fortschritt mitnehmen:** Server auf dem PC beenden, den Ordner `save` neben die `docker-compose.yml` kopieren, dann starten. Zum Beispiel: `scp -r save docker-compose.yml benutzer@server:spieleabend/`

**Eigene Domain mit HTTPS:** Reverse Proxy auf Port 3000 zeigen lassen, WebSockets erlauben, den Host-Header durchreichen (Caddy macht beides von selbst) und in der `docker-compose.yml` `PUBLIC_URL` und `TRUST_PROXY: "on"` setzen. Dann funktioniert auch das Lenken per Kippen ohne Zertifikatswarnung.

**Tests:** `npm test`

**Weiterentwickeln:** Eine genaue Beschreibung der KRACHKAPELLE steht in [docs/krachkapelle.md](docs/krachkapelle.md), der Aufbau der Menüs in [docs/krachkapelle-menue.md](docs/krachkapelle-menue.md). Was sich geändert hat, steht im Spiel unter „Was ist neu?“.
