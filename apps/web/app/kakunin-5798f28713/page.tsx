import Link from 'next/link';
import { JOURNEY } from '@obolo/shared';
import { PREVIEW_ONLY, STORIES } from '@/lib/onboarding/stories';

/**
 * /kakunin-5798f28713 — check each day's story on its own without walking the journey from day 1.
 * Nothing here touches the account's journey or story progress.
 */
export default function PreviewIndex() {
  const days = Object.keys({ ...STORIES, ...PREVIEW_ONLY }).map(Number).sort((a, b) => a - b);
  const jumps: { href: string; label: string }[] = [
    { href: '/kakunin-5798f28713/play?day=1&thru=3&gate=1', label: '▶ チェック画面とオープニング映像から通しで（毎回チェック画面から → 土星まで）' },
    { href: '/kakunin-5798f28713/play?day=1&gate=1', label: '▶ チェック画面とオープニング映像から（1日目だけ）' },
    { href: '/kakunin-5798f28713/play?day=1&thru=3', label: '▶ 最初から土星まで通しで（1日目の招待状 → 2日目の月 → 3日目の土星）' },
    { href: '/kakunin-5798f28713/parts', label: '✨ 物語の部品（会話の枠・名前札・テロップ・選択肢・ボタン・舞台）' },
    { href: '/kakunin-5798f28713/play?day=1', label: '1日目：冒頭（招待状からMONBANまで）の試作' },
    { href: '/kakunin-5798f28713/dj', label: '🎧 金星 DJ（音声エンジンの仮画面・横向き）' },
    { href: '/kakunin-5798f28713/story', label: '📖 新しい物語の台本（全場面・どの場面からでも／戻る・演出メモ）' },
    { href: '/kakunin-5798f28713/story-assets', label: '🎨 物語の素材（人物・場所・声・効果音／候補の見比べ）' },
    { href: '/kakunin-5798f28713/play?day=2&at=look', label: '2日目：月の神殿・ネオの姿づくりから' },
    { href: '/kakunin-5798f28713/play?day=2&at=egg', label: '2日目：バティ誕生から' },
    { href: '/kakunin-5798f28713/play?day=1&at=pause', label: '1日目：「やめておく」（その日を終える）' },
    { href: '/kakunin-5798f28713/play?day=2&at=riddles', label: '2日目：8つの謎の札から' },
    { href: '/kakunin-5798f28713/play?day=3&at=screen', label: '3日目：Bluenaの投影から' },
    { href: '/kakunin-5798f28713/play?day=3&at=seal', label: '3日目：謎2が解けるところから' },
    { href: '/kakunin-5798f28713/play?day=3&at=saturn', label: '3日目：コロリン（本物のころりんぱで、つぶやいて自分の部屋へ）から' },
    { href: '/kakunin-5798f28713/play?day=4&at=jupiter', label: '4日目：木星（コロリン2つからシール→シール帳→シール蝶）から' },
    { href: '/kakunin-5798f28713/play?day=5&at=mercury', label: '5日目：水星（シールから歌→ジャケットが回る）から' },
    { href: '/kakunin-5798f28713/play?day=6&at=mars', label: '6日目：火星（曲にMV→▶で見る→裏スタジオ）から' },
    { href: '/kakunin-5798f28713/play?day=6&at=made', label: '6日目：大スクリーンにMVを映すところから' },
    { href: '/kakunin-5798f28713/play?day=7', label: '7日目：金星（DJ）' },
    { href: '/kakunin-5798f28713/play?day=8', label: '8日目：早送り（冥王星・海王星・天王星）→ 10日目の夜' },
    { href: '/kakunin-5798f28713/play?day=fv-pluto', label: '入会後：はじめての冥王星（クロコパトラ・本の流れ星・雪原のそり）' },
    { href: '/kakunin-5798f28713/play?day=fv-neptune', label: '入会後：はじめての海王星（オニモンク・深海の水族館・潜水艦ダイブ）' },
    { href: '/kakunin-5798f28713/play?day=fv-uranus', label: '入会後：はじめての天王星（MONBAN・ランウェイ・風船さんぽ）' },
    { href: '/kakunin-5798f28713/play?day=half-S001', label: '半月編：HALF-S001 冬と夏のたまご（2体目の相方）' },
    { href: '/kakunin-5798f28713/play?day=half-S002', label: '半月編：HALF-S002 中級ボイス（声のたね）' },
    { href: '/kakunin-5798f28713/play?day=half-S003', label: '半月編：HALF-S003 中級アート' },
    { href: '/kakunin-5798f28713/play?day=half-S004', label: '半月編：HALF-S004 中級ソング' },
    { href: '/kakunin-5798f28713/play?day=half-S005', label: '半月編：HALF-S005 中級ムービー' },
    { href: '/kakunin-5798f28713/play?day=half-S006', label: '半月編：HALF-S006 中級ラジオ' },
    { href: '/kakunin-5798f28713/play?day=half-S007', label: '半月編：HALF-S007 中級ブック' },
    { href: '/kakunin-5798f28713/play?day=half-S008', label: '半月編：HALF-S008 中級ゲーム' },
    { href: '/kakunin-5798f28713/play?day=half-S009', label: '半月編：HALF-S009 中級クラフト' },
    { href: '/kakunin-5798f28713/play?day=half-S010', label: '半月編：HALF-S010 ハーフムーン' },
    { href: '/kakunin-5798f28713/play?day=11&at=ticket', label: '11日目：地球から（太陽の神殿・エクリプスへ。支払いはデモ）' },
    { href: '/kakunin-5798f28713/play?day=11&at=branch', label: '11日目：太陽の神殿の分かれ道から' },
    { href: '/kakunin-5798f28713/play?day=11&at=order', label: '11日目：エクリプスの支払いから（デモ）' },
    { href: '/kakunin-5798f28713/card', label: '🤝 オボロカード（名刺・まるいコード・ダチの申しこみ）' },
    { href: '/kakunin-5798f28713/puni-image', label: 'ぷにぷにキャラの試作（絵のキャラ版・メッシュ変形）' },
    { href: '/kakunin-5798f28713/bati-chat', label: 'バティとの会話だけ（D03-S008：5往復＋読み上げ。ログイン中は自分のバティで本番どおり）' },
    { href: '/kakunin-5798f28713/robot', label: 'ロボット声のテスト（土星チュートリアル用：録音→ロボット声で再生）' },
    { href: '/kakunin-5798f28713/play?world=mars', label: '火星だけ（チュートリアルなし）' },
    { href: '/kakunin-5798f28713/play?world=mercury', label: '水星だけ（チュートリアルなし）' },
    { href: '/kakunin-5798f28713/play?world=saturn', label: '土星ころりんぱだけ（チュートリアルなし）' },
    { href: '/kakunin-5798f28713/play?world=jupiter', label: '木星パタパタだけ（チュートリアルなし）' },
  ];
  return (
    <main className="min-h-svh bg-[#07060d] px-5 pb-16 pt-[calc(24px+env(safe-area-inset-top))] text-white">
      <h1 className="text-center text-lg tracking-[0.4em] text-amber-100">確認用ページ</h1>
      <p className="mt-2 text-center text-xs text-white/50">日ごとにストーリーを確認できます。アカウントの進み具合には影響しません。</p>
      <h2 className="mb-2 mt-8 text-xs tracking-widest text-white/50">日ごとに最初から</h2>
      <div className="grid gap-2">
        {days.map((d) => (
          <Link key={d} href={`/kakunin-5798f28713/play?day=${d}`} className="rounded-2xl border border-amber-200/30 bg-white/5 px-4 py-3">
            <span className="text-amber-100">{d}日目</span>
            <span className="ml-3 text-sm text-white/70">{JOURNEY.find((j) => j.day === d)?.title ?? ''}</span>
          </Link>
        ))}
      </div>
      <h2 className="mb-2 mt-8 text-xs tracking-widest text-white/50">途中から</h2>
      <div className="grid gap-2">
        {jumps.map((j) => (
          <Link key={j.href} href={j.href} className="rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-sm">
            {j.label}
          </Link>
        ))}
      </div>
    </main>
  );
}
