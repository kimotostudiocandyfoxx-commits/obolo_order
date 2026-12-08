import { gameDocument, type GameView } from '@obolo/shared';

/**
 * Client 2026-12-07 (海王星のショー): a game's attract demo — the game playing by itself, silent and untouchable, on a
 * cabinet's screen in the show (the arcade's own demo loop). The fixed harness (gameDocument) is used as it is; a little
 * pretend player is slipped in before the game's code: it starts the game at once, moves (keys and a wandering pointer)
 * and taps now and then, starts again at once when a run ends (no 「ゲームオーバー／スコア」 screen, client 2026-12-08), and
 * never reports a run ending (no end card, no score).
 * The harness has no sound, so the demo is silent by itself.
 */
export const DEMO_MARK = 'var game=null;';

export const DEMO_JS =
  'var _send=send;send=function(t,e){if(t!=="over")_send(t,e);};' +
  'var _dt=0;setInterval(function(){_dt+=0.25;' +
  'if(Math.random()<0.3){I.left=Math.random()<0.5;I.right=!I.left&&Math.random()<0.6;}' +
  'if(Math.random()<0.25){I.up=Math.random()<0.4;I.down=!I.up&&Math.random()<0.3;}' +
  'I.x=G.W*(0.5+0.38*Math.sin(_dt*0.9+Math.sin(_dt*0.37)*2));I.y=G.H*(0.55+0.3*Math.sin(_dt*0.63+1));' +
  'if(Math.random()<0.35){I.tapped=true;I.pressed=true;}else I.pressed=Math.random()<0.15;' +
  'if(G.state==="title")I.tapped=true;' +
  '},250);' +
  // client 2026-12-08: a demo never shows 「ゲームオーバー／スコア」 — a run that ends starts again straight away
  'G.over=G.win=function(){if(G.state!=="play")return;G.state="demo";setTimeout(function(){if(G.state==="demo")start();},0);};';

/** the game's page with the pretend player in it; null when the harness has changed so it cannot be slipped in */
export function demoDocument(g: Pick<GameView, 'code' | 'title' | 'howTo' | 'tags'>): string | null {
  const doc = gameDocument({ code: g.code, title: g.title, howTo: g.howTo, tags: g.tags });
  const at = doc.indexOf(DEMO_MARK);
  if (at < 0) return null;
  return doc.slice(0, at) + DEMO_JS + doc.slice(at);
}
