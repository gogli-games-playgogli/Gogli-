// מוריד משחקים מהקטלוג הציבורי של GameMonetize, בוחר את המתאימים ושומר ל-data/external-games.js
//
// הרצה (Node 18 ומעלה):   node scripts/update-games.mjs [כמה_משחקים] [כמה_עמודים_לסרוק]
// ברירת מחדל: 250 משחקים מתוך 30 עמודים (3,000 משחקים בקטלוג).
//
// המשחקים נשארים על השרתים של GameMonetize (html5.gamemonetize.co) והאתר פותח אותם ב-iframe,
// כפי שהרשת מתירה. התמונות נטענות מ-img.gamemonetize.com.
import { writeFile } from "node:fs/promises";

const WANT = Number(process.argv[2]) || 250;
const PAGES = Number(process.argv[3]) || 30;
const out = new URL("../data/external-games.js", import.meta.url);

// משחקים שמשתמשים בשם/דמות של מותג אחר (כנראה בלי רישיון) — לא מכניסים אותם לאתר.
const BLOCK = /minecraft|mcraft|skibidi|sprunki|squid|456|poppy|huggy|banban|garten|roblox|among|impostor|geometry ?dash|fireboy|watergirl|bluey|labubu|trump|brainrot|baby hazel|barbie|sponge ?bob|sonic|mario|pok[eé]mon|pikachu|naruto|gta|fnaf|freddy|spider.?man|spider kid|hulk|batman|superman|marvel|disney|frozen|elsa|peppa|paw patrol|bts|tetris|pac.?man|subway surf|temple run|cut the rope|angry bird|flappy|ratomilton|\b67\b|noob vs pro|steve|creeper|hello kitty|lol surprise|toca|bluey|kpop|demon hunters|italian|tung|labubu|stumble|fall guys|wednesday|addams|harry potter|shrek|minion|lego|nerf|nfl|nba|fifa|pubg|fortnite|free fire|call of duty|counter.?strike|cs.?go|valorant|zelda|kirby|yoshi|smurf|scooby|tom and jerry|ben 10|dora|masha|cocomelon|jojo|anime girl|waifu/i;

// ז'אנרים שמוכרים מאתרים כמו Poki. כל שורה: מילות חיפוש בשם המשחק → קטגוריה בעברית → כמה לקחת.
const W = words => new RegExp("\\b(" + words + ")\\b", "i");
const GENRES = [
  [W("moto|motorbike|bike|bikes|dirt bike|motocross|wheelie|bmx"), "מרוצים", 10],
  [W("drift|car|cars|racing|race|racer|truck|parking|taxi|bus|traffic|stunt|stunts|ramp|ramps|drive|driving|kart|highway"), "מרוצים", 16],
  [W("basketball|hoop|hoops|dunk"), "ספורט", 5],
  [W("soccer|football|goal|penalty"), "ספורט", 6],
  [W("pool|billiard|billiards|snooker|8 ball|9 ball"), "ספורט", 3],
  [W("golf|bowling|tennis|baseball|volleyball|hockey|boxing|ski|skate|surf|archery"), "ספורט", 8],
  [/\b2 ?players?\b|two players?|\bduo\b|for 2\b/i, "שני שחקנים", 12],
  [/\.io\b|\bio\b|multiplayer|online\b/i, "IO", 10],
  [W("sniper|shoot|shooter|shooting|gun|guns|fps|strike|war|tank|tanks|army|soldier|commando"), "יריות", 16],
  [W("stickman|ragdoll|archer|ninja|fight|fighter|fighting|kombat|hero|sword|knight|samurai|kung fu"), "אקשן", 14],
  [W("zombie|zombies|monster|monsters|survival|survive|horror"), "אקשן", 10],
  [W("parkour|obby|jump|jumper|runner|run|rush|dash|escape"), "הרפתקאות", 14],
  [W("adventure|quest|island|dungeon|treasure|pirate|platformer"), "הרפתקאות", 8],
  [W("chess|checkers|solitaire|mahjong|klondike|freecell|domino|dominoes|backgammon|ludo|card|cards|sudoku|crossword|word|words|bingo"), "קלאסי", 14],
  [W("bubble|bubbles|snake|pong|brick|bricks|breakout|pinball|tic tac toe|2048|match 3|match3|jewel|jewels|gem|gems|candy"), "קלאסי", 12],
  [W("merge|sort|puzzle|blocks?|hole|tiles?|nuts|screw|connect|draw|physics|maze|logic|jigsaw|color"), "חשיבה", 20],
  [W("idle|clicker|tycoon|simulator|farm|cooking|restaurant|cafe|shop|chef"), "קליל", 12],
  [W("dress up|dress|makeup|fashion|princess|salon|nail|nails|hair|doll|cake|coloring"), "לבנות", 10]
];
const FALLBACK = {
  Racing: "מרוצים", Shooting: "יריות", Action: "אקשן", Stickman: "אקשן", Sports: "ספורט", Soccer: "ספורט",
  Puzzle: "חשיבה", Bejeweled: "חשיבה", Arcade: "קלאסי", Adventure: "הרפתקאות", Girls: "לבנות", Cooking: "לבנות",
  Clicker: "קליל", Hypercasual: "קליל", Multiplayer: "IO", ".IO": "IO", "2 Player": "שני שחקנים", "3D": "אקשן", Boys: "אקשן"
};

