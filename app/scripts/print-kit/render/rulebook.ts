/**
 * ルールブック(A4縦2枚)。1枚目は年齢確認と約束ごと・遊び方の流れ、2枚目は飲み代まわりの
 * 仕組みと、アプリ版との違い。貼り合わせの手順はここに書かない(READMEが持つ)。
 * 約束ごとの文言は src/components/AgeGate.tsx に揃える。
 */
import { PLAYER_COLORS } from "../../../src/data/playerColors";
import { DEFAULT_ELIMINATION_THRESHOLD } from "../../../src/logic/elimination";
import { GO_PASS_EXEMPTION, MAX_SHOP_LEVEL, RENT_GROWTH_LABEL } from "../../../src/logic/rent";
import { JAIL_ESCAPE_COST, JAIL_SKIP_TURNS, TAXI_OWNER_JAIL_TURNS } from "../../../src/state/gameReducer";
import { SHEET } from "../layout";
import { pageDocument, type Sheet } from "./page";
import { INK, esc } from "./util";

const PLAYERS = PLAYER_COLORS.length;
const ACCENT = "#c8172a";
const INNER_HEIGHT_MM = SHEET.heightMm - 2 * SHEET.marginMm;

const RULEBOOK_CSS = `
.page { min-height: ${INNER_HEIGHT_MM}mm; display: flex; flex-direction: column; gap: 4mm; color: ${INK}; }
h1 { margin: 0; font-family: "Yusei Magic", sans-serif; font-size: 9mm; line-height: 1.1; }
h1 small { font-family: Jost, sans-serif; font-size: 3.2mm; letter-spacing: 0.3mm; margin-left: 3mm; color: #555; }
h2 { margin: 0 0 1.2mm; font-size: 4.8mm; font-weight: 900; border-left: 1.6mm solid ${ACCENT}; padding-left: 2mm; }
p, li { font-size: 3.7mm; line-height: 1.55; margin: 0; }
ul, ol { margin: 0; padding-left: 5mm; }
li + li { margin-top: 0.8mm; }
section { flex: none; }
.promises { border: 0.5mm solid ${ACCENT}; border-radius: 2mm; padding: 3mm 4mm; }
.promises h2 { border-left-color: ${ACCENT}; color: ${ACCENT}; }
.promises .lead { margin-bottom: 1.5mm; }
.promises li strong { font-weight: 900; }
.caveat { margin-top: 2mm; padding: 1.6mm 2.4mm; background: #fbe9ec; font-weight: 700; font-size: 3.7mm; }
.fill { flex: 1 1 auto; }
.foot { font-size: 2.4mm; color: #666; text-align: right; }
.diff li strong { font-weight: 900; }
`;

const li = (strong: string, rest = "") => `<li><strong>${esc(strong)}</strong>${esc(rest)}</li>`;
const plain = (text: string) => `<li>${esc(text)}</li>`;
const para = (text: string) => `<p>${esc(text)}</p>`;
const title = (page: number) =>
  `<h1>飲もポリー<small>NOMOPOLY / ルールブック ${page}/2</small></h1>`;
const box = (name: string, heading: string, inner: string, cls = "") =>
  `<section data-box="${esc(name)}"${cls ? ` class="${esc(cls)}"` : ""}><h2>${esc(heading)}</h2>${inner}</section>`;

function pageOne(): Sheet {
  const promises = box(
    "promises",
    "遊ぶ前の約束ごと(20歳以上の人だけで遊ぶ)",
    para(
      "飲もポリーは、お酒を飲みながら遊ぶすごろくです。20歳未満の飲酒は法律で禁じられています。" +
        "始める前に、全員が20歳以上であることをその場で確かめてください。",
    ).replace("<p>", '<p class="lead">') +
      `<ul>` +
      li("一気飲みをしない。", "急な大量摂取は命に関わります。ゲームの指示より自分の体調を優先してください。") +
      li("飲めない人に飲ませない。", "体質・服薬・妊娠中など、飲めない事情はさまざまです。") +
      li("お茶やノンアルでも成立します。", "1 unitの中身はその場で自由に決められます。全員ソフトドリンクでも遊べます。") +
      li("飲んだら運転しない。", "自転車も同じです。") +
      `</ul>` +
      `<p class="caveat" data-caveat>${esc("カード名は演出であって、実際に一気飲みはしません。")}${esc(
        "共同基金カードの「一気飲み」も、1 unitずつ区切って自分のペースで飲みます。",
      )}</p>`,
    "promises",
  );

  const goal = box(
    "goal",
    "このゲームについて",
    para(
      `飲み屋街の40マスを回るすごろくです。遊べるのは最大${PLAYERS}人。お金の代わりに「unit」(飲む量の単位)をやり取りします。` +
        `累計${DEFAULT_ELIMINATION_THRESHOLD} unit(脱落ライン)に達した人から脱落し、飲まされ過ぎない人が上位になります。`,
    ),
  );

  const flow = box(
    "flow",
    "遊び方の流れ",
    `<ol>` +
      plain("全員のコマをGOに置く。スコアシートに自分の名前を書く。順番を決める。") +
      plain("自分の番: サイコロを2個振り、出た目の合計だけ時計回りに進む。") +
      plain(`GOを通る(ちょうど止まる)たびに、免除権チップ${GO_PASS_EXEMPTION} unit分をもらう。`) +
      plain("持ち主のいない店に止まったら、買うか見送るかを決める。買うなら、価格と同じ量の飲み代が発生する。") +
      plain("他の人の店に止まったら、権利書の早見表で飲み代を読み、その量を飲む。同じ量が、持ち主に免除権として入る。") +
      plain("チャンス・共同基金のマスでは、その山から1枚引いて書いてあるとおりにする。引いたカードは捨て札にする。") +
      plain("税のマス(深夜料金・高級店の会計)は、書いてある量を飲む。喫煙所とタクシー待機所への立ち寄りは何も起きない。") +
      plain(
        `「終電を逃した」に止まるとタクシー待機所へ移り、${JAIL_SKIP_TURNS}ターン休み(タクシー会社の持ち主は${TAXI_OWNER_JAIL_TURNS}ターン)。` +
          `${JAIL_ESCAPE_COST} unit飲むか、タクシーチケットを使うと、すぐ出られる。`,
      ) +
      plain("自分の店で改装・抵当・交渉をしたければ、サイコロの前後に行う。終わったら次の人へ。") +
      `</ol>`,
  );

  const body =
    `<div class="page">${title(1)}${promises}${goal}${flow}<div class="fill"></div>` +
    `<div class="foot">${esc("お酒は20歳になってから。飲み過ぎには気をつけて。")}</div></div>`;
  return { name: "rulebook-1", html: pageDocument(body, RULEBOOK_CSS) };
}

