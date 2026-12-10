// Place names of the land, after the medieval regions, shires and counties of England and France.
// A province is named after its building; a land title reads "Baron of <name>"; a realm is known by the place of its highest title.
'use strict';

// North to south, as on a map of England. The north-west of the board takes these.
const ENGLISH = ['Lothian', 'Bernicia', 'Northumbria', 'Deira', 'Cumbria', 'Westmorland', 'Craven', 'Elmet', 'Holderness', 'Lindsey',
  'Mercia', 'Rutland', 'Hwicce', 'Norfolk', 'Huntingdon', 'Suffolk', 'Essex', 'Wiltshire', 'Wessex', 'Kent', 'Surrey', 'Sussex',
  'Somerset', 'Dorset', 'Devon', 'Cornwall'];
// North to south, as on a map of France. The south-east of the board takes these.
const FRENCH = ['Flanders', 'Artois', 'Ponthieu', 'Picardy', 'Vermandois', 'Normandy', 'Vexin', 'Valois', 'Champagne', 'Brittany',
  'Perche', 'Maine', 'Blois', 'Anjou', 'Touraine', 'Nivernais', 'Berry', 'Burgundy', 'Poitou', 'Saintonge', 'Limousin', 'Forez',
  'Auvergne', 'Périgord', 'Aquitaine', 'Gascony'];
// For buildings raised later (garrisons, castles): the engine takes the first one not in use, in a fixed shuffled order.
const SPARE = ['Furness', 'Kendal', 'Tynedale', 'Redesdale', 'Cleveland', 'Ryedale', 'Hallamshire', 'Richmondshire', 'Wirral', 'Arden',
  'Chiltern', 'Weald', 'Purbeck', 'Galloway', 'Gwynedd', 'Gwent', 'Powys', 'Dyfed', 'Hampshire', 'Berkshire',
  'Lorraine', 'Provence', 'Armagnac', 'Béarn', 'Bigorre', 'Foix', 'Quercy', 'Rouergue', 'Angoumois', 'Hainaut', 'Brabant',
  'Bourbonnais', 'Barrois', 'Évreux', 'Alençon', 'Dreux', 'Boulogne', 'Gâtinais', 'Sologne', 'Beauce', 'Brie', 'Lyonnais',
  'Dauphiné', 'Velay', 'Gévaudan', 'Marche', 'Aunis', 'Cotentin', 'Hurepoix', 'Bessin'];
const ALL = ENGLISH.concat(FRENCH, SPARE);

/** The name a realm is known by: the place of its highest title (a land title names a province, a higher one its seat). */
function realmName(state, key) {
  const T = (state && state.led && state.led.titles) || {};
  let best = null, bk = null;
  for (const k of Object.keys(T)) {
    const t = T[k]; if (t.holder !== key) continue;
    if (!best || t.rank > best.rank || (t.rank === best.rank && +k < +bk)) { best = t; bk = k; }
  }
  if (best) return String(best.name).replace(/^\S+ of /, '');
  const st = ((state && state.structures) || []).find((s) => s.owner === key && s.name);
  return st ? st.name : key;
}

module.exports = { ENGLISH, FRENCH, SPARE, ALL, realmName };
