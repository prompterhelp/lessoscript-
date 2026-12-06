/* ===== 59 student-fast: faster pages, student always shows the teacher's view, no random zoom-out ===== */
(function(){
if(typeof ch==='undefined'||typeof st!=='function'||typeof geo!=='function'||typeof ensurePg!=='function'){console.warn('59-student-fast: stage core not found, patch skipped');return}

/* 1) render size = what the screen really needs (was always the maximum). Zoomed views are re-rendered sharp by the crisp-zoom patch. */
PW=function(){const d=Math.min(window.devicePixelRatio||1,2);return Math.max(2200,Math.min(3200,Math.ceil(Math.max(W||0,screen.width||0)*d*1.6)))};

/* 2) view updates always carry the visible area (vw/vh) again. Without it, any update coming back from the student window reset the teacher's zoom. */
let sT=0,sLast=0;
st=function(){S.mvT=performance.now();S.own=S.mvT;if(sT)return;const w=Math.max(0,33-(performance.now()-sLast));
 sT=setTimeout(()=>{sT=0;sLast=performance.now();const p=P(),g=geo(),z=S.v.z;
  send({t:'st',i:S.i,v:{z:S.v.z,cx:S.v.cx,cy:S.v.cy},blank:S.blank,words:S.words&&p?p.words:null,vw:g?W/(g.bw*z):1,vh:g?H/(g.bh*z):1})},w)};

/* 3) decode a little further ahead */
ensurePg=function(i){for(let k=i-1;k<=i+3;k++){const p=S.pages[k];if(p&&!p.bmp&&!p.dec&&p.blob){p.dec=1;createImageBitmap(p.blob).then(b=>{p.bmp=b;need=1}).catch(()=>{}).finally(()=>{p.dec=0})}}};

/* 3b) a page never goes blank: when a page/pages message replaces page objects, the already decoded bitmaps move to the new object (same file) instead of being dropped; and if the full bitmap is missing for a moment, the small copy is drawn instead of nothing */
{const keep=(o,n)=>{if(o&&n&&o!==n&&o.bmp&&!n.bmp&&o.blob&&n.blob&&o.blob.size===n.blob.size&&Math.abs(o.w-n.w)<1&&Math.abs(o.h-n.h)<1){n.bmp=o.bmp;n.mip=o.mip;n.hi=o.hi;n.fr=n.fr||o.fr;o.bmp=o.mip=o.hi=null}};
 const pm=ch.onmessage;
 ch.onmessage=ev=>{const m=ev&&ev.data;if(!m||(m.t!=='page'&&m.t!=='pages'))return pm(ev);
  const old=S.pages.slice(),r=pm(ev),fix=()=>{S.pages.forEach((n,i)=>keep(old[i],n));need=1};
  fix();return r&&r.then?r.then(x=>{fix();return x}):r};
 const _d=draw;draw=function(){const g=geo(),p=g&&g.p;let sw=0;if(p&&!p.bmp&&p.mip){p.bmp=p.mip;sw=1}try{_d()}catch(e){}finally{if(sw)p.bmp=null}}}

if(!STU)return;

/* ---------- student window only ---------- */

/* 4) the student view is a mirror: no pan / zoom / double-click of its own (the first click used to move the page and push it back to the teacher) */
const _pd=cv.onpointerdown;
cv.onpointerdown=function(e){if(S.tool==='hand'||pts.size>=1)return;return _pd.call(this,e)};
addEventListener('wheel',e=>{if(e.target!==cv||S.media||S.flow)return;e.preventDefault();e.stopImmediatePropagation()},{passive:false,capture:true});
addEventListener('dblclick',e=>{if(e.target===cv){e.preventDefault();e.stopImmediatePropagation()}},true);

/* window size changes (first click = full screen): re-fit the teacher's visible area at once, no jump */
const refit=()=>{const m=S.last,g=geo();if(!m||!m.vw||!m.v||!g||m.i!==S.i)return;
 const zw=m.vw>=1?1e9:W/(g.bw*m.vw),zh=m.vh>=1?1e9:H/(g.bh*m.vh),mn=Math.min(zw,zh),z=(m.v.z<=1.001||mn>=1e9)?1:mn;
 S.v={z:Math.max(1,Math.min(10,z)),cx:m.v.cx,cy:m.v.cy};clampV();need=1};
try{new ResizeObserver(()=>requestAnimationFrame(()=>requestAnimationFrame(refit))).observe($('stage'))}catch(e){}

/* 5) start-up sync: ask the teacher again once every script is running (the first request is sent too early and its answer could be half lost) */
let got=0;
const prev=ch.onmessage;
ch.onmessage=ev=>{const m=ev&&ev.data;if(m){
  if(m.t==='st'||m.t==='usedeck')got=1;
  /* a page the student already has is not replaced by the teacher's copy (no blank flash); a changed shape = rotated, so that one is taken */
  if(m.t==='page'&&m.p){const o=S.pages[m.i];if(o&&o.blob&&o.fr&&!o.r&&Math.abs((o.w/o.h)-(m.p.w/m.p.h))<.02){o.strokes=m.p.strokes||o.strokes;need=1;return}}}
 return prev(ev)};
let tries=0;const hello=()=>{if(got&&(S.media||S.pages.length)&&tries>0)return;if(tries++>8)return;send({t:'hello'});setTimeout(hello,Math.min(1000+tries*700,5000))};
const boot=()=>setTimeout(()=>{tries=0;hello()},0);
document.readyState==='complete'?boot():addEventListener('load',boot);

/* 6) load pdf.js now (it waited 3 s after start) */
try{pdfjsLib.getDocument({data:new Uint8Array(0)}).promise.catch(()=>{})}catch(e){}

/* 7) the student renders its own pages from the PDF at the size of its screen: nearest first, then the whole file in the background */
let act=0;const MAXA=2;
const docOf=()=>{for(const p of S.pages){if(p&&p.pdf&&p.pdf.doc)return p.pdf.doc}return null};
async function rend(p,k,doc){p.lr=1;act++;try{
 const pg=await doc.getPage(k+1),v0=pg.getViewport({scale:1}),d=Math.min(window.devicePixelRatio||1,2),
  f=Math.max(.5,Math.min(5,Math.min(W*d/v0.width,H*d/v0.height)*1.8,Math.sqrt(4e6/(v0.width*v0.height)))),
  vp=pg.getViewport({scale:f}),c=document.createElement('canvas');c.width=Math.round(vp.width);c.height=Math.round(vp.height);
 await pg.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;
 const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.88));c.width=c.height=0;
 if(S.pages[k]!==p||p.blob||!blob){p.lr=0;return}
 Object.assign(p,{blob,w:vp.width,h:vp.height,bmp:null,mip:null,hi:null,dec:0,fr:1});p.url=URL.createObjectURL(blob);p.lr=0;need=1;try{ensurePg(S.i)}catch(e){}
}catch(e){p.lr=0;p.fe=(p.fe||0)+1}finally{act--}}
const ok=p=>p&&!p.blob&&!p.lr&&!p.srend&&!p.r&&(p.fe||0)<3;
setInterval(()=>{if(document.hidden||!S.pages.length||act>=MAXA||!(W>0&&H>0))return;const doc=docOf();if(!doc)return;
 for(const d of[0,1,-1,2,3,4,-2]){if(act>=MAXA)return;const k=S.i+d,p=S.pages[k];if(ok(p))rend(p,k,doc)}
 if(act||performance.now()-(S.mvT||0)<400)return;
 const n=S.pages.length;for(let d=5;d<n;d++)for(const k of[S.i+d,S.i-d]){const p=S.pages[k];if(k>=0&&k<n&&ok(p)){rend(p,k,doc);return}}
},200);
})();
