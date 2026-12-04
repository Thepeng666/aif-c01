const EXAM_PROFILES = {
  aif: {
    mark: "AIF",
    title: "AWS AI Practitioner",
    sub: "指南 1.2",
    learn: "按考试的五个领域整理。大节默认收起，点开后里面的小节已经展开。用顶部搜索框查找，结果会在弹窗里打开。",
    practice: "按领域练习。每次进入都会打乱题目顺序和选项顺序。单选四选一；多选必须全部选对。",
    exam: "65 题，90 分钟。按五个领域的权重抽题，每次题目组合不同，选项也会打乱。未作答按错误计。这里的正确率是原始分，不是正式考试的缩放分 700。",
    search: "搜知识点，例如：回归、RAG、Bedrock",
    count: 65,
    minutes: 90,
    domains: {
      1: { name: "域 1　AI 与机器学习基础", weight: "20%" },
      2: { name: "域 2　生成式 AI 基础", weight: "24%" },
      3: { name: "域 3　基础模型的应用", weight: "28%" },
      4: { name: "域 4　负责任的 AI", weight: "14%" },
      5: { name: "域 5　安全、合规与治理", weight: "14%" }
    },
    quota: { 1: 13, 2: 16, 3: 18, 4: 9, 5: 9 },
    seconds: 90 * 60,
    bank: () => window.AIF_QUESTIONS || [],
    knowledge: () => window.AIF_KNOWLEDGE_HTML || "",
    statsKey: "aif-c01-stats",
    historyKey: "aif-c01-exams"
  },
  aib: {
    mark: "AIB",
    title: "AI Business Strategist",
    sub: "Beta · 85 题",
    learn: "按四个领域整理业务战略笔记，并接上 Skill Builder 的官方备考入口。大节默认收起。搜索结果在弹窗里打开。",
    practice: "题目和选项都是英文。确认答案后显示题干译文、选项译文和中文解析。每次进入会打乱题目和选项。",
    exam: "按当前 Beta 场次：85 题、170 分钟，四个领域全部抽入并打乱顺序和选项。考试指南里的标准场次是 130 分钟，预约后以考场说明为准。未作答按错误计。这里的正确率是原始分，不是缩放分 700。考试过程中只显示英文。",
    search: "搜知识点，例如：ROI、治理、RAG、准备度",
    count: 85,
    minutes: 170,
    domains: {
      1: { name: "域 1　AI 基础知识和素养", weight: "24%" },
      2: { name: "域 2　AI 战略和商业价值", weight: "28%" },
      3: { name: "域 3　AI 监管与负责任的领导力", weight: "24%" },
      4: { name: "域 4　业务准备、领导力与转型", weight: "24%" }
    },
    quota: { 1: 21, 2: 24, 3: 20, 4: 20 },
    seconds: 170 * 60,
    bank: () => window.AIB_QUESTIONS || [],
    knowledge: () => window.AIB_KNOWLEDGE_HTML || "",
    statsKey: "aib-c01-stats",
    historyKey: "aib-c01-exams"
  }
};

let currentExamId = "aif";
let DOMAINS = EXAM_PROFILES.aif.domains;
let EXAM_QUOTA = EXAM_PROFILES.aif.quota;
let EXAM_SECONDS = EXAM_PROFILES.aif.seconds;
let BANK = [];
let statsKey = EXAM_PROFILES.aif.statsKey;
let historyKey = EXAM_PROFILES.aif.historyKey;
let pendingExam = null;

function loadStats() {
  try { return JSON.parse(localStorage.getItem(statsKey)) || { answered: 0, correct: 0 }; }
  catch { return { answered: 0, correct: 0 }; }
}
function saveStats(stats) { localStorage.setItem(statsKey, JSON.stringify(stats)); }
function loadHistory() {
  try { return JSON.parse(localStorage.getItem(historyKey)) || []; }
  catch { return []; }
}
function saveHistory(items) { localStorage.setItem(historyKey, JSON.stringify(items.slice(0, 8))); }

function shuffle(list) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function prepareQuestion(question) {
  const order = shuffle(question.choices.map((_, index) => index));
  const next = {
    ...question,
    choices: order.map((index) => question.choices[index]),
    answer: question.answer.map((index) => order.indexOf(index)).sort((a, b) => a - b)
  };
  if (question.choicesZh) next.choicesZh = order.map((index) => question.choicesZh[index]);
  return next;
}

