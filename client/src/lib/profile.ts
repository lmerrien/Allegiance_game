// The deployment's profile (demo, test or a real game): fetched once when the page opens, then read everywhere.
// Until it arrives, and if the server is too old to know it, everything is on (the behaviour before profiles).
import { api, type Feature, type Profile } from './api';

let P: Profile = {
  name: 'game', label: null, splash: 'demo', zoom: true, tips: true, restart: true,
  features: { banner: true, claim: true, build: true, disband: true, lower: true, pledge: true, letters: true, agreements: true, agreementMoney: false, raise: true },
  props: { book: 'grey', scroll: 'grey', pile: 'grey', clock: 'on', chest: 'on' },
};

export async function loadProfile(): Promise<Profile> {
  try { P = await api.profile(); } catch { /* serveur ancien ou injoignable: on garde tout ouvert */ }
  return P;
}
export const profile = (): Profile => P;
/** Is this chip, order or act open in this deployment? */
export const can = (f: Feature): boolean => P.features?.[f] !== false;
