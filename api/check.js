// Is the draw fair? Pass or fail only: reads the draw, changes nothing, returns no names.
import { route, getConfig, getJSON, keys } from '../lib/store.js';
export default route(async () => {
  const c = await getConfig(), pairs = await getJSON(keys.pairs);
  if (!pairs) return { started: false };
  const team = c.roster.map((n) => n.toLowerCase()), givers = Object.keys(pairs), to = Object.values(pairs).map((n) => n.toLowerCase());
  const tests = {
    onePerson: givers.every((g) => !!pairs[g]),
    nobodySelf: givers.every((g) => pairs[g].toLowerCase() !== g),
    receivedOnce: new Set(to).size === to.length && to.every((n) => givers.includes(n)),
    onlyTeam: givers.every((g) => team.includes(g)),
  };
  return { started: true, pass: Object.values(tests).every(Boolean), tests, inDraw: givers.length, waiting: team.filter((n) => !givers.includes(n)).length };
});
