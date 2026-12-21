import {spans, normalize, mostNotes} from "./trends.mjs";
const $ = name => document.getElementById(name);
const query = $("query");
const dialog = $("dialog");
const results = $("results");
for (const id of ["phrase","query"]) {
  $("jump-" + id).onclick = () => {
    $(id).focus({preventScroll:true});
    $(id).scrollIntoView({block:"center"});
  };
}
const initial = new URLSearchParams(location.hash.slice(1));
const selected = new Map();
const detailsCache = new Map();
const format = new Intl.NumberFormat("en-CA");
const limit = 12;
let current = 0;
let total = 0;
let page = 0;
let manifest;
let worker;
let linked = initial.get("record");
let inputTimer;
let detailRequest = 0;

function el(tag, text, style) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (style) node.className = style;
  return node;
}

function button(text, run, style) {
  const node = el("button", text, style);
  node.type = "button";
  node.addEventListener("click", run);
  return node;
}

function link(text, href) {
  const node = el("a", text);
  node.href = href;
  node.target = "_blank";
  node.rel = "noopener noreferrer";
  return node;
}

function dateLabel(value) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value.slice(0, 10))) return "Date unavailable";
  return value.slice(0, 10);
}

let readingLanguage = initial.get("language") || initial.get("lang") || "en";
let highlighting = initial.has("phrase");
function title(row, preferred=readingLanguage) {
  const language = preferred === "fr" ? 1 : 0;
  return row.titles[language] || row.titles[1 - language] || row.ref || "Untitled record";
}

function search(updateUrl = true) {
  if (!worker) return;
  $("clear-query").hidden = !query.value;
  const filters = Object.fromEntries(["org", "year", "category", "lang"].map(key => [key, $(key).value]));
  const parameters = new URLSearchParams();
  if (query.value.trim()) parameters.set("q", query.value.trim());
  for (const [k, value] of Object.entries(filters)) if (value && (k !== "lang" || value !== "en")) parameters.set(k, value);
  if (linked) parameters.set("record", linked);
  const hash = parameters.toString();
  if (updateUrl) history.replaceState(null, "", hash ? `#${hash}` : location.pathname + location.search);
  worker.postMessage({ type: "search", revision: ++current, query: query.value, ...filters, page, limit, record: linked });
}

function refresh() {
  clearTimeout(inputTimer);
  page = 0;
  linked = null;
  search();
}

function renderMetadata(data) {
  manifest = data;
  $("record-count").textContent = format.format(data.count);
  $("institutions").textContent = `${format.format(data.institutions)} institutions`;
  $("record-date").textContent = data.latest ? `Most recent dated record: ${dateLabel(data.latest)}` : "";
  $("provenance").textContent = `Snapshot built ${dateLabel(data.generated)}. ${data.modified ? `Source file last modified ${dateLabel(data.modified)}.` : "Publisher modification date unavailable."}`;
  $("chips").replaceChildren(...data.chips.map(value => button(value, () => { query.value = value; refresh(); query.focus(); }, "chip")));
}

function options(element, values) {
  for (const [value, label] of values) {
    const option = el("option", label);
    option.value = value;
    element.append(option);
  }
  const fromUrl = initial.get(element.id);
  if (fromUrl && [...element.options].some(option => option.value === fromUrl)) element.value = fromUrl;
}

function sourceFor(row) {
  if (row.org && row.ref) return new URL(`record/${encodeURIComponent(row.org + "," + row.ref)}`, manifest.sourceSearch).href;
  const url = new URL(manifest.sourceSearch);
  url.searchParams.set("search_text", row.ref || title(row));
  return url.href;
}

function atipFor(row) {
  const params = new URLSearchParams({ q: row.ref ? `"${row.ref}"` : title(row).slice(0, 180) });
  if (row.org) params.set("institution", row.org);
  return `https://coolcode.ca/atip/#${params}`;
}

function displayMeta(row) {
  const when = row.date || (row.dateText ? `Source date: ${row.dateText}` : "Date unavailable");
  return [row.ref, row.institution || "Institution unavailable", when].filter(Boolean).join(" · ");
}

