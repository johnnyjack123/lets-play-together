/** Difficulty levels that the host can choose for every game. Games keep the index as `difficulty`. */
export const DIFFICULTIES = ['Leicht', 'Normal', 'Schwer', 'Albtraum'];

/** Index of the difficulty that applies until the host chooses another one. */
export const NORMAL = 1;

/** What the difficulty changes in each game, for the lobby. */
export const DIFFICULTY_TEXTS = {
  rausschmiss: 'Wie schnell und schlau die Bots sind. Ohne Bots ändert sich nichts.',
  snake: 'Wie schnell und schlau die Bots sind. Ohne Bots ändert sich nichts.',
  rennen: 'Wie schnell die Bots fahren. Ohne Bots ändert sich nichts.',
  tiefer: 'Schwerer heißt: härtere Erde und weniger Zeit für Bosse, dafür mehr Gold.',
  kapelle: 'Schwerer heißt: weniger Zeit für Wünsche und mehr Fans, die gehen, dafür bringen Wünsche mehr.',
  platten: 'Schwerer heißt: Die Stimmung kippt schneller und Wünsche haben weniger Zeit, dafür kommen mehr Gäste.',
  hoeher: 'Schwerer heißt: mehr Gegner und Lecks, und Treffer tun dem Schiff mehr weh.',
  keller: 'Schwerer heißt: Gegner halten mehr aus und schlagen fester zu, dafür gibt es mehr Gold.',
};