function pageTwo(): Sheet {
  const cost = box(
    "drink-cost",
    "飲み代の読み方と払い方",
    para("店の飲み代は、その権利書の早見表を見る。店の改装レベル(土地のみ〜最大)の行を読む。同じ色の店をすべて持つ人(独占)は、独占の列を読む。") +
      `<ul>` +
      plain("コンビニは持っている軒数、タクシー会社・送迎バス会社はサイコロ1個の目で決まる。権利書の欄に書いてある。") +
      plain("飲み代が出たら、次のどれかで払う。免除権チップで打ち消す/抵当に入れて免除権を得る/交渉する/飲む。") +
      plain("今は飲みたくないときは先送りできる。先送りした量はスコアシートの「先送り」欄に書き、後で飲んだら格子に塗る。") +
      plain("先送りした量は、脱落ラインの数え方には入らない。飲んだときに初めて格子へ塗る。") +
      `</ul>`,
  );

  const build = box(
    "build",
    "改装",
    para(
      `自分の番に、自分の店を1段ずつ改装できる(最大で${MAX_SHOP_LEVEL}段)。改装費は権利書に書いてある量の飲み代で、レベルタイルを店の上に置く。` +
        "抵当中の店は改装できない。",
    ),
  );

  const mortgage = box(
    "mortgage",
    "抵当",
    para(
      "飲み代を払えないとき、自分の店を抵当に入れると、権利書の「抵当」の量の免除権を得る。抵当中の店は、飲み代を取れない。" +
        "取り戻すには、権利書の「返済」の量の飲み代を払う。",
    ),
  );

  const negotiate = box(
    "negotiate",
    "交渉",
    para(
      "自分の番に、他の人へ交渉を持ちかけられる。店・免除権・タクシーチケットを出し合い、相手が承諾すれば交換する。" +
        "飲み代が出たときは、店を渡して相手に肩代わりしてもらう、罰ゲームで済ませる、という決着もつけられる。" +
        "罰ゲームの中身は卓で決め、無理のないものにする。",
    ),
  );

  const out = box(
    "elimination",
    "脱落と順位",
    para(
      `累計の飲酒量が${DEFAULT_ELIMINATION_THRESHOLD} unitに達したら脱落。持っていた店はすべて更地に戻り、先送り分も消える。` +
        "自分から降りる(自己破産)こともできる。" +
        "順位は、最後の1人まで続けるなら脱落が遅い順。最初の脱落で終えるなら、累計の飲酒量が少ない順。",
    ),
  );

  const growth = RENT_GROWTH_LABEL.normal.label;
  const diffs = box(
    "differences",
    "アプリ版との違い",
    `<ul class="diff">` +
      li("成長率: ", `飲み代の上がり方は「${growth}」に固定。権利書の早見表がそのまま使える。`) +
      li("カードの重み: ", "アプリでは出やすさに差があるカードを、紙では同じカードの枚数で再現している。よく出るカードは複数枚ある。") +
      li("引いたカード: ", "引いたら捨て札にし、山が尽きたら捨て札を切り直して山に戻す。") +
      li("店名の付け替え: ", "アプリの店名を自分で付けるモードは、紙版では省略している。必要に応じて鉛筆で書き換えてもよい。") +
      li("終了条件: ", "アプリは設定で選ぶ。紙版は、始める前に卓で決める。「最初の脱落で終了」か「最後の1人まで」。") +
      `</ul>`,
  );

  const body = `<div class="page">${title(2)}${cost}${build}${mortgage}${negotiate}${out}${diffs}<div class="fill"></div></div>`;
  return { name: "rulebook-2", html: pageDocument(body, RULEBOOK_CSS) };
}

export function rulebookSheets(): Sheet[] {
  return [pageOne(), pageTwo()];
}