function practiceExplain(question, chosen) {
  const ok = sameSet(chosen, question.answer);
  const head = `${ok ? "答对了。" : "这题不对。"} 答案是 ${letters(question.answer)}。`;
  if (!question.stemZh) return `<div class="explain"><p>${head}${escapeHtml(question.explain || "")}</p></div>`;
  const options = (question.choicesZh || []).map((text, index) => `${"ABCDE"[index]}. ${escapeHtml(text)}`).join("<br>");
  return `<div class="explain">
    <p>${head}</p>
    <p><b>题干译文</b><br>${escapeHtml(question.stemZh)}</p>
    <p><b>选项译文</b><br>${options}</p>
    <p><b>解析</b><br>${escapeHtml(question.explain || "")}</p>
  </div>`;
}

function sameSet(a, b) {
  if (a.length !== b.length) return false;
  const left = a.slice().sort((x, y) => x - y);
  const right = b.slice().sort((x, y) => x - y);
  return left.every((value, index) => value === right[index]);
}

function letters(indexes) {
  return indexes.map((index) => "ABCDE"[index]).join("、");
}

let activeExam = null;
let currentView = "learn";
let pendingView = null;

function applyView(name) {
  currentView = name;
  document.body.dataset.view = name;
  document.querySelectorAll(".view").forEach((view) => view.classList.remove("is-on"));
  document.querySelectorAll(".tab").forEach((tab) => tab.classList.toggle("is-on", tab.dataset.view === name));
  document.getElementById(`view-${name}`).classList.add("is-on");
  document.getElementById("knowledge-search").classList.toggle("is-hidden", name !== "learn");
}

function showView(name) {
  if (name === currentView) return;
  if (activeExam && name !== "exam") {
    pendingView = name;
    document.getElementById("leave-exam").classList.remove("hidden");
    return;
  }
  applyView(name);
}

function renderKnowledge() {
  const html = EXAM_PROFILES[currentExamId].knowledge();
  document.getElementById("knowledge").innerHTML = html || "<p>知识点没有加载。</p>";
}

function resetRuns() {
  ["practice-run", "exam-run"].forEach((id) => {
    const node = document.getElementById(id);
    node.classList.add("hidden");
    node.innerHTML = "";
  });
  document.getElementById("practice-home").classList.remove("hidden");
  document.getElementById("exam-home").classList.remove("hidden");
}

