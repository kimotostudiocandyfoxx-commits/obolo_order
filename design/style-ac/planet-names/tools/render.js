const { chromium } = require('playwright');
const WT='/tmp/claude-0/wt-pnames/design/style-ac';
const P={moon:['月','MOON','moon-a'],saturn:['土星','SATURN','saturn-b'],jupiter:['木星','JUPITER','jupiter-a'],mercury:['水星','MERCURY','mercury-b'],mars:['火星','MARS','mars-a'],venus:['金星','VENUS','venus-a'],uranus:['天王星','URANUS','uranus-c'],pluto:['冥王星','PLUTO','pluto-d'],neptune:['海王星','NEPTUNE','neptune-a']};
(async()=>{
 const b=await chromium.launch();const pg=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
 const jobs=JSON.parse(process.argv[2]);
 for(const [p,o,pos,sz] of jobs){
  const [ja,en,st]=P[p];
  const u=`file://${__dirname}/mock.html?p=${p}&o=${o}&pos=${pos}&sz=${sz}&ja=${encodeURIComponent(ja)}&en=${en}&stage=file://${WT}/homes/stage/${st}.jpg`;
  await pg.goto(u);await pg.evaluate(()=>document.fonts.ready);await pg.waitForTimeout(300);
  await pg.screenshot({path:`shots/${p}-${o}-${pos}-${sz}.png`});
 }
 await b.close();
})();
