// Sample allegiances for trying the tree of the Vassals book (test profile, set up by Restart): vassal seat -> liege seat, by place name.
// Essex (U) has vassals on two levels and no liege; Wiltshire (V) holds of Wessex, beside other branches.
const TREE = {
  Hwicce: 'Essex', Suffolk: 'Essex', Mercia: 'Hwicce', Rutland: 'Hwicce',
  Wiltshire: 'Wessex', Kent: 'Wessex', Surrey: 'Wessex', Sussex: 'Kent', Ponthieu: 'Sussex', Somerset: 'Wiltshire',
};
module.exports = function sampleTree(state) {
  const T = state.led.titles, byPlace = {};
  for (const k of Object.keys(T)) if (T[k].rank === 0) byPlace[String(T[k].name).replace(/^\S+ of /, '')] = k;
  for (const [vassal, liege] of Object.entries(TREE)) {
    const v = byPlace[vassal], l = byPlace[liege];
    if (v && l && T[v].parent == null) T[v].parent = +l;
  }
};
