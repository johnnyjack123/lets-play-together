import { nav } from './nav.js';
import { styles } from './styles.js';

/** Versions of the music game, newest first: number, date, title and changes by topic. New versions go on top. */
export const CHANGES = [
  {
    version: '2.8.0', date: '26. Dezember 2026', title: 'Noten fürs Schlagzeug',
    topics: { 'Akkorde und Song': ['Unter „Tabs anzeigen“ gibt es jetzt auch 🥁 Schlagzeug: euer Beat als Noten, mit einem Zeiger, der mitläuft.'] },
  },
  {
    version: '2.6.0', date: '26. Dezember 2026', title: 'Im Takt bleiben',
    topics: {
      'Akkorde und Song': ['Der Akkord, der gerade spielt, leuchtet heller und füllt sich von links nach rechts. Unten zählt eine Leiste die Schläge mit und zeigt den nächsten Akkord.'],
    },
  },
  {
    version: '2.5.0', date: '26. Dezember 2026', title: 'Griffe für echte Saiten',
    topics: {
      'Akkorde und Song': [
        '„Tabs anzeigen“ auf der Seite Akkorde: Unter eurer Folge steht, welche Saiten du greifen musst, für Ukulele, Bariton-Ukulele und Gitarre, auch gleichzeitig.',
        'Die Griffe folgen der Tonart, und der Akkord, der gerade spielt, ist umrandet. Die Auswahl gilt nur für dich.',
      ],
    },
  },
  {
    version: '2.4.0', date: '26. Dezember 2026', title: 'Das Akkordstudio zieht ein',
    topics: {
      'Neue Menüs': [
        'Alles ist mit einem Tipp erreichbar: oben die Teile, unten fünf Instrumente und fünf Seiten.',
        'Am PC steht der Mischer immer links, und jede wichtige Funktion hat eine Taste. Sie steht auf dem Knopf.',
        '↶ Rückgängig nimmt deine eigenen Änderungen zurück. Töne der anderen bleiben, wie sie sind.',
        'Stile wählst du direkt aus, statt sie durchzuschalten.',
      ],
      'Akkorde und Song': [
        'Eigene Akkordfolgen mit bis zu acht Akkorden, in jeder Tonart, in Dur oder Moll. Was gut passt, leuchtet gelb.',
        'Bis zu acht Teile (A bis H), die ihr zu einem Song aneinanderreiht. Das Umschalten passiert immer am Taktanfang.',
        'Teil oder Song als WAV-Datei speichern.',
      ],
      'Töne und Klang': [
        'Variieren, auffüllen, ausdünnen, verschieben, halbes und doppeltes Tempo je Instrument.',
        'Kurven: Wellen formen Melodien, und du hörst jede Bewegung sofort.',
        'Klang selbst einstellen: Tempo, Swing, Echo, Hall, Filter und Klangfarben. Eigene Stile lassen sich speichern.',
        'Mischer mit Lautstärke, Solo und Schutz vor dem großen Würfel. In die kleinen Raster kannst du direkt hineinzeichnen.',
      ],
      Publikum: [
        'Neun neue Wünsche, zum Beispiel nach Dur, Jazz, Kirchenhall oder einem Solo.',
        'Für den DROP reicht jetzt mehr als die Hälfte der Band. Ein vergessenes Handy hält ihn nicht mehr auf.',
      ],
      'Gut zu wissen': ['Alte Spielstände laufen weiter: Euer Loop wird zu Teil A, Fans und Akkorde bleiben.'],
    },
  },
  {
    version: '2.2.1', date: '26. Dezember 2026', title: 'Schwierigkeit',
    topics: { Publikum: ['Vier Schwierigkeiten: weniger Zeit für Wünsche und mehr Verlust, dafür mehr Fans je Wunsch.'] },
  },
  {
    version: '2.1.0', date: '26. Dezember 2026', title: 'Chat',
    topics: { Zusammenspiel: ['Chat der Lobby direkt im Spiel (Taste C). Er liegt über der Bühne und verdeckt das Raster nicht.'] },
  },
  {
    version: '2.0.0', date: '26. Dezember 2026', title: 'Lobbys und Spielstände',
    topics: { Zusammenspiel: ['Gespielt wird in Lobbys mit Freunden.', 'Mehrere benannte Spielstände, zum Beispiel einer je Gruppe.'] },
  },
  {
    version: '1.0.0', date: '26. Dezember 2026', title: 'Der erste Auftritt',
    topics: {
      Musik: ['Gemeinsamer Loop mit 16 Schritten für Beat, Bass, Tasten, Melodie und Zoo.', 'Fünf Stile von Lo-Fi bis Dschungel, zwölf Geräusche auf dem Board.'],
      Publikum: ['22 Wünsche, acht Bühnen von der Garage bis zum Mond und der DROP.'],
    },
  },
];

const entry = ({ version, date, title, topics }) => `<article>
<header><h2>${version}</h2><p>${title}<small>${date}</small></p></header>
${Object.entries(topics).map(([topic, list]) => `<h3>${topic}</h3><ul>${list.map((text) => `<li>${text}</li>`).join('')}</ul>`).join('\n')}
</article>`;

/** Page with the history of the music game. */
export const changesPage = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>KRACHKAPELLE: Was ist neu?</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='15' fill='%2339e0c8'/%3E%3C/svg%3E">
<style>${styles}
:root { --theme: #39e0c8; }
html, body { height: auto; min-height: 100vh; overflow: auto; touch-action: auto; user-select: text; -webkit-user-select: text; }
main { width: min(720px, 100%); margin: auto; padding: 22px 18px 50px; }
main h1 { transform: none; font-size: clamp(30px, 8vw, 56px); text-shadow: 0 .06em 0 #0b6b70; margin-bottom: 26px; }
article { background: #150e33; border-radius: 22px; padding: 18px 20px; margin-bottom: 16px; }
article header { display: flex; gap: 14px; align-items: center; }
article h2 { background: var(--theme); color: #042a2b; border-radius: 12px; padding: 6px 12px; font-size: 18px; }
article header p { font-size: 19px; font-weight: 700; line-height: 1.25; } article small { display: block; font-size: 13px; font-weight: 400; color: #c3bde6; }
article h3 { font-size: 14px; color: var(--theme); margin: 16px 0 6px; }
article ul { padding-left: 20px; } article li { line-height: 1.5; font-size: 15px; margin-bottom: 4px; }
</style>
</head>
<body>
${nav('/kapelle/neues')}
<main>
<h1 class="big">Was ist neu in der KRACHKAPELLE?</h1>
${CHANGES.map(entry).join('\n')}
</main>
<script src="/social.js"></script>
</body>
</html>
`;
