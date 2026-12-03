// Which log kinds count as "deep work" (goodput). Everything else is traffic that
// interrupts it. Each switch away from deep work costs SWITCH_COST minutes of refocus.
export const KINDS = { deep: true, shallow: false, scroll: false, ping: false, ai: false, meet: false };
export const SWITCH_COST = 5;

export function computeStats(logs) {
  let total = 0, deep = 0, switches = 0;
  logs.forEach((l, i) => {
    total += l.minutes;
    if (KINDS[l.kind]) deep += l.minutes;
    const prev = logs[i - 1];
    if (prev && KINDS[prev.kind] && !KINDS[l.kind]) switches++;
  });
  const lost = Math.min(switches * SWITCH_COST, deep);
  return {
    totalMinutes: total,
    deepMinutes: deep,
    switches,
    goodput: total ? (deep - lost) / total : 0,
    packetLoss: total ? lost / total : 0,
  };
}
