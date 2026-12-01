/* ===== Private parent links: one unguessable link per student -> r.html (shows only that student's reports).
   Uses your own Supabase (table parent_reports + function get_parent_reports, see SUPABASE-SETUP.md). Nothing else in the app changes. ===== */
(function(){
'use strict';
if(typeof rpList!=='function'||typeof rpStore!=='function'||typeof clReq!=='function'){ console.warn('parent-links: base functions not found, feature disabled'); return; }
var KT='lp.pl.tok', KS='lp.pl.sync';
function jget(k,d){ try{ var v=JSON.parse(lsGet(k)||''); return v&&typeof v==='object'?v:d; }catch(e){ return d; } }
function nk(n){ return String(n||'').trim().toLowerCase(); }
function tokens(){ return jget(KT,{}); }
function sync(){ return jget(KS,{}); }
function rnd(){ var a=new Uint8Array(24); crypto.getRandomValues(a); return btoa(String.fromCharCode.apply(null,a)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }
function ar(){ return typeof RPL!=='undefined'&&RPL==='ar'; }
function link(tok){
  var c=clCfg(), base=location.href.split('#')[0].split('?')[0].replace(/[^\/]*$/,'')+'r.html', m=/^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/i.exec(c.url||'');
  return base+'?t='+tok+'&u='+encodeURIComponent(m?m[1]:c.url)+'&k='+encodeURIComponent(c.key);
}
async function publish(key){
  var T=tokens(), e=T[key]; if(!e) return;
  var S=sync(), done=S[e.token]||{}, reps=rpAll().filter(function(r){ return nk(r.name)===key; }), ids={}, up=[], now=Date.now();
  reps.forEach(function(r){ ids[r.id]=1; if(done[r.id]!==(r.saved||0)) up.push(r); });
  var gone=Object.keys(done).filter(function(id){ return !ids[id]; });
  if(!up.length&&!gone.length&&S[e.token]) return;
  var rows=up.map(function(r){ var m=rpModel(r); return {token:e.token,rid:r.id,data:{html:rpHTML(m),date:r.date||'',student:e.name},updated:r.saved||now}; });
  var fu=''; try{ fu=rpFonts().length?rpFontURL(rpLinkFams()):''; }catch(x){}
  rows.push({token:e.token,rid:'_meta',data:{student:e.name,lang:ar()?'ar':'en',fonts:fu,css:RP_CSS+MR_CSS+rpThemeCSS()+'.rc{box-shadow:none}'},updated:now});
  await clReq('parent_reports',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(rows)});
  if(gone.length) await clReq('parent_reports?token=eq.'+encodeURIComponent(e.token)+'&rid=in.('+gone.map(function(i){ return '"'+i+'"'; }).join(',')+')',{method:'DELETE'});
  var nd={}; reps.forEach(function(r){ nd[r.id]=r.saved||0; }); S=sync(); S[e.token]=nd; lsSet(KS,JSON.stringify(S));
}
var busy=false, again=false, tm=0;
async function publishAll(){
  if(busy){ again=true; return; } if(!clCfg().at) return; busy=true;
  try{ var T=tokens(); for(var k in T){ await publish(k); } }catch(e){ console.warn('parent-links:',e.message); }
  busy=false; if(again){ again=false; soon(); }
}
function soon(){ clearTimeout(tm); tm=setTimeout(publishAll,1500); }
/* publish new / edited / deleted reports automatically for students who already have a link */
var _st=window.rpStore;
window.rpStore=function(){ var r=_st.apply(this,arguments); try{ if(Object.keys(tokens()).length) soon(); }catch(e){} return r; };
/* get links back after clearing the browser or on another device */
async function restore(){
  try{ if(!clCfg().at) return; var rows=await clReq('parent_reports?select=token,student:data->>student&rid=eq._meta'), T=tokens(), ch=false;
    rows.forEach(function(x){ var k=nk(x.student); if(k&&!T[k]){ T[k]={token:x.token,name:x.student}; ch=true; } }); if(ch) lsSet(KT,JSON.stringify(T)); }catch(e){ console.warn('parent-links:',e.message); }
}
/* button on every report row */
var _rl=window.rpList;
window.rpList=function(){ var r=_rl.apply(this,arguments); try{ document.querySelectorAll('#rpList .rp-item .row-actions').forEach(function(a){ if(a.querySelector('[data-pl]')) return; var o=a.querySelector('[data-rp="open"]'); if(!o) return; var b=document.createElement('button'); b.className='btn small'; b.type='button'; b.setAttribute('data-pl','1'); b.setAttribute('data-noi18n',''); b.dataset.id=o.dataset.id; b.textContent='\uD83D\uDD17'; b.title=ar()?'رابط ولي الأمر':'Parent link'; a.insertBefore(b,a.firstChild); }); }catch(e){} return r; };
try{ rpList(); }catch(e){}
function close(){ var o=document.getElementById('plBox'); if(o) o.remove(); }
function show(key){
  var e=tokens()[key], url=link(e.token), A=ar(), o=document.createElement('div'); o.id='plBox'; o.setAttribute('data-noi18n','');
  o.style.cssText='position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:16px';
  var nm=String(e.name).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; });
  o.innerHTML='<div role="dialog" aria-modal="true" dir="'+(A?'rtl':'ltr')+'" style="background:var(--panel,var(--bg,#fff));color:var(--fg,#1d2623);max-width:460px;width:100%;border-radius:16px;padding:18px;box-shadow:0 12px 40px rgba(0,0,0,.35)">'
   +'<h2 style="margin:0 0 4px">\uD83D\uDD17 '+nm+'</h2><p class="help" style="margin:0 0 10px">'+(A?'رابط خاص يعرض تقارير هذا الطالب فقط، ويتحدّث تلقائيا.':'Private link: shows only this student\u2019s reports and updates automatically.')+'</p>'
   +'<input class="field" id="plUrl" readonly dir="ltr" style="width:100%;margin:0 0 10px" value="'+url.replace(/"/g,'&quot;')+'">'
   +'<div style="display:grid;gap:8px"><button class="btn primary" id="plWa" type="button">WhatsApp</button><button class="btn" id="plCp" type="button">'+(A?'نسخ الرابط':'Copy link')+'</button><button class="btn" id="plOff" type="button">'+(A?'إيقاف المشاركة':'Stop sharing')+'</button><button class="btn" id="plX" type="button">'+(A?'إغلاق':'Close')+'</button></div></div>';
  document.body.appendChild(o);
  var msg=A?('السلام عليكم، هذا رابط تقارير '+e.name+' (يتحدّث تلقائيا بعد كل درس):\n'+url):('Hello, here is the private link to '+e.name+'\u2019s lesson reports (updates automatically after each lesson):\n'+url);
  o.onclick=function(ev){ var id=ev.target.id; if(ev.target===o||id==='plX') close();
    else if(id==='plWa') window.open('https://wa.me/?text='+encodeURIComponent(msg),'_blank');
    else if(id==='plCp') rpCopyText(url);
    else if(id==='plOff'){ if(!confirm(A?'إيقاف هذا الرابط؟ لن يعمل بعد الآن.':'Stop this link? It will no longer work.')) return;
      clReq('parent_reports?token=eq.'+encodeURIComponent(e.token),{method:'DELETE'}).then(function(){ var T=tokens(), S=sync(); delete T[key]; delete S[e.token]; lsSet(KT,JSON.stringify(T)); lsSet(KS,JSON.stringify(S)); close(); toast(A?'تم الإيقاف':'Link stopped'); }).catch(function(x){ toast('Failed: '+x.message); }); } };
}
document.addEventListener('click',async function(ev){
  var b=ev.target.closest('button[data-pl]'); if(!b) return;
  var r=rpAll().find(function(x){ return x.id===b.dataset.id; }); if(!r||!nk(r.name)){ toast('Add the student name first'); return; }
  if(!clCfg().at){ toast('Sign in first: Reports \u2192 \u2601\uFE0F Cloud sync'); return; }
  var k=nk(r.name), T=tokens(); b.disabled=true;
  try{ if(!T[k]){ T[k]={token:rnd(),name:r.name.trim()}; lsSet(KT,JSON.stringify(T)); } await publish(k); show(k); }
  catch(e){ if(!sync()[T[k].token]){ delete T[k]; lsSet(KT,JSON.stringify(T)); } toast(/parent_reports|relation|42P01|PGRST/i.test(e.message)?'Run the parent-links SQL in Supabase first':'Failed: '+e.message); }
  b.disabled=false;
});
setTimeout(function(){ restore().then(function(){ soon(); }); },3000);
})();