function card(row) {
  const article = el("article", null, "result");
  article.append(el("p", displayMeta(row), "meta"), el("h3", title(row, $("lang").value)));
  const language = $("lang").value === "fr" ? 1 : 0;
  const preview = row.previews[language] || row.previews[1 - language];
  if (preview) article.append(el("p", preview, "summary"));
  const actions = el("div", null, "actions");
  actions.append(button("Read record", () => { readingLanguage=$("lang").value; highlighting=false; openRecord(row); }, "primary"));
  if (manifest.compare) {
    const compare = button(selected.has(row.id) ? "Selected ✓" : "Select for comparison", () => {
      highlighting=false; readingLanguage=$("lang").value;
      if (selected.has(row.id)) selected.delete(row.id);
      else if (selected.size < 2) selected.set(row.id, row);
      updateCompare();
    });
    compare.dataset.compare = row.id;
    compare.setAttribute("aria-label", `Select ${row.ref || title(row)} for comparison`);
    actions.append(compare);
  }
  article.append(actions);
  return article;
}

function render(data) {
  total = data.count;
  $("status").textContent = `${format.format(total)} ${manifest.recordLabel}`;
  results.replaceChildren(...data.pageRows.map(card));
  if (!total) {
    const empty = el("article", null, "result");
    empty.append(el("h3", "No matching records"), el("p", "Try a shorter phrase, another institution, or a term in French."), button("Clear all filters", reset));
    results.append(empty);
  }
  const pages = Math.ceil(total / limit);
  $("pagination").hidden = pages <= 1;
  $("page-info").textContent = `Page ${page + 1} of ${Math.max(pages, 1)}`;
  $("previous").disabled = page === 0;
  $("next").disabled = page + 1 >= pages;
  updateCompare();
  if (linked) {
    if (data.linked) { readingLanguage=initial.get("language") || $("lang").value; openRecord(data.linked); }
    else $("status").textContent += " · The linked record is unavailable in this snapshot.";
    linked = null;
  }
}

function updateCompare() {
  $("compare-tray").hidden = !selected.size;
  $("compare-status").textContent = selected.size === 2 ? "Two notes selected" : "Select one more note to compare";
  $("compare-open").disabled = selected.size !== 2;
  for (const b of document.querySelectorAll("[data-compare]")) {
    const included = selected.has(b.dataset.compare);
    b.textContent = included ? "Selected ✓" : "Select for comparison";
    b.setAttribute("aria-pressed", String(included));
    b.disabled = !included && selected.size === 2;
  }
}

function failure() {
  $("trend-status").textContent = "Interactive search could not load. Browse the published comparisons above or reload to try again.";
  $("status").textContent = "The search snapshot could not be loaded.";
  const panel = el("article", null, "result");
  panel.append(el("p", "Try loading again, or search the government portal while this snapshot is unavailable."),
    button("Retry", () => location.reload()));
  results.replaceChildren(panel);
}

