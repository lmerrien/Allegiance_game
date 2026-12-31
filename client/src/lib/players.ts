// Stand-in player names for the Vassals book until players sign in with their own: one per realm, the same for everyone.
const NAMES = ('Duncan Osric Edwin Aldric Gareth Magnus Wulfric Leofric Harald Godwin Edmund Cuthbert Baldwin Rowena Thora Hereward Sigrid Robert Isabeau Gautier ' +
  'Amaury Cedric Rowan Hilda Clothilde Rollo Hugues Oswin Mildred Alwyn Philippa Thibault Conan Aveline Renaud Ethel Bran Eudes Foulques Martin Yolande Raoul Piran ' +
  'Eudo Alienor Savary Bertrand Guigues Odilon Helie Guilhem Sancho').split(' ');
export const playerName = (keys: string, who: string) => NAMES[Math.max(0, keys.indexOf(who)) % NAMES.length];
