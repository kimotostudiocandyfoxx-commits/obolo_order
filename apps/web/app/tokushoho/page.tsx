import { INVITE_GIFT_JPY, INVITE_GIFT_MANA, JUNIOR_MONTHLY_PAY_MAX_JPY, KONBINI_MIN_JPY, MANA_BALANCE_MAX, MANA_GEMS, MINOR_MONTHLY_PAY_MAX_JPY, MONTHLY_GRANT_MANA, OPERATOR, ORDER_PASSES, ORDER_PRICE_JPY } from '@obolo/shared';
import type { ReactNode } from 'react';
import { LegalPage } from '@/components/LegalPage';
import { PayMethods } from './PayMethods';

const TITLE = '特定商取引法に基づく表記';
export const metadata = { title: TITLE };

/** 88円・888円・8,888円 — and each gem's mana (P-BILL-1, MANA_GEMS: 1 yen = 1 mana, client 2026-11-24) */
const yen = (n: number) => n.toLocaleString('ja-JP');
const GEM_PRICES = MANA_GEMS.map((g) => `${yen(g.priceJpy)}円`).join('・');
const GEM_LINES = MANA_GEMS.map((g) => `${yen(g.priceJpy)}円（${yen(g.mana)}マナ）`).join('、');
/** client 2026-11-29: the Order passes — 1か月 88円・2か月 176円 … */
const PASS_LINES = ORDER_PASSES.map((p) => `${p.months}か月 ${yen(p.priceJpy)}円`).join('・');
const STRIPE_METHODS = `クレジットカード・Apple Pay・Google Pay・PayPay・コンビニ払い（${yen(KONBINI_MIN_JPY)}円以上のお支払いのみ。オーダーパスは2か月分${yen(ORDER_PASSES[1].priceJpy)}円から）・銀行振込（振込手数料はお客様のご負担になります）。いずれも Stripe による決済です。エクリプス（月額）はクレジットカード・Apple Pay・Google Pay などで、毎月自動でお支払いになります`;

/**
 * 〔特定商取引法に基づく表記〕 for the ¥88/month Eclipse subscription, the Order passes, the invitation's gift and the mana
 * gems (P-BILL-1, client 2026-11-29; linked from the payment screen, the settings and
 * next to 〔利用規約〕〔プライバシーについて〕). The operator's details come from OPERATOR (packages/shared/src/legal.ts,
 * client 2026-11-24); the phone number is disclosed on request, not published.
 */