async function getDetails(row) {
  if (!detailsCache.has(row.detail)) {
    const url = new URL(`./data/${row.detail}`, import.meta.url);
    const response = await fetch(url, { signal: AbortSignal.timeout(45000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    const blob = new Blob([bytes]);
    const text = await (bytes[0] === 31 && bytes[1] === 139 ? new Response(blob.stream().pipeThrough(new DecompressionStream("gzip"))).text() : blob.text());
    if (detailsCache.size >= 6) detailsCache.delete(detailsCache.keys().next().value);
    detailsCache.set(row.detail, JSON.parse(text));
  }
  return detailsCache.get(row.detail)[row.id] || [];
}

function writeSections(card, sections) {
  const fr = readingLanguage === "fr";
  for (const [label, en, french] of sections) {
    const text = (fr ? french : en) || (fr ? en : french);
    if (!text) continue;
    const box = el("section", null, "detail-section");
    const fallback = fr && !french && en ? " (English source)" : !fr && !en && french ? " (French source)" : "";
    const content = el("p", null, "detail-text");
    let end = 0;
    if (highlighting && !fallback) {
      for (const [a,b] of spans(text,[state.phrase,state.second])) {
        content.append(text.slice(end,a),el("mark",text.slice(a,b)));
        end = b;
      }
    }
    content.append(text.slice(end));
    box.append(el("h3", label + fallback), content);
    card.append(box);
    const hit = box.querySelector("mark");
    if (hit) {
      const jump = button("First match in " + label.toLowerCase(), () => {
        hit.tabIndex=-1;
        hit.focus();
        hit.scrollIntoView({block:"center"});
      }, "chip");
      card.insertBefore(jump,card.querySelector(".detail-section"));
    }
  }
}

function dialogShell(heading) {
  const token = ++detailRequest;
  $("detail-heading").textContent = heading;
  const body = $("detail-body");
  body.replaceChildren();
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  return [token, body];
}

function recordHeader(row, container, heading) {
  if (heading) container.append(el("h3", title(row)));
  container.append(el("p", displayMeta(row), "meta"), link("Find the original disclosure ↗", sourceFor(row)));
}

async function openRecord(row) {
  const [token, body] = dialogShell(title(row));
  recordHeader(row, body, false);
  const links = el("p", null, "actions");
  const share = new URL(location.href);
  if (highlighting) share.hash = trendParams();
  else if (share.hash.includes("phrase=")) share.hash = "";
  const params = new URLSearchParams(share.hash.slice(1));
  params.delete("pair");
  params.set("record", row.id);
  params.set(highlighting ? "language" : "lang",readingLanguage);
  share.hash = params.toString();
  const copy = button("Copy record link", async () => {
    try { await navigator.clipboard.writeText(share.href); copy.textContent = "Link copied"; }
    catch { links.append(el("span", share.href)); }
  });
  links.append(copy, link("Look for related ATI files ↗", atipFor(row)));
  body.append(links);
  const loading = el("p", "Loading original text…", "small");
  body.append(loading);
  try {
    const sections = await getDetails(row);
    if (token !== detailRequest) return;
    loading.remove();
    writeSections(body, sections);
  } catch {
    if (token === detailRequest) loading.textContent = "Original text unavailable here. Use the official source link above.";
  }
}

async function compare(pair) {
  if (pair.length !== 2) return;
  const [token, body] = dialogShell("Compare prepared notes");
  const grid = el("div", null, "comparison");
  const params = highlighting ? trendParams() : new URLSearchParams({lang:readingLanguage});
  params.set("pair",pair.map(r=>r.id).join(","));
  body.append(copyButton("Copy side-by-side link",()=>location.href.split("#")[0]+"#"+params),grid);
  await Promise.allSettled(pair.map(async row => {
    const column = el("article");
    recordHeader(row, column, true);
    grid.append(column);
    try {
      const sections = await getDetails(row);
      if (token === detailRequest) writeSections(column, sections);
    } catch { column.append(el("p", "Full text unavailable.")); }
  }));
}

function reset() {
  query.value = "";
  for (const id of ["org", "year", "category"]) $(id).value = "";
  refresh();
  query.focus();
}

query.value = (initial.get("q") || "").slice(0, 240);
if (initial.get("lang") === "fr") $("lang").value = "fr";
$("search-form").addEventListener("submit", event => { event.preventDefault(); refresh(); });
query.addEventListener("input", () => {
  clearTimeout(inputTimer);
  inputTimer = setTimeout(refresh, 60);
});
$("clear-query").addEventListener("click", () => { query.value = ""; refresh(); query.focus(); });
for (const id of ["org", "year", "category", "lang"]) $(id).addEventListener("change", refresh);
$("reset").addEventListener("click", reset);
$("compare-open").addEventListener("click", () => compare([...selected.values()]));
$("compare-clear").addEventListener("click", () => { selected.clear(); updateCompare(); });
$("previous").addEventListener("click", () => { if (page) { page--; search(); } });
$("next").addEventListener("click", () => { if ((page + 1) * limit < total) { page++; search(); } });
dialog.addEventListener("close", () => detailRequest++);
try {
  worker = new Worker(new URL("./worker.mjs", import.meta.url), { type: "module" });
  worker.addEventListener("error", failure);
  worker.addEventListener("message", ({ data }) => {
    if (data.type === "metadata") { renderMetadata(data.metadata); setupTrends(); }
    if (data.type === "progress") {
      $("status").textContent = `Loaded ${format.format(data.count)} of ${format.format(data.total)} records…`;
      $("trend-status").textContent=$("status").textContent;
    }
    if (data.type === "ready") {
      options($("org"), data.orgs.sort((a, b) => a[1].localeCompare(b[1])));
      options($("year"), data.years.sort().reverse().map(year => [year, year]));
      options($("category"), data.categories.sort().map(category => [category, category]));
      $("category-label").hidden = !data.categories.length;
      options($("department"), data.orgs);
      search(false);
      runTrend(false);
      if (initial.has("q") || initial.has("org") || initial.has("year")) $("research").scrollIntoView();
    }
    if (data.type === "trend" && data.revision === trendRevision) renderTrend(data);
    if (data.type === "results" && data.revision === current) render(data);
    if (data.type === "error") failure();
  });
} catch { failure(); }

const controls = ["phrase","second","language","scope","interval","department","cutoff"];
let state = {}, drill = Object.fromEntries(["period","side","term"].map(k=>[k,initial.get(k)||""]));
let trendRevision=0, offset=0, pendingPair=initial.get("pair")?.split(",").slice(0,2);
$("tray-home").append($("compare-tray"));
function copyButton(label, url) {
  const b=button(label,async()=>{
    try { await navigator.clipboard.writeText(url()); b.textContent="Link copied"; }
    catch { b.after(el("p",url(),"copy-url")); }
  });
  return b;
}
function trendParams() {
  return new URLSearchParams(Object.entries({...state,...drill}).filter(([,v])=>v));
}
$("share-trend").replaceWith(copyButton("Copy trend link",()=>location.href.split("#")[0]+"#"+trendParams()));
function setupTrends() {
  const [,a,b,lang]=manifest.pairs[0];
  $("phrase").value=initial.get("phrase") || a;
  $("second").value=initial.has("phrase") ? initial.get("second") || "" : b;
  $("language").value=initial.get("language")==="fr" ? "fr" : initial.has("language") ? "en" : lang;
  $("cutoff").value=initial.get("cutoff") || manifest.cutoff;
  for (const id of ["scope","interval"]) if ([...$(id).options].some(o=>o.value===initial.get(id))) $(id).value=initial.get(id);
  for (const [,first,second,language] of manifest.pairs) {
    $("examples").append(button(first+" / "+second,()=>{
      $("phrase").value=first;
      $("second").value=second;
      $("language").value=language;
      $("scope").value="response";
      $("department").value="";
      $("interval").value="year";
      $("cutoff").value=manifest.cutoff;
      restart();
    },"chip"));
  }
}
function runTrend(update=true) {
  state=Object.fromEntries(controls.map(k=>[k,$(k).value.trim()]));
  if (!normalize(state.phrase) || !state.cutoff) {
    $("trend-status").textContent="Enter a first phrase and a valid cutoff date.";
    $("analysis").hidden=true;
    return;
  }
  if (!worker) return;
  $("trend-status").textContent="Finding notes in the selected text…";
  if (update) history.replaceState(null,"","#"+trendParams());
  worker.postMessage({type:"trend",revision:++trendRevision,state:{...state,...drill},offset,pair:pendingPair});
}
function restart() { drill={}; offset=0; runTrend(); }
$("trend-form").onsubmit=e=>{ e.preventDefault(); restart(); };
for (const k of controls.slice(2)) $(k).onchange=restart;
function narrow(filter) {
  drill=filter; offset=0; runTrend();
  $("matches").focus();
}
$("all-matches").onclick=()=>narrow({});
function bars(group,filter,max) {
  const line=el("div",null,"bar-row");
  line.append(el("strong",group.label));
  const series=el("div");
  [state.phrase,state.second].forEach((q,i)=>{
    if (!normalize(q)) return;
    const count=group.counts[i], rate=group.total ? count/group.total : 0;
    const label=group.total ? (rate*100).toFixed(1)+"% · "+count+" / "+group.total : "No eligible notes";
    const bar=button(q+" · "+label,()=>narrow({...filter,term:String(i+1)}),"bar series"+i);
    bar.style.setProperty("--width",max ? (100*rate/max)+"%" : "0%");
    bar.disabled=!count;
    bar.setAttribute("aria-label",group.label+", "+q+", "+label);
    bar.title=q+" · "+label;
    series.append(bar);
  });
  line.append(series);
  return line;
}
function renderTrend(data) {
  $("preview").hidden=true;
  $("analysis").hidden=false;
  const group=data.overall;
  $("trend-status").textContent=group.total
    ? format.format(group.total)+" eligible notes · "+data.first+" to "+data.last+" · Dates and coverage vary by institution."
    : "No dated notes have searchable text for these filters. Try another field or institution.";
  const legend=[state.phrase,state.second].map((q,i)=>normalize(q) ? button(q+" · "+group.counts[i]+" notes",()=>narrow({term:String(i+1)}),"key series"+i) : null).filter(Boolean);
  $("legend").replaceChildren(...legend);
  const jumps = [];
  [state.phrase, state.second].forEach((phrase,i) => {
    const period = normalize(phrase) && mostNotes(data.periods, i);
    if (!period) return;
    const count = period.counts[i];
    jumps.push(button(phrase + " · " + period.label + " · " + format.format(count) +
      (count === 1 ? " note" : " notes"), () => narrow({period:period.label, term:String(i+1)})));
  });
  $("busiest").replaceChildren();
  if (jumps.length) {
    $("busiest").append(el("strong", "Most matching notes by " + (state.interval === "year" ? "year" : "month")),
      ...jumps, el("small", "Ranked by count. The earliest period wins a tie."));
  }
  const max=Math.max(0,...[...data.periods,...data.sides].flatMap(g=>g.counts.map(c=>g.total ? c/g.total : 0)));
  $("timeline").classList.toggle("monthly",state.interval==="month");
  $("timeline").replaceChildren(...data.periods.map(g=>bars(g,{period:g.label},max)));
  $("sides").replaceChildren(...data.sides.map((g,i)=>bars(g,{side:String(i+1)},max)));
  $("publishers").replaceChildren(...data.institutions.map(g=>{
    const counts=g.counts.slice(0,normalize(state.second)?2:1).join(" and ");
    const b=button(g.label+" · "+counts+" of "+g.total,()=>{
      $("department").value=g.code; restart(); $("trend-title").scrollIntoView();
    });
    b.disabled=!g.code || state.department===g.code;
    return b;
  }));
  const hansard=$("hansard");
  hansard.href="/hansardlines/#"+new URLSearchParams({q:state.phrase,with:state.second});
  hansard.textContent=state.language==="fr" ? "Explore House debates in English ↗" : "Try this wording in House debates ↗";
  if (state.language==="fr") hansard.href="/hansardlines/";
  const sub=[drill.period,drill.side ? (drill.side==="1"?"Before ":"From ")+state.cutoff : "",drill.term==="1"?state.phrase:drill.term==="2"?state.second:""].filter(Boolean);
  $("match-title").textContent=data.total+" matching notes"+(sub.length?" · "+sub.join(" · "):"");
  $("all-matches").hidden=!sub.length;
  $("edges").hidden=!data.edges.length;
  $("edges").onclick=()=>{highlighting=true;readingLanguage=state.language;compare(data.edges);};
  $("trend-results").replaceChildren(...data.rows.map(({row,hits})=>{
    const box=el("article",null,"result compact");
    const label=row.titles[state.language==="fr"?1:0] || row.ref || "Read note";
    const read=button(label,()=>{highlighting=true;readingLanguage=state.language;openRecord(row);},"read");
    const choose=button("Select for comparison",()=>{
      highlighting=true;readingLanguage=state.language;
      if (selected.has(row.id)) selected.delete(row.id);
      else if (selected.size<2) selected.set(row.id,row);
      updateCompare();
    });
    choose.dataset.compare=row.id;
    choose.setAttribute("aria-label","Select "+label+" for comparison");
    box.append(el("p",displayMeta(row),"meta"),read,el("p",hits.map((hit,i)=>hit?[state.phrase,state.second][i]:"").filter(Boolean).join(" · "),"small"),choose);
    return box;
  }));
  updateCompare();
  const pager=$("more-trend");
  pager.hidden=data.total<=10;
  const move=n=>{offset+=n;runTrend();$("matches").focus();};
  const back=button("← Previous",()=>move(-10)), next=button("Next →",()=>move(10));
  back.disabled=!offset; next.disabled=offset+10>=data.total;
  pager.replaceChildren(back,el("span",(offset+1)+"–"+Math.min(offset+10,data.total)),next);
  if (pendingPair) {
    pendingPair=null;
    if (data.pair?.length===2) compare(data.pair);
    else $("trend-status").textContent+=" A linked note is unavailable in this edition.";
  } else if (trendRevision===1 && sub.length && !initial.has("record")) $("matches").focus();
  else if (trendRevision===1 && initial.has("phrase") && !initial.has("record")) $("trends").scrollIntoView();
}