const ENT = { amp: "&", ndash: "–", mdash: "—", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };
const decode = s => String(s ?? "").replace(/&(#\d+|[a-z]+);/gi, (m, e) => e[0] === "#" ? String.fromCodePoint(+e.slice(1)) : ENT[e.toLowerCase()] ?? m);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clean = s => decode(s).replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

// 1) מורידים את הקטלוג
const all = new Map();
for (let page = 1; page <= PAGES; page++) {
  let res;
  for (let tries = 0; tries < 5; tries++) {          // GameMonetize מגביל קצב: מחכים ומנסים שוב
    res = await fetch(`https://gamemonetize.com/feed.php?format=0&num=100&page=${page}`);
    if (res.status !== 429) break;
    await sleep(5000 * (tries + 1));
  }
  await sleep(1200);
  if (!res.ok) { console.warn(`\nעמוד ${page}: ${res.status}`); continue; }
  let list;
  try { list = await res.json(); } catch { console.warn(`עמוד ${page}: לא JSON, מדלג`); continue; }
  if (!Array.isArray(list) || !list.length) break;
  for (const g of list) all.set(g.id, g);
  process.stdout.write(`\rנסרקו ${all.size} משחקים`);
}
console.log();

// 2) מסננים: רק משחקים עם כתובת https, תמונה, תיאור סביר, ובלי מותגים של אחרים
const pool = [...all.values()].filter(g =>
  String(g.url).startsWith("https://html5.gamemonetize.co/") && g.thumb &&
  clean(g.description).length > 60 && !BLOCK.test(g.title + " " + g.tags + " " + g.description));

// 3) בוחרים לפי ז'אנרים (כל משחק פעם אחת), ואז משלימים לפי הקטגוריה המקורית
const used = new Set(), picked = [];
const take = (g, cat, hot) => {
  used.add(g.id);
  picked.push({
    id: "gm-" + g.id,
    title: clean(g.title),
    cat,
    src: g.url,
    thumb: g.thumb,
    desc: clean(g.description).slice(0, 260),
    keys: clean(g.instructions).slice(0, 200),
    author: "GameMonetize",
    license: "הטמעה מורשית דרך GameMonetize",
    repo: "https://gamemonetize.com",
    external: true,
    ...(hot ? { hot: true } : {})
  });
};
for (const [re, cat, n] of GENRES) {
  pool.filter(g => !used.has(g.id) && re.test(clean(g.title))).slice(0, n)
    .forEach((g, i) => take(g, cat, i === 0));
}
for (const g of pool) {
  if (picked.length >= WANT) break;
  if (!used.has(g.id)) take(g, FALLBACK[g.category] || "קליל");
}
picked.splice(WANT);

await writeFile(out, "// נוצר אוטומטית ע\"י scripts/update-games.mjs — לא לערוך ידנית\nwindow.GOGLI_EXTERNAL = " +
  JSON.stringify(picked, null, 1) + ";\n");
const byCat = picked.reduce((m, g) => (m[g.cat] = (m[g.cat] || 0) + 1, m), {});
console.log(`נשמרו ${picked.length} משחקים מתוך ${pool.length} מתאימים:`, byCat);