const ITEMS: { term: string; body: ReactNode }[] = [
  { term: '販売事業者', body: OPERATOR.company },
  { term: '運営責任者', body: OPERATOR.manager },
  { term: '所在地', body: OPERATOR.address },
  { term: '電話番号', body: OPERATOR.phone },
  { term: 'メールアドレス', body: OPERATOR.email },
  { term: '販売価格', body: `エクリプス（OBOLO ORDER 月額）：月額${ORDER_PRICE_JPY}円（税込）。毎月${MONTHLY_GRANT_MANA}マナが加わります。` },
  {
    term: '販売価格（オーダーパス）',
    body: `${PASS_LINES}（税込）。オーダーパスは、先に払った期間のあいだ OBOLO ORDER を使える先払いのパスです（自動で続くことはありません）。1か月ごとに${MONTHLY_GRANT_MANA}マナが加わります。`,
  },
  { term: '販売価格（マナジェム）', body: `${GEM_PRICES}（税込）。マナジェムは、Obolo Order の方が、マナが足りない時に買えるアプリの中のマナです。それぞれ ${GEM_LINES} が加わります。` },
  {
    term: '販売価格（招待状の贈りもの）',
    body: `招待状1通につき ${INVITE_GIFT_JPY}円（税込）、または ${INVITE_GIFT_MANA}マナ。招待された友だちの、最初のマナジェム（${INVITE_GIFT_MANA}マナ）になります。まだ使われていない招待状は取り消すことができ、その時は ${INVITE_GIFT_MANA}マナがあなたのマナにもどります（お金での返金ではありません）。`,
  },
  { term: '商品代金以外の必要料金', body: 'インターネットにつなぐための通信料は、お客様のご負担になります。' },
  { term: '支払方法', body: <PayMethods stripe={STRIPE_METHODS} /> },
  {
    term: '支払時期',
    body: 'エクリプス：初回はお申し込みの時。そのあとは毎月の更新日（お申し込みの日と同じ日）に、自動でお支払いになります。オーダーパス・マナジェム・招待状の贈りもの：お申し込みの時に、一回だけお支払いになります（自動で続くことはありません）。コンビニ払いは払込票の期限（3日）まで、銀行振込は案内された振込先へお支払いください。',
  },
  {
    term: '提供時期',
    body: `エクリプス：お支払いが済んだその時から、すぐに使えます。マナジェム：お支払いが済むとすぐに、マナがあなたのマナに加わります。オーダーパス：お支払いが済むとすぐに始まり、最初の${MONTHLY_GRANT_MANA}マナが加わります。2か月目からは、毎月の同じ日に${MONTHLY_GRANT_MANA}マナが加わります。まだ残りのあるオーダーパスや、続いているエクリプスの更新日がある時は、そのあとに続けて足されます。招待状の贈りもの：お支払いが済むと、招待状が使えるようになります。コンビニ払い・銀行振込は、お支払いが確認できてから提供します。`,
  },
  {
    term: '18さい未満の方',
    body: `お支払いの前に、保護者の方の同意を得てください（最初のお支払いの前に、アプリの中でたしかめます）。18さい未満の方がお支払いになれるのは、すべてを合わせて1か月（毎月マナがふえる日から、次にふえる日まで）に、中学生までの方は${yen(JUNIOR_MONTHLY_PAY_MAX_JPY)}円まで、高校生の方は${yen(MINOR_MONTHLY_PAY_MAX_JPY)}円までです。`,
  },
  {
    term: 'マナについて',
    body: `マナに有効期限はなく、次の月にもそのまま持ち越せます。1人が持てるマナは${yen(MANA_BALANCE_MAX)}マナまでで、それをこえるお買い上げはできません。マナはアプリの中だけで使え、人にあげたり、お金に換えたりはできません。`,
  },
  {
    term: '解約・返品（オーダーパス）',
    body: 'オーダーパスは自動で続かないため、解約の手続きはいりません。期間が終わると住人にもどり、作ったものは消えません。デジタルのサービスのため、お支払いの後の返品・返金はできません（法律で返金が必要な場合を除きます）。まちがって二重にお支払いになった時は、お問い合わせから対応します。',
  },
  {
    term: '解約・返品（エクリプス）',
    body: '〔設定〕→〔エクリプス（月¥88）〕→〔支払い方法の変更・解約〕から、いつでも解約できます。解約しても、その月の終わり（次の更新日の前日）までは使えます。次の更新日からお支払いは止まります。日割りでの返金はありません。デジタルのサービスのため、返品はできません。まちがって二重にお支払いになった時は、お問い合わせから返金します。',
  },
  {
    term: '返品・返金（マナジェム）',
    body: 'マナジェムはデジタルの品のため、マナが加わった後の返品・返金はできません（法律で返金が必要な場合を除きます）。マナはアプリの中だけで使え、人にあげたり、お金に換えたりはできません。マナが加わらなかった時や、まちがって二重にお支払いになった時は、お問い合わせから対応します。',
  },
  { term: '動作環境', body: 'スマートフォン（iPhone の Safari、Android の Chrome）またはパソコン（Chrome・Safari・Edge）の新しい版。インターネットへの接続が必要です。' },
];

export default function TokushohoPage() {
  return (
    <LegalPage>
      <article>
        <h1 className="text-lg font-black">{TITLE}</h1>
        <dl className="mt-4 divide-y divide-white/10 rounded-3xl border border-white/10 bg-white/5 px-4">
          {ITEMS.map((it) => (
            <div key={it.term} className="py-3 text-[14px] leading-relaxed">
              <dt className="font-bold text-amber-100">{it.term}</dt>
              <dd className="mt-1 text-white/80">{it.body}</dd>
            </div>
          ))}
        </dl>
      </article>
    </LegalPage>
  );
}
