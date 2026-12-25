# Spieleabend

Eine Sammlung von Browserspielen für 1 bis 16 Leute im selben Netzwerk. Braucht Node.js ab Version 24.

**Starten:** `start.bat` doppelklicken oder `npm ci` und dann `node server.js`. Alle öffnen die angezeigte Adresse oder scannen den QR-Code. Anderer Port: Umgebungsvariable `PORT` setzen.

| Spiel | Worum es geht | Handy | PC |
|---|---|---|---|
| RAUSSCHMISS | Disco-Sumo, wer rausfliegt wirft Tomaten | links Daumen = laufen, rechts tippen = Rammstoß | WASD, Leertaste |
| SCHLANGENGRUBE | Snake gegeneinander, 2 Minuten pro Runde | Daumen ziehen = lenken, weit ziehen = Turbo | Maus oder WASD, Leertaste |
| SCHRÄGLAGE | 3D-Rennen, 3 Strecken pro Pokal | kippen = lenken, rechts tippen = Item, links halten = Bremse | A/D, S, Leertaste |
| TIEFER | Alle graben zusammen ein endloses Loch, mit Skilltree und Bossen | Block antippen, leuchtende Stellen treffen | Klick oder Leertaste, T = Skilltree |
| HÖHER | Luftschiff zum Mond: 4 Stationen, 12 Etappen, gemeinsame knappe Kasse | je Station tippen | Maus, 1 bis 4 = Station |
| KELLERKINDER | Dungeon Crawler im Team: 5 Regionen mit eigenen Bossen, wechselnde Aufgaben, 47 Karten, Händler, Altar, dauerhafte Upgrades | Daumen = laufen, rechts Fähigkeit und Rolle | WASD, E, Leertaste |
| KRACHKAPELLE | Gemeinsamer Loop aus fünf Instrumenten, Soundboard und Publikumswünsche | Felder antippen oder ziehen | Maus, 1 bis 0 = Soundboard |

**Kippen zum Lenken:** Handys geben den Bewegungssensor nur über HTTPS frei. Der Server bietet das auf Port 3443 mit einem selbst erzeugten Zertifikat an, deshalb kommt einmal pro Serverstart eine Browserwarnung.

**Handy kommt nicht drauf?** Node.js in der Windows-Firewall für private Netzwerke zulassen. Gäste-WLANs trennen Geräte oft voneinander.

**Es ruckelt?** Unten links steht die reine Netzwerkzeit zwischen Gerät und Server-PC. Dauerhaft über 30 ms: Server-PC per Kabel anschließen, sonst PC und Handys ins 5-GHz-WLAN bringen.

**Konten:** Oben auf der Startseite anmelden, dann gehört der Fortschritt zum Konto und ist auf jedem Gerät da. Ohne Konto wirst du nur am Namen wiedererkannt. Wer schon gespielt hat, tritt nach dem Anmelden einmal mit dem bisherigen Spielernamen bei, dann wandert der alte Fortschritt ins Konto. Technik: [Better Auth](https://better-auth.com) mit SQLite. Passwort vergessen: `node tools/reset-password.js "Name"` (im Container: `docker exec -u node spieleabend node tools/reset-password.js "Name"`).

**Admin:** Beim allerersten Start legt der Server das Konto `admin` an und schreibt das Passwort einmalig in die Ausgabe (im Container: `docker logs spieleabend`). Unter `/konto` kann der Admin die Registrierung öffnen und schließen und Einladungscodes erzeugen, die für genau ein Konto gelten. Passwort verpasst: siehe oben, mit dem Namen `admin`.

**Freunde und Lobbys:** Unter `/freunde` Leute über ihren Kontonamen anfragen, sehen, wer gerade spielt, und Lobbys aufmachen: eigene Runden neben der öffentlichen, nur für Freunde oder für alle mit dem Link. Jede Lobby hat ihren eigenen Spielstand, nur Gold und dauerhafte Upgrades aus KELLERKINDER gelten überall.

**Spielstände:** liegen im Ordner `save`: eine Datei pro Spiel und Lobby, `accounts.db` mit Konten, Freunden und Lobbys und `account-key.json` mit dem Schlüssel für die Anmeldungen. Der Ordner enthält Passwort-Hashes und gehört nicht ins Repository.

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
