// 拣爱 · 复刻版 —— 网页版引擎
// 剧情数据来自 story.json（与 Python 版共用同一份数据）

let story = null;          // 加载后的剧情数据
let currentChapter = null; // 当前章节对象
let currentNode = null;    // 当前节点对象
let typeTimer = null;      // 打字机定时器
let currentBgm = null;     // 当前 BGM 音频对象
let busy = false;          // 防止连点
let achieved = new Set(JSON.parse(localStorage.getItem("lovechoice_achieved") || "[]"));

const $ = (id) => document.getElementById(id);

function saveAchieved() {
  localStorage.setItem("lovechoice_achieved", JSON.stringify([...achieved]));
}

// ---------- 资源路径解析 ----------
const ASSET_EXT = { bg: ".png", sprites: ".png", bgm: ".mp3" };

function assetUrl(kind, name) {
  if (!name) return null;
  const ext = ASSET_EXT[kind] || "";
  // 已带扩展名就不再重复追加（bgm 可能已经写了 .mp3）
  const full = (ext && name.endsWith(ext)) ? name : name + ext;
  return `assets/${kind}/${full}`;
}

// ---------- 界面切换 ----------
function showScreen(name) {
  ["title-screen", "game-screen", "ending-screen", "gallery-screen"].forEach((id) => {
    $(id).hidden = id !== name;
  });
}

// ---------- 加载剧情 ----------
async function loadStory() {
  try {
    const res = await fetch("story.json");
    story = await res.json();
    $("game-title").textContent = story.title;
  } catch (e) {
    // fetch 失败时（如本地直接打开），提示用本地服务器运行
    document.body.innerHTML =
      '<div style="padding:40px;line-height:2;font-family:sans-serif;">' +
      "无法加载 story.json。请通过 HTTP 服务器访问（如 `python -m http.server`），" +
      "或部署到公网后访问。" +
      "</div>";
    throw e;
  }
  buildChapterList();
}

// ---------- 标题 / 章节选择 ----------
function buildChapterList() {
  const list = $("chapter-list");
  list.innerHTML = "";
  story.chapters.forEach((ch) => {
    const btn = document.createElement("button");
    btn.className = "chapter-item";
    btn.textContent = ch.title;
    btn.addEventListener("click", () => startChapter(ch.id));
    list.appendChild(btn);
  });
}

function showTitle() {
  stopBgm();
  showScreen("title-screen");
}

// ---------- 章节流程 ----------
function startChapter(chapterId) {
  currentChapter = story.chapters.find((c) => c.id === chapterId);
  if (!currentChapter) return;
  showScreen("game-screen");
  goTo(currentChapter.start);
}

function goTo(nodeId) {
  const node = currentChapter.nodes[nodeId];
  if (!node) return;
  currentNode = node;
  renderNode(node);
}

// ---------- 渲染节点 ----------
function renderNode(node) {
  // 背景
  const bgLayer = $("bg-layer");
  const bgUrl = assetUrl("bg", node.bg);
  if (bgUrl) {
    bgLayer.style.backgroundImage = `url("${bgUrl}")`;
  } else {
    bgLayer.style.backgroundImage = "";
  }

  // 立绘
  const spriteLayer = $("sprite-layer");
  const spriteUrl = assetUrl("sprites", node.sprite);
  spriteLayer.style.backgroundImage = spriteUrl ? `url("${spriteUrl}")` : "";

  // BGM
  if (node.bgm) playBgm(node.bgm);

  // 清空选项
  $("choice-box").innerHTML = "";

  if (node.type === "choice") {
    $("dialogue-box").style.display = "none";
    renderChoices(node);
  } else {
    $("dialogue-box").style.display = "block";
    $("speaker-name").textContent = node.speaker || "";
    typeText(node.text || "");
  }
}

// ---------- 打字机 ----------
function typeText(text) {
  clearInterval(typeTimer);
  const el = $("dialogue-text");
  el.textContent = "";
  let i = 0;
  typeTimer = setInterval(() => {
    el.textContent = text.slice(0, ++i);
    if (i >= text.length) clearInterval(typeTimer);
  }, 45);
}

// ---------- 选项 ----------
function renderChoices(node) {
  const box = $("choice-box");
  node.options.forEach((opt) => {
    const btn = document.createElement("button");
    btn.className = "choice-btn";
    btn.textContent = opt.text;
    btn.addEventListener("click", () => onChoose(opt.next));
    box.appendChild(btn);
  });
}

function onChoose(nextId) {
  if (busy) return;
  busy = true;
  // 若下一个节点是结局，走结局；否则继续剧情
  const next = currentChapter.nodes[nextId];
  if (next && next.type === "ending") {
    showEnding(next);
  } else {
    goTo(nextId);
  }
  busy = false;
}

// ---------- 点击推进 ----------
$("dialogue-box").addEventListener("click", () => {
  if (!currentNode) return;
  // 打字机未播完则立即显示全文
  const el = $("dialogue-text");
  const full = currentNode.text || "";
  if (el.textContent !== full) {
    clearInterval(typeTimer);
    el.textContent = full;
    return;
  }
  if (currentNode.type === "dialogue" && currentNode.next) {
    const next = currentChapter.nodes[currentNode.next];
    if (next && next.type === "ending") {
      showEnding(next);
    } else {
      goTo(currentNode.next);
    }
  }
});

// ---------- 结局 ----------
function showEnding(node) {
  stopBgm();
  if (node.ending_id && !achieved.has(node.ending_id)) {
    achieved.add(node.ending_id);
    saveAchieved();
  }
  const ending = story.endings[node.ending_id] || {};
  $("ending-title").textContent = ending.title || "结局";
  $("ending-desc").textContent = node.text || ending.desc || "";
  showScreen("ending-screen");
}

$("ending-back-btn").addEventListener("click", showTitle);

// ---------- 结局图鉴 ----------
function showGallery() {
  stopBgm();
  const list = $("gallery-list");
  list.innerHTML = "";
  Object.entries(story.endings || {}).forEach(([id, e]) => {
    const unlocked = achieved.has(id);
    const item = document.createElement("div");
    item.className = "gallery-item " + (unlocked ? "unlocked" : "locked");
    if (unlocked) {
      item.innerHTML =
        '<div class="g-title">' + (e.title || id) + "</div>" +
        '<div class="g-desc">' + (e.desc || "") + "</div>";
    } else {
      item.innerHTML = '<div class="g-title">？？？（未解锁）</div>';
    }
    list.appendChild(item);
  });
  showScreen("gallery-screen");
}

$("gallery-btn").addEventListener("click", showGallery);
$("gallery-back-btn").addEventListener("click", showTitle);

// ---------- BGM ----------
function playBgm(name) {
  const url = assetUrl("bgm", name);
  if (!url) return;
  stopBgm();
  currentBgm = new Audio(url);
  currentBgm.loop = true;
  currentBgm.volume = 0.6;
  currentBgm.play().catch(() => {});
}

function stopBgm() {
  if (currentBgm) {
    currentBgm.pause();
    currentBgm = null;
  }
}

// ---------- 启动 ----------
loadStory();
showTitle();
