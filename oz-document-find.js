/* In-document search only: it never reads other chavurot or sends queries to the cloud. */
(() => {
  const body = document.querySelector("#pdfBody");
  const launch = document.querySelector("#findInDoc");
  if (!body || !launch) return;
  const existingPdfSearch = launch.onclick;
  const panel = document.createElement("div");
  panel.className = "oz-document-find";
  panel.hidden = true;
  panel.innerHTML = '<input type="search" aria-label="חיפוש בתוך החבורה" placeholder="מה לחפש בחבורה הזאת?"><div class="oz-find-controls"><button type="button" data-find="prev" aria-label="המופע הקודם">הקודם</button><button type="button" data-find="next" aria-label="המופע הבא">הבא</button><button type="button" data-find="jump" hidden>עבור למופע</button><button type="button" data-find="close">סגור</button></div><small role="status" aria-live="polite"></small><div class="oz-find-excerpt" hidden></div>';
  const style = document.createElement("style");
  style.textContent = '@media screen{.oz-document-find{padding:9px 12px;background:var(--paper);color:var(--ink);border-bottom:1px solid var(--line);display:grid;grid-template-columns:minmax(0,1fr) auto;gap:5px 9px;z-index:4}.oz-document-find[hidden],.oz-document-find [hidden]{display:none!important}.oz-document-find input{width:100%;min-width:0;background:var(--paper);color:var(--ink);border:1px solid var(--line);border-radius:9px;padding:8px;font:inherit}.oz-find-controls{display:flex;gap:4px;flex-wrap:wrap}.oz-find-controls button{min-height:38px;border-radius:7px;padding:5px 8px;border:1px solid var(--line);background:var(--paper);color:var(--ink)}.oz-find-controls button:disabled{opacity:.45}.oz-document-find small,.oz-find-excerpt{grid-column:1/-1;overflow-wrap:anywhere}.oz-find-excerpt{font-size:13px;color:var(--ink)}.oz-search-match{background:#fff0a1;color:#242722;border-radius:3px}.oz-search-match.is-current{background:#ffca68;outline:1px solid #8a4e03}.oz-document-find :focus-visible{outline:2px solid #987030;outline-offset:2px}@media(max-width:620px){.oz-document-find{grid-template-columns:1fr}}}@media print{.oz-document-find{display:none!important}}';
  style.textContent += "::highlight(oz-chav-find){background-color:#fff0a1;color:#242722}::highlight(oz-chav-current){background-color:#ffca68;color:#242722}";
  document.head.append(style);
  body.before(panel);
  const input = panel.querySelector("input");
  const status = panel.querySelector("small");
  const excerpt = panel.querySelector(".oz-find-excerpt");
  const button = mode => panel.querySelector('[data-find="' + mode + '"]');
  let target = null, matches = [], current = 0, timer = 0;

  // Keep offsets into the original UTF-16 text while ignoring Hebrew marks and treating whitespace alike.
  function normalize(text) {
    const units = [], starts = [], ends = [];
    for (let i = 0; i < text.length;) {
      const character = String.fromCodePoint(text.codePointAt(i));
      const end = i + character.length;
      if (/[\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]/u.test(character)) {
        if (ends.length) ends[ends.length - 1] = end;
      } else if (/\s/u.test(character) && units[units.length - 1] === " ") {
        ends[ends.length - 1] = end;
      } else {
        const normalized = /\s/u.test(character) ? " " :
          /[׳’]/u.test(character) ? "'" : /[״“”]/u.test(character) ? '"' : character.toLowerCase();
        for (let j = 0; j < normalized.length; j++) {
          units.push(normalized[j]); starts.push(i); ends.push(end);
        }
      }
      i = end;
    }
    return {value: units.join(""), starts, ends};
  }
  function find(content, query) {
    const needle = normalize(query).value.trim(), found = [];
    if (!needle) return found;
    const {value, starts, ends} = normalize(content);
    for (let at = value.indexOf(needle); at !== -1; at = value.indexOf(needle, at + needle.length)) {
      found.push([starts[at], ends[at + needle.length - 1]]);
    }
    return found;
  }
  function mark(text, selected) {
    const m = document.createElement("mark");
    m.className = "oz-search-match" + (selected ? " is-current" : "");
    m.textContent = text;
    return m;
  }
  const isRich = () => target?.matches(".oz-chav-writing, [data-oz-chav-reader]");
  function richIndex() {
    const spans = [], walk = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
    let value = "", previous;
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      if (!node.length) continue;
      const candidate = node.parentElement?.closest("p,h1,h2,li,div");
      const block = target.contains(candidate) ? candidate : target;
      if (value && previous !== block) value += "\n";
      previous = block;
      const start = value.length;
      value += node.data;
      spans.push({node, start, end:value.length});
    }
    return {value, spans};
  }
  function richRange(index, [from, to]) {
    const a = index.spans.find(part => part.start <= from && from < part.end);
    const b = index.spans.find(part => part.start < to && to <= part.end);
    if (!a || !b) return null;
    const range = document.createRange();
    range.setStart(a.node, from-a.start);
    range.setEnd(b.node, to-b.start);
    return range;
  }
  function clearRichHighlights() {
    globalThis.CSS?.highlights?.delete("oz-chav-find");
    globalThis.CSS?.highlights?.delete("oz-chav-current");
  }
  function highlightRich(index, scroll) {
    clearRichHighlights();
    if (!matches.length) return;
    const selected = richRange(index, matches[current]);
    if (globalThis.CSS?.highlights && typeof globalThis.Highlight === "function") {
      const others = matches.slice(0,500).filter((_, i) => i !== current).map(offsets => richRange(index, offsets)).filter(Boolean);
      if (others.length) CSS.highlights.set("oz-chav-find", new Highlight(...others));
      if (selected) CSS.highlights.set("oz-chav-current", new Highlight(selected));
    }
    if (scroll) selected?.startContainer.parentElement?.scrollIntoView({block:"center", inline:"nearest"});
  }
  function clearReadMarks() {
    clearRichHighlights();
    if (isRich()) return;
    if (!target) return;
    for (const m of target.querySelectorAll(".oz-search-match")) m.replaceWith(document.createTextNode(m.textContent));
    target.normalize();
  }
  function refresh(scroll) {
    if (!target || panel.hidden) return;
    const {length} = matches;
    status.textContent = !input.value.trim() ? "" : length ? (current + 1) + " מתוך " + length : "לא נמצאו מופעים בחבורה.";
    button("prev").disabled = button("next").disabled = length < 2;
    const rich = isRich(), editing = target.tagName === "TEXTAREA" || rich;
    button("jump").hidden = !editing || !length;
    excerpt.hidden = !editing || !length;
    excerpt.replaceChildren();
    const index = rich ? richIndex() : null;
    if (rich) highlightRich(index, scroll);
    if (editing) {
      if (!length) return;
      const [from, to] = matches[current], value = rich ? index.value : target.value;
      excerpt.append((from > 30 ? "…" : "") + value.slice(Math.max(0, from - 30), from), mark(value.slice(from, to), true), value.slice(to, to + 35) + (to + 35 < value.length ? "…" : ""));
      return;
    }
    clearReadMarks();
    if (!length) return;
    const text = target.textContent, fragment = document.createDocumentFragment();
    let last = 0, active = null;
    matches.forEach(([from, to], index) => {
      fragment.append(text.slice(last, from));
      const m = mark(text.slice(from, to), index === current);
      if (index === current) active = m;
      fragment.append(m); last = to;
    });
    fragment.append(text.slice(last));
    target.replaceChildren(fragment);
    if (scroll) active?.scrollIntoView({block:"center", inline:"nearest"});
  }
  function compute(scroll) {
    clearTimeout(timer);
    if (!target || panel.hidden) return;
    matches = find(isRich() ? richIndex().value : target.tagName === "TEXTAREA" ? target.value : target.textContent, input.value);
    current = 0; refresh(scroll);
  }
  function close(focus = false) {
    clearTimeout(timer); clearReadMarks();
    panel.hidden = true; launch.setAttribute("aria-expanded","false");
    input.value = ""; status.textContent = ""; target = null; matches = []; current = 0;
    if (focus) (body.querySelector(".oz-chav-find-button")||launch).focus();
  }
  function open() {
    if (!panel.hidden) return input.focus();
    target = body.querySelector(".oz-chav-writing, [data-oz-chav-reader], .chav-editor textarea.editor-area") || Array.from(body.children).find(el => el.matches("article.pdf-page"));
    if (!target) return existingPdfSearch?.call(launch);
    panel.hidden = false; launch.setAttribute("aria-expanded","true");
    compute(false); input.focus();
  }
  function jump() {
    if (!target || !matches.length) return;
    if (isRich()) {
      const range = richRange(richIndex(), matches[current]);
      if (!range) return;
      if (target.isContentEditable) target.focus({preventScroll:true});
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      range.startContainer.parentElement?.scrollIntoView({block:"center", inline:"nearest"});
      return;
    }
    if (target.tagName !== "TEXTAREA") return;
    const [start, end] = matches[current];
    target.focus({preventScroll:true}); target.setSelectionRange(start, end);
    const before = target.value.slice(0, start), totalLines = Math.max(1, target.value.split("\n").length);
    target.scrollTop = Math.max(0, (target.scrollHeight / totalLines) * (before.split("\n").length - 1) - target.clientHeight / 3);
    target.scrollIntoView({block:"nearest",inline:"nearest"});
  }
  function move(delta) {
    if (!matches.length) return;
    current = (current + delta + matches.length) % matches.length;
    refresh(true);
  }
  launch.setAttribute("aria-expanded","false");
  launch.onclick = open;
  input.oninput = () => compute(true);
  button("prev").onclick = () => move(-1);
  button("next").onclick = () => move(1);
  button("jump").onclick = jump;
  button("close").onclick = () => close(true);
  panel.addEventListener("keydown", event => {
    if (event.key === "Escape") { event.preventDefault(); close(true); }
    if (event.target === input && event.key === "Enter") { event.preventDefault(); move(event.shiftKey ? -1 : 1); }
  });
  body.addEventListener("input", event => {
    if (event.target === target) { clearTimeout(timer); timer = setTimeout(() => compute(false), 120); }
  });
  document.querySelector("#closeModal")?.addEventListener("click", () => close());
  new MutationObserver(() => { if (target && !body.contains(target)) close(); }).observe(body, {childList:true});
  new MutationObserver(() => { if (document.querySelector("#pdfModal")?.style.display === "none") close(); }).observe(document.querySelector("#pdfModal"), {attributes:true, attributeFilter:["style"]});
})();
