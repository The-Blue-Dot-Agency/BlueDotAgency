// Orders portfolio cards for the Work ring so neighbours never come from the same
// project and, where possible, don't share the same kind of card. Same input always
// gives the same order.

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Each pass relaxes the one before: no matching kind two apart, then no matching
// kind side by side, then only no matching project side by side.
const passes = [
  {kinds: true, gap: true},
  {kinds: true, gap: false},
  {kinds: false, gap: false},
];

function clashes(a, b, rules) {
  return a.project.id === b.project.id || (rules.kinds && a.kind === b.kind);
}

function search(order, rest, rules, rand, budget) {
  if (budget.left-- <= 0) return null;
  if (!rest.length) {
    const n = order.length;
    for (let i = 0; i < n; i++) {
      const a = order[i];
      if (clashes(a, order[(i + 1) % n], rules)) return null;
      if (rules.gap && n > 2 && a.kind === order[(i + 2) % n].kind) return null;
    }
    return order;
  }
  // Place the most crowded group first: kinds while kinds matter, else projects.
  const group = (c) => (rules.kinds ? c.kind : c.project.id);
  const counts = {};
  rest.forEach((c) => (counts[group(c)] = (counts[group(c)] || 0) + 1));
  const options = rest
    .map((c) => ({c, r: rand()}))
    .sort((x, y) => counts[group(y.c)] - counts[group(x.c)] || x.r - y.r)
    .map((x) => x.c);
  for (const c of options) {
    const last = order[order.length - 1];
    const before = order[order.length - 2];
    if (last && clashes(last, c, rules)) continue;
    if (rules.gap && before && before.kind === c.kind) continue;
    const found = search(
      [...order, c],
      rest.filter((x) => x !== c),
      rules,
      rand,
      budget,
    );
    if (found) return found;
  }
  return null;
}

// Last resort: deal one card from each project in turn.
function roundRobin(cards) {
  const byProject = new Map();
  cards.forEach((c) => byProject.set(c.project.id, [...(byProject.get(c.project.id) || []), c]));
  const piles = [...byProject.values()];
  const out = [];
  while (out.length < cards.length) piles.forEach((p) => p.length && out.push(p.shift()));
  return out;
}

export function arrangeCards(cards) {
  for (const rules of passes) {
    const found = search([], cards, rules, seeded(7), {left: 20000});
    if (found) return found;
  }
  if (import.meta.env?.DEV) console.warn('Work ring: no clean card order found, dealing cards round robin.');
  return roundRobin(cards);
}