function applyExamProfile(id) {
  const profile = EXAM_PROFILES[id] || EXAM_PROFILES.aif;
  currentExamId = profile === EXAM_PROFILES.aib ? "aib" : "aif";
  DOMAINS = profile.domains;
  EXAM_QUOTA = profile.quota;
  EXAM_SECONDS = profile.seconds;
  BANK = profile.bank();
  statsKey = profile.statsKey;
  historyKey = profile.historyKey;
  localStorage.setItem("aif-site-exam", currentExamId);
  document.querySelectorAll("[data-exam]").forEach((button) => {
    const on = button.dataset.exam === currentExamId;
    button.classList.toggle("is-on", on);
    button.setAttribute("aria-pressed", on ? "true" : "false");
  });
  document.getElementById("brand-mark").textContent = profile.mark;
  document.getElementById("brand-title").textContent = profile.title;
  document.getElementById("learn-blurb").textContent = profile.learn;
  document.getElementById("practice-blurb").textContent = profile.practice;
  document.getElementById("exam-blurb").textContent = profile.exam;
  document.getElementById("exam-count").textContent = profile.count;
  document.getElementById("exam-minutes").textContent = profile.minutes;
  document.getElementById("exam-domains").textContent = Object.keys(profile.domains).length;
  document.getElementById("knowledge-query").placeholder = profile.search;
  document.title = `${profile.mark}-C01 学习与模拟考试`;
  closeSearchModal();
  resetRuns();
  renderKnowledge();
  renderPracticeHome();
  renderExamHome();
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

function knowledgeEntries() {
  return [...document.querySelectorAll("#knowledge details")].map((node) => {
    const summary = node.querySelector(":scope > summary");
    const body = node.querySelector(":scope > .section-body");
    const clone = body ? body.cloneNode(true) : null;
    if (clone) clone.querySelectorAll("details").forEach((child) => child.remove());
    const title = summary ? summary.textContent.replace(/\s+/g, " ").trim() : "";
    const text = clone ? clone.textContent.replace(/\s+/g, " ").trim() : "";
    const parent = node.parentElement ? node.parentElement.closest("details") : null;
    const parentTitle = parent ? parent.querySelector(":scope > summary").textContent.replace(/\s+/g, " ").trim() : "";
    return { node, title, text, parentTitle };
  }).filter((item) => item.title !== "目录" && item.text);
}

function excerptAround(text, terms) {
  const lower = text.toLowerCase();
  let at = -1;
  terms.forEach((term) => {
    const found = lower.indexOf(term);
    if (found !== -1 && (at === -1 || found < at)) at = found;
  });
  if (at < 0) return text.slice(0, 180);
  const start = Math.max(0, at - 36);
  const end = Math.min(text.length, at + 140);
  return `${start ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
}

function highlightTerms(text, terms) {
  let html = escapeHtml(text);
  terms.forEach((term) => {
    const safe = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    html = html.replace(new RegExp(safe, "gi"), (match) => `<mark>${match}</mark>`);
  });
  return html;
}

function closeSearchModal() {
  document.getElementById("search-modal").classList.add("hidden");
}

function searchKnowledge(raw) {
  const box = document.getElementById("knowledge-answers");
  const terms = raw.trim().toLowerCase().split(/\s+/).filter(Boolean);
  document.querySelectorAll("#knowledge details.is-hit").forEach((node) => node.classList.remove("is-hit"));
  if (!terms.length) {
    box.innerHTML = "";
    closeSearchModal();
    return;
  }
  document.getElementById("search-modal-title").textContent = `「${raw.trim()}」的搜索结果`;
  document.getElementById("search-modal").classList.remove("hidden");
  const hits = knowledgeEntries().map((item) => {
    const title = item.title.toLowerCase();
    const body = item.text.toLowerCase();
    if (!terms.every((term) => title.includes(term) || body.includes(term))) return null;
    const titleHits = terms.filter((term) => title.includes(term)).length;
    const bodyHits = terms.reduce((count, term) => count + Math.max(body.split(term).length - 1, 0), 0);
    return { ...item, score: titleHits * 8 + Math.min(bodyHits, 6) };
  }).filter(Boolean).sort((a, b) => b.score - a.score).slice(0, 8);
  if (!hits.length) {
    box.innerHTML = `<div class="answer-empty">笔记里没有直接写到「${escapeHtml(raw.trim())}」。可以换一个考试里的词，比如回归、RAG、Guardrails。</div>`;
    return;
  }
  box.innerHTML = hits.map((item) => `<article class="answer">
    <h2>${highlightTerms(item.title, terms)}</h2>
    ${item.parentTitle ? `<p class="where">${escapeHtml(item.parentTitle)}</p>` : ""}
    <p>${highlightTerms(excerptAround(item.text, terms), terms)}</p>
    <button type="button" class="mini" data-open="${item.node.id}">打开这一节</button>
  </article>`).join("");
}

function openKnowledgeSection(id) {
  closeSearchModal();
  const node = document.getElementById(id);
  if (!node) return;
  document.querySelectorAll("#knowledge details.is-hit").forEach((item) => item.classList.remove("is-hit"));
  let current = node;
  while (current) {
    if (current.tagName === "DETAILS") current.open = true;
    current = current.parentElement;
  }
  node.classList.add("is-hit");
  node.scrollIntoView({ behavior: "smooth", block: "start" });
}

function applyTheme(name) {
  const theme = name === "sakura" ? name : "light";
  document.documentElement.dataset.theme = theme;
  localStorage.setItem("aif-c01-look", theme);
  document.querySelectorAll("[data-theme-set]").forEach((button) => {
    button.classList.toggle("is-on", button.dataset.themeSet === theme);
    button.setAttribute("aria-pressed", button.dataset.themeSet === theme ? "true" : "false");
  });
}

function renderPracticeHome() {
  const stats = loadStats();
  const rate = stats.answered ? Math.round((stats.correct / stats.answered) * 100) : 0;
  document.getElementById("practice-stats").innerHTML = `
    <div class="stat"><b>${BANK.length}</b><span>题库</span></div>
    <div class="stat"><b>${stats.answered}</b><span>已作答</span></div>
    <div class="stat"><b>${stats.answered ? rate + "%" : "—"}</b><span>正确率</span></div>`;
  const cards = Object.entries(DOMAINS).map(([domain, info]) => {
    const count = BANK.filter((item) => item.domain === Number(domain)).length;
    return `<article class="card">
      <p class="tag">${info.weight}</p>
      <h2>${info.name}</h2>
      <p>${count} 道题</p>
      <button type="button" class="primary" data-start="${domain}">练习这个领域</button>
    </article>`;
  }).join("");
  document.getElementById("domain-cards").innerHTML = cards + `
    <article class="card">
      <p class="tag">ALL</p>
      <h2>${Object.keys(DOMAINS).length} 个领域混在一起</h2>
      <p>${BANK.length} 道题全部打乱</p>
      <button type="button" class="primary" data-start="all">开始混合练习</button>
    </article>`;
}

function mountRunner(host, questions, mode) {
  const paper = questions.map(prepareQuestion);
  const picked = paper.map(() => []);
  const revealed = paper.map(() => false);
  let index = 0;
  let finished = false;
  let remain = EXAM_SECONDS;
  let timerId = null;

  function current() { return paper[index]; }

  function draw() {
    const question = current();
    const chosen = picked[index];
    const locked = mode === "practice" && revealed[index];
    const choiceHtml = question.choices.map((text, choiceIndex) => {
      const on = chosen.includes(choiceIndex);
      let mark = "";
      if (locked) {
        if (question.answer.includes(choiceIndex)) mark = " is-right";
        else if (on) mark = " is-wrong";
      } else if (on) mark = " is-picked";
      return `<button type="button" class="choice${mark}" data-choice="${choiceIndex}" ${locked ? "disabled" : ""}>${"ABCDE"[choiceIndex]}. ${text}</button>`;
    }).join("");
    const explain = locked ? practiceExplain(question, chosen) : "";
    const dots = mode === "exam" ? `<div class="nav-dots">${paper.map((_, dot) => `<button type="button" class="dot${picked[dot].length ? " is-done" : ""}${dot === index ? " is-current" : ""}" data-jump="${dot}">${dot + 1}</button>`).join("")}</div>` : "";
    const clock = mode === "exam" ? `<span class="timer" id="clock">${formatTime(remain)}</span>` : "";
    host.innerHTML = `<div class="runner">
      <div class="runner-bar">
        <span>${DOMAINS[question.domain].name} · ${question.type === "multi" ? "多选" : "单选"} · ${index + 1} / ${paper.length}</span>
        ${clock}
      </div>
      <p class="stem">${question.stem}</p>
      <div class="choices">${choiceHtml}</div>
      ${explain}
      <div class="actions">
        ${mode === "practice" && !locked ? `<button type="button" class="primary" id="confirm">确认答案</button>` : ""}
        ${mode === "practice" && locked && index < paper.length - 1 ? `<button type="button" class="primary" id="next">下一题</button>` : ""}
        ${mode === "practice" && locked && index === paper.length - 1 ? `<button type="button" class="primary" id="back-home">返回选题</button>` : ""}
        ${mode === "exam" ? `<button type="button" class="ghost" id="prev">上一题</button><button type="button" class="ghost" id="next">下一题</button><button type="button" class="primary" id="submit-exam">交卷</button>` : ""}
        <button type="button" class="mini" id="quit">${mode === "exam" ? "放弃本场" : "结束练习"}</button>
      </div>
      ${dots}
    </div>`;
  }

  function choose(choiceIndex) {
    if (finished || (mode === "practice" && revealed[index])) return;
    const question = current();
    if (question.type === "single") picked[index] = [choiceIndex];
    else {
      const set = new Set(picked[index]);
      if (set.has(choiceIndex)) set.delete(choiceIndex);
      else set.add(choiceIndex);
      picked[index] = [...set];
    }
    draw();
  }

  function confirmPractice() {
    if (!picked[index].length) return;
    revealed[index] = true;
    const stats = loadStats();
    stats.answered += 1;
    if (sameSet(picked[index], current().answer)) stats.correct += 1;
    saveStats(stats);
    draw();
  }

  function scoreExam() {
    if (finished) return;
    finished = true;
    if (mode === "exam") activeExam = null;
    if (timerId) clearInterval(timerId);
    let correct = 0;
    const byDomain = {};
    paper.forEach((question, questionIndex) => {
      byDomain[question.domain] = byDomain[question.domain] || { correct: 0, total: 0 };
      byDomain[question.domain].total += 1;
      if (picked[questionIndex].length && sameSet(picked[questionIndex], question.answer)) {
        correct += 1;
        byDomain[question.domain].correct += 1;
      }
    });
    const rate = Math.round((correct / paper.length) * 100);
    const history = loadHistory();
    history.unshift({ at: new Date().toISOString(), correct, total: paper.length, rate });
    saveHistory(history);
    const rows = Object.entries(byDomain).map(([domain, item]) => `<div class="stat"><b>${item.correct}/${item.total}</b><span>${DOMAINS[domain].name}</span></div>`).join("");
    const review = paper.map((question, questionIndex) => {
      const ok = picked[questionIndex].length && sameSet(picked[questionIndex], question.answer);
      const bilingual = question.stemZh ? `<p><b>题干译文</b> ${escapeHtml(question.stemZh)}</p><p><b>解析</b> ${escapeHtml(question.explain || "")}</p>` : `<p>${escapeHtml(question.explain || "")}</p>`;
      return `<details class="card"><summary>${ok ? "正确" : "错误"} · 第 ${questionIndex + 1} 题</summary><p>${escapeHtml(question.stem)}</p><p>你的选择：${picked[questionIndex].length ? letters(picked[questionIndex]) : "未答"}。答案：${letters(question.answer)}。</p>${bilingual}</details>`;
    }).join("");
    host.innerHTML = `<div class="runner">
      <p class="tag">本场结果</p>
      <h2>${correct} / ${paper.length} · 正确率 ${rate}%</h2>
      <p class="muted">这是原始正确率。正式考试使用缩放分，700 分及格，不能用这个百分比直接换算。</p>
      <div class="result-grid">${rows}</div>
      <div class="actions"><button type="button" class="primary" id="back-home">返回</button></div>
      <div class="knowledge">${review}</div>
    </div>`;
    document.getElementById("back-home").onclick = () => leave();
  }

  function leave() {
    if (timerId) clearInterval(timerId);
    if (mode === "exam") activeExam = null;
    if (mode === "practice") {
      document.getElementById("practice-run").classList.add("hidden");
      document.getElementById("practice-home").classList.remove("hidden");
      renderPracticeHome();
    } else {
      document.getElementById("exam-run").classList.add("hidden");
      document.getElementById("exam-home").classList.remove("hidden");
      renderExamHome();
    }
  }

  host.onclick = (event) => {
    const choice = event.target.closest("[data-choice]");
    const jump = event.target.closest("[data-jump]");
    if (choice) choose(Number(choice.dataset.choice));
    if (jump) { index = Number(jump.dataset.jump); draw(); }
    if (event.target.id === "confirm") confirmPractice();
    if (event.target.id === "next") { if (index < paper.length - 1) { index += 1; draw(); } }
    if (event.target.id === "prev") { if (index > 0) { index -= 1; draw(); } }
    if (event.target.id === "submit-exam") scoreExam();
    if (event.target.id === "quit") leave();
    if (event.target.id === "back-home") leave();
  };

  if (mode === "exam") {
    activeExam = {
      stop() {
        if (finished) return;
        finished = true;
        if (timerId) clearInterval(timerId);
        activeExam = null;
        host.innerHTML = "";
        host.classList.add("hidden");
        document.getElementById("exam-home").classList.remove("hidden");
        renderExamHome();
      }
    };
    timerId = setInterval(() => {
      remain -= 1;
      const clock = document.getElementById("clock");
      if (clock) clock.textContent = formatTime(remain);
      if (remain <= 0) scoreExam();
    }, 1000);
  }
  draw();
}

function formatTime(total) {
  const minutes = String(Math.floor(Math.max(total, 0) / 60)).padStart(2, "0");
  const seconds = String(Math.max(total, 0) % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function startPractice(which) {
  const source = which === "all" ? BANK : BANK.filter((item) => item.domain === Number(which));
  document.getElementById("practice-home").classList.add("hidden");
  const host = document.getElementById("practice-run");
  host.classList.remove("hidden");
  mountRunner(host, shuffle(source), "practice");
}

function sampleExam() {
  const picked = [];
  Object.entries(EXAM_QUOTA).forEach(([domain, count]) => {
    const pool = shuffle(BANK.filter((item) => item.domain === Number(domain)));
    picked.push(...pool.slice(0, count));
  });
  return shuffle(picked);
}

function startExam() {
  document.getElementById("exam-home").classList.add("hidden");
  const host = document.getElementById("exam-run");
  host.classList.remove("hidden");
  mountRunner(host, sampleExam(), "exam");
}

function renderExamHome() {
  const history = loadHistory();
  document.getElementById("exam-history").innerHTML = history.length
    ? `<div class="card" style="margin-top:16px"><h2>最近模拟考</h2>${history.map((item) => `<div class="history-item">${new Date(item.at).toLocaleString()} · ${item.correct}/${item.total} · ${item.rate}%</div>`).join("")}</div>`
    : "";
}

document.querySelector(".tabs").onclick = (event) => {
  const tab = event.target.closest(".tab");
  if (tab) showView(tab.dataset.view);
};
document.getElementById("domain-cards").onclick = (event) => {
  const button = event.target.closest("[data-start]");
  if (button) startPractice(button.dataset.start);
};
document.getElementById("start-exam").onclick = startExam;
document.querySelector(".theme-switch").onclick = (event) => {
  const button = event.target.closest("[data-theme-set]");
  if (button) applyTheme(button.dataset.themeSet);
};
document.getElementById("knowledge-search").onsubmit = (event) => {
  event.preventDefault();
  searchKnowledge(document.getElementById("knowledge-query").value);
};
document.getElementById("knowledge-answers").onclick = (event) => {
  const button = event.target.closest("[data-open]");
  if (button) openKnowledgeSection(button.dataset.open);
};
document.getElementById("leave-exam-confirm").onclick = () => {
  document.getElementById("leave-exam").classList.add("hidden");
  if (activeExam) activeExam.stop();
  if (pendingExam) {
    applyExamProfile(pendingExam);
    pendingExam = null;
  }
  if (pendingView) applyView(pendingView);
  pendingView = null;
};
document.getElementById("leave-exam-stay").onclick = () => {
  document.getElementById("leave-exam").classList.add("hidden");
  pendingView = null;
  pendingExam = null;
  document.querySelectorAll("[data-exam]").forEach((button) => {
    button.classList.toggle("is-on", button.dataset.exam === currentExamId);
  });
};
document.getElementById("leave-exam").onclick = (event) => {
  if (event.target.id === "leave-exam") document.getElementById("leave-exam-stay").click();
};
document.getElementById("search-modal-close").onclick = closeSearchModal;
document.getElementById("search-modal").onclick = (event) => {
  if (event.target.id === "search-modal") closeSearchModal();
};

function closeExamMenu() {
  document.getElementById("exam-menu").classList.add("hidden");
  document.getElementById("exam-menu-btn").setAttribute("aria-expanded", "false");
}
document.getElementById("exam-menu-btn").onclick = () => {
  const menu = document.getElementById("exam-menu");
  menu.classList.toggle("hidden");
  document.getElementById("exam-menu-btn").setAttribute("aria-expanded", menu.classList.contains("hidden") ? "false" : "true");
};
document.getElementById("exam-menu").onclick = (event) => {
  const button = event.target.closest("[data-exam]");
  if (!button) return;
  const next = button.dataset.exam;
  closeExamMenu();
  if (next === currentExamId) return;
  if (activeExam) {
    pendingExam = next;
    document.getElementById("leave-exam").classList.remove("hidden");
    return;
  }
  applyExamProfile(next);
};
document.addEventListener("click", (event) => {
  if (!event.target.closest(".exam-menu")) closeExamMenu();
});

const presetExam = new URLSearchParams(location.search).get("exam");
applyExamProfile(presetExam || localStorage.getItem("aif-site-exam") || "aif");
const presetView = new URLSearchParams(location.search).get("view");
applyView(presetView === "practice" || presetView === "exam" ? presetView : "learn");
applyTheme(document.documentElement.dataset.theme || "light");
const presetQuery = new URLSearchParams(location.search).get("q");
if (presetQuery) {
  document.getElementById("knowledge-query").value = presetQuery;
  searchKnowledge(presetQuery);
}
