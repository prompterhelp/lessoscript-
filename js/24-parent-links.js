/* ===== Private parent links -> r.html (shows only what the link is for).
   Three kinds of private link, all unguessable:
   - one student  - one family (several students, e.g. siblings)  - academy (only the students you tick)
   Uses your own Supabase (table parent_reports + function get_parent_reports, see SUPABASE-SETUP.md).
   The link can point to a SEPARATE parent site (set once in the link window) so parents never see your main site. ===== */
(function(){
'use strict';
if(typeof rpList!=='function'||typeof rpStore!=='function'||typeof clReq!=='function'){ console.warn('parent-links: base functions not found, feature disabled'); return; }
var KT='lp.pl.tok', KS='lp.pl.sync', KG='lp.pl.grp', KB='lp.pl.base';
function jget(k,d){ try{ var v=JSON.parse(lsGet(k)||''); return v&&typeof v==='object'?v:d; }catch(e){ return d; } }
function nk(n){ return String(n||'').trim().toLowerCase(); }
function tokens(){ return jget(KT,{}); }
function groups(){ return jget(KG,{}); }
function sync(){ return jget(KS,{}); }
function save(k,o){ lsSet(k,JSON.stringify(o)); }
function rnd(){ var a=new Uint8Array(9); crypto.getRandomValues(a); return btoa(String.fromCharCode.apply(null,a)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }
function ar(){ return typeof RPL!=='undefined'&&RPL==='ar'; }
function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
/* parent site address: your separate parent site if set, otherwise the current site */
function base(){
  var b=(lsGet(KB)||'').trim();
  if(/^https:\/\/[^\s?#]+$/i.test(b)) return b.replace(/\/*$/,'/');
  return location.href.split('#')[0].split('?')[0].replace(/[^\/]*$/,'');
}
function link(tok){ return base()+'r?'+tok; }
function matchKey(key){ return function(r){ return nk(r.name)===key; }; }
function matchGrp(g){ var m={}; (g.members||[]).forEach(function(n){ m[nk(n)]=1; }); return function(r){ return !!m[nk(r.name)]; }; }
/* per-report language: Arabic-named student -> Arabic report, otherwise the teacher's report-language toggle */
function lg(r){ return /[\u0600-\u06FF]/.test(String((r&&r.name)||''))?'ar':(ar()?'ar':'en'); }
function hsh(x){ var h=5381,i; x=String(x); for(i=0;i<x.length;i++) h=((h<<5)+h+x.charCodeAt(i))|0; return (h>>>0).toString(36); }
/* structured numbers for the parent page (progress bar, month summary, badges) */
function sdata(r,m){
  var q=[], src=r.data&&r.data['quran.new'];
  (Array.isArray(src)?src:[]).forEach(function(e){ var i=+e.s, sr=RP_SURAHS[i-1]; if(!sr) return; var n=sr[1], f=Math.max(1,Math.min(+e.f||1,n)), t=Math.max(f,Math.min(+e.t||n,n)); q.push({i:i,n:sr[0],a:RP_SURAHS_AR[i-1],f:f,t:t,c:n}); });
  return {dur:+r.dur||0,gi:RP_GRADES.indexOf(r.grade),g:m.grade||'',hw:(m.hw||[]).map(function(x){ return x.title+': '+x.text; }),q:q};
}
function inLang(l,fn){ var o=RPL; RPL=l; try{ return fn(); } finally{ RPL=o; } }
/* upload new / changed reports for one link, remove deleted ones */
async function pub(e,match,force){
  var S=sync(), done=S[e.token]||{}, reps=rpAll().filter(match), ids={}, up=[], now=Date.now(), kind=e.kind||'student';
  var fu=''; try{ fu=rpFonts().length?rpFontURL(rpLinkFams()):''; }catch(x){}
  var css=RP_CSS+MR_CSS+rpThemeCSS()+'.rc{box-shadow:none}', fp=hsh(css+'|'+fu+'|v3');
  function sg(r){ return (r.saved||0)+(lg(r)==='ar'?'a':'e')+'|'+fp+'|'+nk(r.name); }
  reps.forEach(function(r){ ids[r.id]=1; if(done[r.id]!==sg(r)) up.push(r); });
  var gone=Object.keys(done).filter(function(id){ return !ids[id]; });
  if(!force&&!up.length&&!gone.length&&S[e.token]) return;
  var rows=up.map(function(r){ var o=inLang(lg(r),function(){ var m=rpModel(r); return {html:rpHTML(m),text:rpText(m),s:sdata(r,m)}; }); return {token:e.token,rid:r.id,data:{html:o.html,text:o.text,s:o.s,date:r.date||'',student:kind==='student'?e.name:String(r.name||'').trim()},updated:r.saved||now}; });
  var md={student:e.name,kind:kind,lang:(kind==='student'&&reps.length?lg(reps[0]):(ar()?'ar':'en')),fonts:fu,css:css};
  if(kind!=='student') md.members=e.members||[];
  rows.push({token:e.token,rid:'_meta',data:md,updated:now});
  await clReq('parent_reports',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(rows)});
  if(gone.length) await clReq('parent_reports?token=eq.'+encodeURIComponent(e.token)+'&rid=in.('+gone.map(function(i){ return '"'+i+'"'; }).join(',')+')',{method:'DELETE'});
  var nd={}; reps.forEach(function(r){ nd[r.id]=sg(r); }); S=sync(); S[e.token]=nd; save(KS,S);
}
var busy=false, again=false, tm=0;
function any(){ return Object.keys(tokens()).length+Object.keys(groups()).length>0; }
async function publishAll(){
  if(busy){ again=true; return; } if(!clCfg().at) return; busy=true;
  try{ var T=tokens(), G=groups(), k;
    for(k in T){ await pub(T[k],matchKey(k)); }
    for(k in G){ await pub(G[k],matchGrp(G[k])); }
  }catch(e){ console.warn('parent-links:',e.message); }
  busy=false; if(again){ again=false; soon(); }
}
function soon(){ clearTimeout(tm); tm=setTimeout(publishAll,1500); }
/* publish new / edited / deleted reports automatically for every link that already exists */
var _st=window.rpStore;
window.rpStore=function(){ var r=_st.apply(this,arguments); try{ if(any()) soon(); }catch(e){} return r; };
/* report language changed -> re-send every link's reports in the new language */
var _sl=window.rpSetLang;
if(typeof _sl==='function') window.rpSetLang=function(){ var r=_sl.apply(this,arguments); try{ if(any()) soon(); }catch(e){} return r; }; else console.warn('parent-links: rpSetLang not found, language change will not re-publish');
/* design (template / colours / fonts) changed -> re-send every link so parents see the new design */
var _ad=window.rpApplyDesign;
if(typeof _ad==='function') window.rpApplyDesign=function(){ var r=_ad.apply(this,arguments); try{ if(any()) soon(); }catch(e){} return r; }; else console.warn('parent-links: rpApplyDesign not found, design changes will re-publish only with the next report edit');
/* get links back after clearing the browser or on another device */
async function restore(){
  try{ if(!clCfg().at) return;
    var rows=await clReq('parent_reports?select=token,student:data->>student,kind:data->>kind,members:data->members&rid=eq._meta'), T=tokens(), G=groups(), ch=false;
    rows.forEach(function(x){
      if(x.kind==='family'||x.kind==='academy'){ if(!G[x.token]){ G[x.token]={token:x.token,name:x.student,kind:x.kind,members:Array.isArray(x.members)?x.members:[]}; ch=true; } }
      else { var k=nk(x.student); if(k&&!T[k]){ T[k]={token:x.token,name:x.student,kind:'student'}; ch=true; } }
    });
    if(ch){ save(KT,T); save(KG,G); }
  }catch(e){ console.warn('parent-links:',e.message); }
}
/* button on every report row */
var _rl=window.rpList;
window.rpList=function(){ var r=_rl.apply(this,arguments); try{ document.querySelectorAll('#rpList .rp-item .row-actions').forEach(function(a){ if(a.querySelector('[data-pl]')) return; var o=a.querySelector('[data-rp="open"]'); if(!o) return; var b=document.createElement('button'); b.className='btn small'; b.type='button'; b.setAttribute('data-pl','1'); b.setAttribute('data-noi18n',''); b.dataset.id=o.dataset.id; b.textContent='\uD83D\uDD17'; b.title=ar()?'رابط ولي الأمر':'Parent link'; a.insertBefore(b,a.firstChild); }); }catch(e){} return r; };
try{ rpList(); }catch(e){}
/* "seen by parent" tick on each report row (needs the optional parent_seen SQL; silent if missing) */
var seenAt=0, seenMap={};
function fmtAt(v){ if(!v||v===1) return ''; try{ return ' \u00B7 '+new Date(v).toLocaleString(ar()?'ar':'en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}); }catch(e){ return ''; } }
function paintSeen(){ try{ document.querySelectorAll('#rpList [data-seen]').forEach(function(x){ x.remove(); }); document.querySelectorAll('#rpList .rp-item .row-actions').forEach(function(a){ var b=a.querySelector('[data-pl]'); if(!b||a.querySelector('[data-seen]')) return; if(!seenMap[b.dataset.id]) return; var s=document.createElement('span'); s.setAttribute('data-seen','1'); s.setAttribute('data-noi18n',''); s.title=ar()?'اطّلع عليه ولي الأمر':'Seen by parent'; s.style.cssText='font-size:.8rem;font-weight:700;color:#1F8A5B;white-space:nowrap'; s.textContent='\u2714 '+(ar()?'تم الاطلاع':'Seen')+fmtAt(seenMap[b.dataset.id]); b.insertAdjacentElement('afterend',s); }); }catch(e){} }
function loadSeen(){ if(!clCfg().at||Date.now()-seenAt<30000){ paintSeen(); return; } seenAt=Date.now();
  clReq('parent_seen?select=rid,seen_at').then(function(rows){ seenMap={}; (rows||[]).forEach(function(x){ seenMap[x.rid]=x.seen_at||1; }); paintSeen(); }).catch(function(){}); }
var _rl2=window.rpList; window.rpList=function(){ var r=_rl2.apply(this,arguments); try{ paintSeen(); loadSeen(); }catch(e){} return r; };
/* "Family / Academy links" button above the saved list */
function addEntry(){
  var l=document.getElementById('rpList'); if(!l||document.getElementById('plHome')) return;
  var b=document.createElement('button'); b.id='plHome'; b.type='button'; b.className='btn small'; b.setAttribute('data-noi18n','');
  b.style.cssText='margin:8px 0'; b.textContent='\uD83D\uDC68\u200D\uD83D\uDC69\u200D\uD83D\uDC67 '+(ar()?'روابط العائلة / الأكاديمية':'Family / Academy links');
  l.parentNode.insertBefore(b,l);
}
addEntry(); setTimeout(addEntry,1500);
/* ---------- dialogs ---------- */
function close(){ var o=document.getElementById('plBox'); if(o) o.remove(); }
function modal(inner){
  close(); var A=ar(), o=document.createElement('div'); o.id='plBox'; o.setAttribute('data-noi18n','');
  o.style.cssText='position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:16px';
  o.innerHTML='<div role="dialog" aria-modal="true" dir="'+(A?'rtl':'ltr')+'" style="background:var(--panel,var(--bg,#fff));color:var(--fg,#1d2623);max-width:460px;width:100%;max-height:90vh;overflow:auto;border-radius:16px;padding:18px;box-shadow:0 12px 40px rgba(0,0,0,.35)">'+inner+'</div>';
  document.body.appendChild(o); return o;
}
var ICON={student:'\uD83D\uDD17',family:'\uD83D\uDC68\u200D\uD83D\uDC69\u200D\uD83D\uDC67',academy:'\uD83C\uDFEB'};
function stopEntry(e){
  clReq('parent_seen?token=eq.'+encodeURIComponent(e.token),{method:'DELETE'}).catch(function(){});
  return clReq('parent_reports?token=eq.'+encodeURIComponent(e.token),{method:'DELETE'}).then(function(){
    var T=tokens(), G=groups(), S=sync(); Object.keys(T).forEach(function(k){ if(T[k].token===e.token) delete T[k]; }); delete G[e.token]; delete S[e.token]; save(KT,T); save(KG,G); save(KS,S); });
}
/* rename a student everywhere but keep the SAME link code, so parents' links keep working */
function renameModal(e){
  var A=ar(), o=modal('<h2 style="margin:0 0 6px">'+(A?'تغيير اسم الطالب':'Rename student')+'</h2><p class="help" style="margin:0 0 10px">'+(A?'يتغير الاسم في كل تقاريره وقوائم العائلة/الأكاديمية، ويبقى رابط ولي الأمر كما هو.':'The name changes in all of this student\u2019s reports and in family/academy lists. The parent\u2019s link stays the same.')+'</p>'
    +'<input class="field" id="plRn1" style="width:100%;margin:0 0 6px" value="'+esc(e.name)+'">'
    +'<p class="help" id="plRe" style="color:#c0392b;margin:0 0 10px;min-height:1.2em"></p>'
    +'<div style="display:grid;gap:8px"><button class="btn primary" id="plRs" type="button">'+(A?'حفظ':'Save')+'</button><button class="btn" id="plRc" type="button">'+(A?'إلغاء':'Cancel')+'</button></div>');
  o.onclick=function(ev){ var id=ev.target.id;
    if(ev.target===o||id==='plRc'){ show(e); return; }
    if(id!=='plRs') return;
    var nn=document.getElementById('plRn1').value.trim(), er=document.getElementById('plRe'), ok=nk(e.name), nkn=nk(nn);
    if(!nn){ er.textContent=A?'اكتب الاسم':'Enter a name'; return; }
    if(nn===e.name){ show(e); return; }
    if(nkn!==ok&&rpAll().some(function(r){ return nk(r.name)===nkn; })){ er.textContent=A?'هذا الاسم مستخدم لطالب آخر. اختر اسما مختلفا حتى لا تختلط التقارير.':'This name is already used by another student. Choose a different name so reports do not mix.'; return; }
    var a=rpAll(), now=Date.now(); a.forEach(function(r){ if(nk(r.name)===ok){ r.name=nn; r.saved=now; } });
    var T=tokens(), G=groups(); delete T[ok]; e.name=nn; T[nkn]=e; save(KT,T);
    Object.keys(G).forEach(function(t){ G[t].members=(G[t].members||[]).map(function(n){ return nk(n)===ok?nn:n; }); }); save(KG,G);
    rpStore(a); try{ rpList(); }catch(x){} soon(); toast(A?'تم تغيير الاسم':'Renamed'); show(e); };
}
function confirmStop(e){
  var A=ar(), W=A?'ايقاف':'STOP';
  var o=modal('<h2 style="margin:0 0 6px">'+(A?'إيقاف هذا الرابط؟':'Stop this link?')+'</h2><p class="help" style="margin:0 0 10px">'+(A?'سيتوقف الرابط نهائيا ولن يتمكن ولي الأمر من فتحه. المشاركة مرة أخرى تنشئ رابطا جديدا مختلفا.':'The link will stop working for good and the parent will no longer be able to open it. Sharing again creates a new, different link.')+'</p>'
    +'<label class="help" style="display:block;margin:0 0 3px">'+(A?'اكتب':'Type')+' <b>'+W+'</b> '+(A?'للتأكيد:':'to confirm:')+'</label>'
    +'<input class="field" id="plCf" dir="ltr" autocomplete="off" style="width:100%;margin:0 0 10px">'
    +'<div style="display:grid;gap:8px"><button class="btn primary" id="plNo" type="button">'+(A?'إلغاء':'Cancel')+'</button><button class="btn" id="plGo" type="button" disabled style="opacity:.45">'+(A?'إيقاف المشاركة':'Stop sharing')+'</button></div>');
  var go=o.querySelector('#plGo');
  o.oninput=function(ev){ if(ev.target.id==='plCf'){ var ok=ev.target.value.trim().toUpperCase()===W.toUpperCase(); go.disabled=!ok; go.style.opacity=ok?'1':'.45'; } };
  o.onclick=function(ev){ var id=ev.target.id;
    if(ev.target===o||id==='plNo') show(e);
    else if(id==='plGo'&&!go.disabled){ go.disabled=true; stopEntry(e).then(function(){ close(); toast(A?'تم الإيقاف':'Link stopped'); }).catch(function(x){ go.disabled=false; toast('Failed: '+x.message); }); } };
}
function show(e){
  var A=ar(), kind=e.kind||'student', url=link(e.token), isG=kind!=='student';
  var help=kind==='academy'?(A?'رابط خاص لفريق الأكاديمية فقط: يعرض تقارير الطلاب الذين اخترتهم. لا ترسله لأولياء الأمور.':'Private link for academy staff only: shows the reports of the students you ticked. Do not send it to parents.')
    :kind==='family'?(A?'رابط خاص للعائلة: يعرض تقارير الإخوة المختارين فقط، ويتحدّث تلقائيا.':'Private family link: shows only the chosen students\u2019 reports and updates automatically.')
    :(A?'رابط خاص يعرض تقارير هذا الطالب فقط، ويتحدّث تلقائيا.':'Private link: shows only this student\u2019s reports and updates automatically.');
  var o=modal('<h2 style="margin:0 0 4px">'+ICON[kind]+' '+esc(e.name)+'</h2><p class="help" style="margin:0 0 10px">'+help+'</p>'
   +'<input class="field" id="plUrl" readonly dir="ltr" style="width:100%;margin:0 0 6px" value="'+esc(url)+'">'
   +'<label class="help" style="display:block;margin:0 0 3px">'+(A?'عنوان موقع أولياء الأمور (منفصل عن موقعك):':'Parent site address (separate from your own site):')+'</label>'
   +'<input class="field" id="plBase" dir="ltr" placeholder="https://yourname.github.io/parent-reports/" style="width:100%;margin:0 0 10px" value="'+esc(lsGet(KB)||'')+'">'
   +(kind!=='academy'?'<p class="help" id="plSn" style="margin:0 0 10px;font-weight:600"></p>':'')+'<div style="display:grid;gap:8px"><button class="btn primary" id="plWa" type="button">WhatsApp</button>'+'<button class="btn" id="plPv" type="button">'+(A?'معاينة كمعلم (دون تسجيل الاطلاع)':'Preview as teacher (not marked as seen)')+'</button>'+'<button class="btn" id="plSh" type="button">'+(A?'مشاركة الرابط':'Share link')+'</button>'+'<button class="btn" id="plCp" type="button">'+(A?'نسخ الرابط':'Copy link')+'</button>'
   +(isG?'<button class="btn" id="plEd" type="button">'+(A?'تعديل الطلاب':'Edit students')+'</button>':'<button class="btn" id="plRn" type="button">'+(A?'تغيير اسم الطالب (الرابط نفسه)':'Rename student (same link)')+'</button>')
   +'<button class="btn" id="plOff" type="button">'+(A?'إيقاف المشاركة':'Stop sharing')+'</button><button class="btn" id="plX" type="button">'+(A?'إغلاق':'Close')+'</button></div>');
  function cur(){ return link(e.token); }
  if(kind!=='academy'){ var mt=kind==='student'?matchKey(nk(e.name)):matchGrp(e);
    clReq('parent_seen?select=rid,seen_at').then(function(rows){ var m={}; seenMap={}; (rows||[]).forEach(function(x){ m[x.rid]=x.seen_at||1; seenMap[x.rid]=m[x.rid]; });
      var rs=rpAll().filter(mt), n=0, lastT=''; rs.forEach(function(r){ if(m[r.id]){ n++; if(m[r.id]!==1&&String(m[r.id])>lastT) lastT=String(m[r.id]); } });
      var el=document.getElementById('plSn'); if(!el) return;
      el.textContent=(A?'اطّلع ولي الأمر على '+n+' من '+rs.length+' تقارير':'Seen by parent: '+n+' of '+rs.length+' reports')+(lastT?(A?' \u00B7 آخر مرة':' \u00B7 last')+fmtAt(lastT).replace(' \u00B7',':'):''); paintSeen(); }).catch(function(){}); }
  function msg(){ var u=cur(), nm=e.name;
    if(kind==='academy') return A?('رابط خاص بالأكاديمية ('+nm+') لفريق العمل فقط:\n'+u):('Private academy link ('+nm+') - staff only:\n'+u);
    return A?('السلام عليكم، هذا رابط تقارير '+nm+' (يتحدّث تلقائيا بعد كل درس):\n'+u):('Hello, here is the private link to '+nm+'\u2019s lesson reports (updates automatically after each lesson):\n'+u); }
  o.oninput=function(ev){ if(ev.target.id==='plBase'){ lsSet(KB,ev.target.value.trim()); document.getElementById('plUrl').value=cur(); } };
  o.onclick=function(ev){ var id=ev.target.id; if(ev.target===o||id==='plX') close();
    else if(id==='plWa') window.open('https://wa.me/?text='+encodeURIComponent(msg()),'_blank');
    else if(id==='plSh'){ if(navigator.share){ try{ navigator.share({title:e.name,text:msg()}).catch(function(){}); }catch(x){} } else rpCopyText(cur()); }
    else if(id==='plRn') renameModal(e);
    else if(id==='plPv') window.open(cur()+'&preview','_blank');
    else if(id==='plCp') rpCopyText(cur());
    else if(id==='plEd') editor(e,kind);
    else if(id==='plOff') confirmStop(e); };

}
function allNames(){ var m={}; rpAll().forEach(function(r){ var n=String(r.name||'').trim(); if(n&&!m[nk(n)]) m[nk(n)]=n; }); return Object.keys(m).sort().map(function(k){ return m[k]; }); }
function editor(g,kind){
  var A=ar(), sel={}; ((g&&g.members)||[]).forEach(function(n){ sel[nk(n)]=1; });
  var names=allNames(); ((g&&g.members)||[]).forEach(function(n){ if(names.map(nk).indexOf(nk(n))<0) names.push(n); });
  var def=kind==='academy'?(A?'الأكاديمية':'Academy'):(A?'العائلة':'Family');
  var note=kind==='academy'?(A?'يظهر فقط الطلاب الذين تحدّدهم. أي طالب لا تحدّده لن يظهر أبدا في هذا الرابط.':'Only the students you tick appear. Any student you do not tick never appears in this link.')
    :(A?'حدّد الإخوة (أو أفراد العائلة) الذين يظهرون في هذا الرابط.':'Tick the siblings (family members) who appear in this link.');
  var o=modal('<h2 style="margin:0 0 4px">'+ICON[kind]+' '+(kind==='academy'?(A?'رابط الأكاديمية':'Academy link'):(A?'رابط العائلة':'Family link'))+'</h2><p class="help" style="margin:0 0 10px">'+note+'</p>'
    +'<input class="field" id="plGn" style="width:100%;margin:0 0 8px" placeholder="'+(A?'الاسم':'Name')+'" value="'+esc(g?g.name:def)+'">'
    +'<input class="field" id="plGs" style="width:100%;margin:0 0 8px" placeholder="'+(A?'بحث عن طالب':'Search student')+'">'
    +'<div id="plGl" style="max-height:38vh;overflow:auto;border:1px solid rgba(128,128,128,.35);border-radius:10px;padding:6px 10px;margin:0 0 10px">'
    +(names.length?names.map(function(n){ return '<label data-n="'+esc(nk(n))+'" style="display:flex;gap:8px;align-items:center;padding:6px 0"><input type="checkbox" data-nm="'+esc(n)+'"'+(sel[nk(n)]?' checked':'')+'> '+esc(n)+'</label>'; }).join(''):'<p class="help">'+(A?'لا توجد تقارير بأسماء طلاب بعد.':'No student names yet. Save a report with a student name first.')+'</p>')
    +'</div><div style="display:grid;gap:8px"><button class="btn primary" id="plSv" type="button">'+(A?'حفظ والحصول على الرابط':'Save and get link')+'</button><button class="btn" id="plX" type="button">'+(A?'إلغاء':'Cancel')+'</button></div>');
  o.oninput=function(ev){ if(ev.target.id!=='plGs') return; var q=nk(ev.target.value); o.querySelectorAll('#plGl label').forEach(function(l){ l.style.display=!q||l.getAttribute('data-n').indexOf(q)>=0?'flex':'none'; }); };
  o.onclick=async function(ev){ var id=ev.target.id; if(ev.target===o||id==='plX'){ close(); return; }
    if(id!=='plSv') return;
    if(!clCfg().at){ toast('Sign in first: Reports \u2192 \u2601\uFE0F Cloud sync'); return; }
    var mem=[].map.call(o.querySelectorAll('#plGl input:checked'),function(c){ return c.getAttribute('data-nm'); });
    if(!mem.length){ toast(A?'حدّد طالبا واحدا على الأقل':'Tick at least one student'); return; }
    var nm=document.getElementById('plGn').value.trim()||def, isNew=!g, G=groups(), e=g||{token:rnd(),kind:kind};
    e.name=nm; e.members=mem; e.kind=kind; ev.target.disabled=true;
    try{ await pub(e,matchGrp(e),true); G[e.token]=e; save(KG,G); show(e); }
    catch(x){ if(isNew){ var S=sync(); delete S[e.token]; save(KS,S); } ev.target.disabled=false; toast(/parent_reports|relation|42P01|PGRST/i.test(x.message)?'Run the parent-links SQL in Supabase first':'Failed: '+x.message); }
  };
}
function home(){
  var A=ar(), G=groups(), ks=Object.keys(G);
  var o=modal('<h2 style="margin:0 0 4px">'+ICON.family+' '+(A?'روابط العائلة / الأكاديمية':'Family / Academy links')+'</h2><p class="help" style="margin:0 0 10px">'+(A?'رابط واحد لعدة طلاب. لكل طالب منفرد استخدم زر \uD83D\uDD17 في قائمة التقارير.':'One link for several students. For a single student use the \uD83D\uDD17 button in the report list.')+'</p>'
    +'<div style="display:grid;gap:8px">'+ks.map(function(t){ var g=G[t]; return '<button class="btn" type="button" data-g="'+esc(t)+'" style="text-align:start">'+ICON[g.kind]+' '+esc(g.name)+' \u00B7 '+(g.members||[]).length+(A?' طالب':' students')+'</button>'; }).join('')
    +'<button class="btn primary" id="plNf" type="button">+ '+(A?'رابط عائلة':'Family link')+'</button><button class="btn primary" id="plNa" type="button">+ '+(A?'رابط الأكاديمية':'Academy link')+'</button><button class="btn" id="plX" type="button">'+(A?'إغلاق':'Close')+'</button></div>');
  o.onclick=function(ev){ var id=ev.target.id, b=ev.target.closest('[data-g]');
    if(ev.target===o||id==='plX') close(); else if(id==='plNf') editor(null,'family'); else if(id==='plNa') editor(null,'academy'); else if(b&&G[b.getAttribute('data-g')]) show(G[b.getAttribute('data-g')]); };
}
document.addEventListener('click',async function(ev){
  if(ev.target.closest('#plHome')){ home(); return; }
  var b=ev.target.closest('button[data-pl]'); if(!b) return;
  var r=rpAll().find(function(x){ return x.id===b.dataset.id; }); if(!r||!nk(r.name)){ toast('Add the student name first'); return; }
  if(!clCfg().at){ toast('Sign in first: Reports \u2192 \u2601\uFE0F Cloud sync'); return; }
  var k=nk(r.name), T=tokens(); b.disabled=true;
  try{ if(!T[k]){ T[k]={token:rnd(),name:r.name.trim(),kind:'student'}; save(KT,T); } await pub(T[k],matchKey(k)); show(T[k]); }
  catch(e){ if(!sync()[T[k].token]){ delete T[k]; save(KT,T); } toast(/parent_reports|relation|42P01|PGRST/i.test(e.message)?'Run the parent-links SQL in Supabase first':'Failed: '+e.message); }
  b.disabled=false;
});
setTimeout(function(){ restore().then(function(){ soon(); }); },3000);
})();
     
