export function normalize(value) {
  return value.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

// Index fields 5–14 are five English/French pairs. Metadata and minister codes stay outside trends.
const fields = { title:5, issue:7, response:9, background:11, extra:13 };
function bucket(label) { return { label, total:0, counts:[0,0] }; }
function count(group, hits) {
  group.total++;
  hits.forEach((hit,i) => { if (hit) group.counts[i]++; });
}

export function analyze(rows, state) {
  const indices = (state.scope === "all" ? Object.values(fields) : [fields[state.scope]])
    .map(n => n + Number(state.language === "fr"));
  const phrases = [state.phrase, state.second].map(normalize);
  const periods = new Map(), institutions = new Map();
  const sides = [bucket("Before"), bucket("From cutoff")], overall = bucket("All dates");
  const matches = [];
  let first = "", last = "";
  for (const [row, text] of rows) {
    if (!row.date || (state.department && row.org !== state.department) || !indices.some(i => text[i])) continue;
    const period = row.date.slice(0, state.interval === "month" ? 7 : 4);
    if (!first || row.date < first) first = row.date;
    if (!last || row.date > last) last = row.date;
    const hits = phrases.map(q => Boolean(q && indices.some(i => text[i].includes(" "+q+" "))));
    if (!periods.has(period)) periods.set(period,bucket(period));
    if (!institutions.has(row.org)) institutions.set(row.org,{...bucket(row.institution || "Unlisted"),code:row.org});
    const side = Number(row.date >= state.cutoff);
    for (const group of [overall,periods.get(period),institutions.get(row.org),sides[side]]) count(group,hits);
    if (!(state.term ? hits[Number(state.term)-1] : hits.some(Boolean))) continue;
    if (state.period && period !== state.period) continue;
    if (state.side && String(side+1) !== state.side) continue;
    matches.push({row,hits});
  }
  const rank = g => g.counts[0]+g.counts[1];
  return {overall, sides, first, last, matches,
    periods:[...periods.values()].sort((a,b)=>a.label.localeCompare(b.label)),
    institutions:[...institutions.values()].filter(rank).sort((a,b)=>rank(b)-rank(a)).slice(0,5)};
}

// Map normalized tokens back to original offsets. Never interpret user text as a pattern or HTML.
export function spans(text, phrases) {
  const words = [...text.matchAll(/[\p{L}\p{N}\p{M}]+/gu)].map(m=>({word:normalize(m[0]),start:m.index,end:m.index+m[0].length}));
  const ranges = [];
  for (const phrase of phrases.map(normalize).filter(Boolean)) {
    const tokens = phrase.split(" ");
    words.forEach((w,i)=>{
      if (tokens.every((token,j)=>words[i+j]?.word===token)) ranges.push([w.start,words[i+tokens.length-1].end]);
    });
  }
  const merged = [];
  for (const span of ranges.sort((a,b)=>a[0]-b[0])) {
    const last = merged.at(-1);
    if (last && span[0] < last[1]) last[1] = Math.max(last[1],span[1]);
    else merged.push(span);
  }
  return merged;
}

// Results are ordered by period. On a tie retain the earliest supplied date.
export function mostNotes(periods, index) {
  let best = null;
  for (const g of periods) {
    if (g.counts[index] > (best?.counts[index] || 0)) best = g;
  }
  return best;
}
