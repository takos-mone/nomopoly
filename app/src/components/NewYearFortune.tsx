import { useEffect, useRef, useState } from "react";
import { GameBoard } from "./three/GameBoard";
import { IDLE_DICE, type DiceView } from "./three/Dice3D";
import type { CardView } from "./three/Card3D";
import { createInitialState, gameReducer } from "../state/gameReducer";
import { useTokenAnimation } from "../hooks/useTokenAnimation";
import "./NewYearFortune.css";

type Spot = "CHANCE" | "COMMUNITY CHEST" | "TAX" | "FREE PARKING" | "GO" | "JAIL";
type Reading = { title: string; message: string; rank: string; spot: Spot; steps: number; dice: [number, number] };
const ROUTE: Record<number, { spot: Spot; square: number }> = {
  2: { spot: "COMMUNITY CHEST", square: 2 }, 4: { spot: "TAX", square: 4 },
  7: { spot: "CHANCE", square: 7 }, 10: { spot: "JAIL", square: 10 },
};
const DICE_BY_TOTAL: Record<number, Array<[number, number]>> = {
  2: [[1, 1]], 4: [[1, 3], [2, 2], [3, 1]],
  7: [[1, 6], [2, 5], [3, 4], [4, 3], [5, 2], [6, 1]],
  10: [[4, 6], [5, 5], [6, 4]],
};
const CHANCE = [
  ["BREAKTHROUGH", "今までの努力がついに花開く年。迷ったら挑戦あるのみ！", "大吉"],
  ["SLOW AND STEADY", "急がば回れ。焦らず一歩ずつ進めば、気づけば良い一年に。", "小吉"],
  ["BAD INVESTMENT", "うまい話には裏があるかも。衝動買いと謎の投資話には要注意！", "凶"],
];
const COMMUNITY = [
  ["BEST FRIENDS", "一生付き合える仲間に恵まれる年。今いる友人を大切に。", "中吉"],
  ["REUNION", "久しぶりの友人との再会に幸運あり。懐かしい人に連絡してみよう。", "中吉"],
  ["HELPING HAND", "困ったときには誰かが助けてくれる年。あなたも誰かの力になろう。", "中吉"],
  ["NEW CONNECTION", "新しいコミュニティに幸運あり。普段関わらない人とも話してみよう。", "中吉"],
  ["LOVE & FRIENDSHIP", "友人関係から素敵な縁が生まれるかも。身近な人を大切に。", "中吉"],
];
const OTHER: Record<string, [string, string, string]> = {};
function rollReading(steps: number, dice: [number, number]): Reading {
  const spot = ROUTE[steps].spot;
  let title: string, message: string, rank: string;
  if (spot === "CHANCE" || spot === "COMMUNITY CHEST") {
    const pool = spot === "CHANCE" ? CHANCE : COMMUNITY;
    [title, message, rank] = pool[Math.floor(Math.random() * pool.length)];
  } else if (spot === "TAX") {
    title = "深夜料金"; message = "来年は大損になるかも。飲み会ではちゃんと終電で帰りましょう。財布の紐を緩めすぎないよう注意！"; rank = "大凶";
  } else if (spot === "JAIL") {
    title = "タクシー待機所"; message = "来年も特に何の変哲もない平々凡々な年になるでしょう。頑張りすぎず、怠けすぎず、ゆっくり過ごしていきましょう。"; rank = "吉";
  } else [title, message, rank] = OTHER[spot] ?? [spot, "", "小吉"];
  return { title, message, rank, spot, steps, dice };
}
export function NewYearFortune() {
  const [reading, setReading] = useState<Reading | null>(null);
  const [rolling, setRolling] = useState(false);
  const [showcase, setShowcase] = useState(true);
  const [gameState, setGameState] = useState(() => gameReducer(createInitialState(), { type: "START_GAME", names: ["あなた"] }));
  const [diceView, setDiceView] = useState<DiceView>(IDLE_DICE);
  const [pendingReading, setPendingReading] = useState<Reading | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [cardView, setCardView] = useState<CardView | null>(null);
  const cardSequence = useRef(0);
  const visualPositions = useTokenAnimation(gameState.players, gameState.squares.length, []);
  useEffect(() => {
    if (!pendingReading) return;
    // 着地後に間を取り、カードが回る予告演出を挟んでから内容を明かす。
    const landingTimer = window.setTimeout(() => {
      setRevealing(true);
      const isCard = pendingReading.spot === "CHANCE" || pendingReading.spot === "COMMUNITY CHEST";
      if (isCard) {
        cardSequence.current += 1;
        setCardView({
          pile: pendingReading.spot === "CHANCE" ? "chance" : "communityChest",
          name: pendingReading.title,
          description: `${pendingReading.rank} · ${pendingReading.message}`,
          seq: cardSequence.current,
        });
      }
      revealTimer = window.setTimeout(() => {
        setReading(pendingReading);
        setCardView(null);
        setPendingReading(null);
        setRevealing(false);
      }, isCard ? 1900 : 1900);
    }, pendingReading.steps * 300 + 1100);
    let revealTimer: number | undefined;
    return () => {
      window.clearTimeout(landingTimer);
      if (revealTimer !== undefined) window.clearTimeout(revealTimer);
    };
  }, [pendingReading]);
  const roll = () => {
    if (rolling || reading) return;
    setShowcase(false);
    setRolling(true);
    const totals = [2, 4, 7, 10];
    const steps = totals[Math.floor(Math.random() * totals.length)];
    const diceOptions = DICE_BY_TOTAL[steps];
    const dice = diceOptions[Math.floor(Math.random() * diceOptions.length)];
    setDiceView({ rolling: true, count: 2, result: null });
    window.setTimeout(() => {
      // 出目を見せてサイコロを止めてから、確定した目を読める間を置いてコマを動かす。
      setDiceView({ rolling: false, count: 2, result: dice });
      window.setTimeout(() => {
        const destination = ROUTE[steps];
        const next = rollReading(steps, dice);
        setGameState((current) => ({ ...current, lastDice: dice, players: current.players.map((player) => ({ ...player, previousPosition: player.position, position: destination.square })) }));
        setPendingReading(next);
        setRolling(false);
      }, 1250);
    }, 1500);
  };
  const overlay = revealing ? (
    cardView ? <div className="fortune-card-draw-status" role="status">山札からカードを引いています…</div> : (
    <div className="fortune-reading-suspense" role="status" aria-live="polite">
      <div className="fortune-reading-orbit"><span>?</span></div>
      <strong>運勢を読み解いています…</strong>
      <small>カードがめくれるまで、そのままお待ちください</small>
    </div>
    )
  ) : reading ? (
    <div className="fortune-world-result">
      <div className={`notice-card notice-card--${reading.spot === "CHANCE" ? "chance" : reading.spot === "COMMUNITY CHEST" ? "community" : reading.spot === "TAX" ? "landing" : "skip"}`}>
        <span className="notice-card__tag">{reading.spot === "CHANCE" ? "チャンスカード" : reading.spot === "COMMUNITY CHEST" ? "共同基金カード" : reading.spot === "TAX" ? "深夜料金 · 金運" : "タクシー待機所"}</span>
        <div className="notice-card__icon" aria-hidden="true">🎴</div>
        <h3 className="notice-card__title">{reading.title}</h3>
        <p className="fortune-rank">{reading.rank}</p>
        <p className="notice-card__detail">{reading.message}</p>
        <p className="fortune-invite">そんなあなたのお正月に！みんなで一緒にNOMOPOLY！！</p>
        <a className="fortune-return-link" href={import.meta.env.BASE_URL}>→NOMOPOLYを遊ぶ</a>
      </div>
    </div>
  ) : pendingReading ? <></> : (
    <div className="fortune-board-controls">
      <div className="fortune-board-title">2027運勢占い</div>
      <button className="primary-button" onClick={roll} disabled={rolling}>{rolling ? "🎲 サイコロを振っています…" : "🎲　サイコロを振る"}</button>
    </div>
  );
  return <main className="fortune-shell">
    <div className="fortune-existing-board"><GameBoard title="2027運勢占い" state={gameState} onSelectSquare={() => {}} visualPositions={visualPositions} diceView={diceView ?? IDLE_DICE} cardView={cardView} flat={false} onFlatChange={() => {}} minimal showFlatToggle={false} showDirectory={false} newYearWorld cameraShowcase={showcase} overlay={overlay} /></div>
  </main>;
}
