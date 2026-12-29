const grid = document.getElementById("grid");
const search = document.getElementById("search");
const empty = document.getElementById("empty");
const emptyText = document.getElementById("empty-text");
const showAll = document.getElementById("show-all");
const toast = document.getElementById("toast");

// games.js에 오타가 있으면 GAMES가 만들어지지 않는다.
const listLoaded = typeof GAMES !== "undefined";
const games = listLoaded ? GAMES : [];

// 띄어쓰기와 대소문자를 무시하고 찾는다.
const simplify = (text) => String(text || "").normalize("NFC").toLowerCase().replace(/\s+/g, "");

// "example.com"처럼 https://를 빠뜨린 주소를 보완한다. "games/a.html" 같은 내 파일은 그대로 둔다.
function toLink(address) {
  const value = String(address || "").trim();
  if (!value || /^[a-z][a-z0-9+.-]*:/i.test(value)) return value;
  const first = value.split("/")[0];
  const isSite = /^[^.\s]+(\.[^.\s]+)+$/.test(first) && !/\.html?$/i.test(first);
  return isSite ? "https://" + value : value;
}

let toastTimer;
function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2500);
}

function make(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

function makeCard(game) {
  const card = make("article", "card");

  const picture = make("div", "picture");
  const img = make("img");
  img.alt = "";
  img.onerror = () => { img.remove(); picture.textContent = game.name; };
  img.src = game.image || "";
  if (!game.image) picture.textContent = game.name;
  else picture.append(img);

  const link = toLink(game.address);
  const start = make(link ? "a" : "button", "start", "시작");
  start.setAttribute("aria-label", game.name + " 시작");
  if (link) {
    start.href = link;
    start.target = "_blank";
    start.rel = "noopener";
  } else {
    start.type = "button";
    start.onclick = () => showToast(`"${game.name}" 작품은 준비 중이에요.`);
  }

  const body = make("div", "body");
  body.append(make("h2", "", game.name), make("p", "", game.description), start);
  card.append(picture, body);
  return { card, words: simplify(game.name) + "\n" + simplify(game.description) };
}

const cards = games.filter(Boolean).map(makeCard);
grid.append(...cards.map((c) => c.card));

function update() {
  const word = simplify(search.value);
  let count = 0;
  for (const c of cards) {
    const match = c.words.includes(word);
    c.card.hidden = !match;
    if (match) count++;
  }
  empty.hidden = count > 0;
  showAll.hidden = !word;
  emptyText.textContent = !listLoaded
    ? "작품 목록을 읽지 못했어요. games.js 파일의 따옴표와 쉼표를 확인해 주세요."
    : word ? "찾는 작품이 없어요." : "곧 첫 작품이 올라와요.";
}

function reset() {
  search.value = "";
  update();
}

search.addEventListener("input", update);
showAll.addEventListener("click", () => { reset(); search.focus(); });
document.getElementById("logo").addEventListener("click", (e) => {
  e.preventDefault();
  reset();
  window.scrollTo({ top: 0 });
});
update();
