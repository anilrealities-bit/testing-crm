(function(){
'use strict';
const root=document.getElementById('brokerConnectRoot'); if(!root)return;
const state={brokers:[],recycleBin:[],managerCanDelete:false,role:'',search:'',filter:'all',editing:null};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const api=async(path,method='GET',body)=>{const r=await fetch(path,{method,credentials:'same-origin',headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Request failed');return d;};
function canDelete(){return ['ADMIN','ROOT_ADMIN','ROOT ADMIN'].includes(state.role)||(['MANAGER'].includes(state.role)&&state.managerCanDelete);}
function initials(n){return String(n||'?').trim().split(/\\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();}
async function load(){
 root.innerHTML='<div class="bc-state"><div class="bc-state-mark">⌁</div><h2>Connecting to BNR Network…</h2><p>Loading your broker directory securely.</p><div class="bc-loader"></div></div>';
 try{
  const d=await api('/api/brokers');
  if(!d||d.ok===false)throw new Error(d?.error||'Broker directory could not be loaded.');
  state.brokers=Array.isArray(d.brokers)?d.brokers:[];
  state.recycleBin=Array.isArray(d.recycleBin)?d.recycleBin:[];
  state.managerCanDelete=!!d.managerCanDelete;
  state.role=String(d.role||'').toUpperCase();
  render();
 }catch(err){
  console.error('[BNR Broker Connect] Load failed:',err);
  root.innerHTML='<div class="bc-state bc-state-error"><div class="bc-state-mark">!</div><h2>Broker Connect is temporarily unavailable</h2><p>'+esc(err.message||'Unable to connect to the broker directory.')+'</p><button class="bc-add" id="bcRetry">↻ Retry Connection</button><small>Your existing CRM data and other modules are unaffected.</small></div>';
  root.querySelector('#bcRetry')?.addEventListener('click',load);
 }
}
function render(){
 const q=state.search.toLowerCase();
 let rows=state.brokers.filter(b=>[b.name,b.phone,b.firm,b.location,b.areas].join(' ').toLowerCase().includes(q));
 if(state.filter==='favourites')rows=rows.filter(b=>b.favourite);
 if(state.filter==='recent')rows=rows.slice().sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)));
 root.innerHTML=`<div class="bc-shell">
 <div class="bc-hero"><div><div class="bc-kicker">BOMBAY NEST REALITIES · NETWORK</div><h1>Broker <span>Connect</span></h1><p>Your trusted real-estate network, one tap away.</p></div><div class="bc-count"><strong>${state.brokers.length}</strong><small>CONTACTS</small></div></div>
 <div class="bc-toolbar"><label class="bc-search"><span>⌕</span><input id="bcSearch" placeholder="Search name, number, firm or area…" value="${esc(state.search)}"></label><button class="bc-add" id="bcAdd">＋ Add Broker</button></div>
 <div class="bc-filters"><button data-filter="all" class="${state.filter==='all'?'active':''}">All brokers <b>${state.brokers.length}</b></button><button data-filter="favourites" class="${state.filter==='favourites'?'active':''}">★ Favourites</button><button data-filter="recent" class="${state.filter==='recent'?'active':''}">◷ Recently updated</button><button data-filter="deleted" class="${state.filter==='deleted'?'active':''}">Recycle bin ${canDelete()?'('+state.recycleBin.length+')':''}</button></div>
 ${state.filter==='deleted'?renderDeleted():rows.length?'<div class="bc-grid">'+rows.map(card).join('')+'</div>':'<div class="bc-empty"><div>✦</div><h3>Your network starts here</h3><p>Add your first broker contact and build your private professional directory.</p><button class="bc-add" id="bcEmptyAdd">＋ Add First Broker</button></div>'}
 <div class="bc-foot">PRIVATE BNR DIRECTORY <span>·</span> CALL DIRECTLY FROM YOUR DEVICE</div></div>`;
 root.querySelector('#bcSearch')?.addEventListener('input',e=>{state.search=e.target.value;const p=e.target.selectionStart;render();const el=root.querySelector('#bcSearch');el.focus();el.setSelectionRange(p,p);});
 root.querySelector('#bcAdd')?.addEventListener('click',()=>modal());
 root.querySelector('#bcEmptyAdd')?.addEventListener('click',()=>modal());
 root.querySelectorAll('[data-filter]').forEach(b=>b.addEventListener('click',()=>{state.filter=b.dataset.filter;render();}));
 root.querySelectorAll('[data-edit]').forEach(b=>b.addEventListener('click',()=>modal(state.brokers.find(x=>x.id===b.dataset.edit))));
 root.querySelectorAll('[data-delete]').forEach(b=>b.addEventListener('click',()=>del(b.dataset.delete)));
 root.querySelectorAll('[data-star]').forEach(b=>b.addEventListener('click',()=>star(b.dataset.star)));
 root.querySelectorAll('[data-restore]').forEach(b=>b.addEventListener('click',()=>restore(b.dataset.restore)));
}
function card(b){return `<article class="bc-card"><div class="bc-card-top"><div class="bc-avatar">${esc(initials(b.name))}</div><button class="bc-star ${b.favourite?'on':''}" data-star="${esc(b.id)}" aria-label="Favourite">★</button></div><h3>${esc(b.name)}</h3><div class="bc-firm">${esc(b.firm||'Independent broker')}</div><div class="bc-meta"><span>⌖ ${esc(b.location||'Location not added')}</span><span>▦ ${esc(b.specialization||'General')}</span></div><div class="bc-phone">＋ ${esc(b.phone)}</div><div class="bc-actions"><a class="bc-call" href="tel:${esc(b.phone)}">☎ <span>Call</span></a><a class="bc-wa" target="_blank" rel="noopener" href="https://wa.me/${esc(b.phone.replace(/^\\+/,'').replace(/[^0-9]/g,''))}">◉ <span>WhatsApp</span></a><button class="bc-more" data-edit="${esc(b.id)}">Edit</button>${canDelete()?'<button class="bc-delete" data-delete="'+esc(b.id)+'" title="Move to recycle bin">⌫</button>':''}</div></article>`;}
function renderDeleted(){return state.recycleBin.length?'<div class="bc-grid">'+state.recycleBin.map(b=>'<article class="bc-card"><h3>'+esc(b.name)+'</h3><div class="bc-firm">'+esc(b.firm)+'</div><div class="bc-meta">'+esc(b.location)+'</div><button class="bc-more" data-restore="'+esc(b.id)+'">Restore</button></article>').join('')+'</div>':'<div class="bc-empty"><h3>Recycle bin is empty</h3></div>';}
async function star(id){const b=state.brokers.find(x=>x.id===id);if(!b)return;try{await api('/api/brokers','POST',{...b,favourite:!b.favourite});await load();}catch(e){alert(e.message);}}
async function del(id){if(!canDelete()||!confirm('Move this broker to the Recycle Bin?'))return;try{await api('/api/brokers/'+encodeURIComponent(id),'DELETE');await load();}catch(e){alert(e.message);}}
async function restore(id){try{await api('/api/brokers/'+encodeURIComponent(id)+'/restore','POST',{});await load();}catch(e){alert(e.message);}}
function modal(b){state.editing=b||null;const old=document.getElementById('bcModal');old?.remove();const m=document.createElement('div');m.id='bcModal';m.className='bc-modal-backdrop';m.innerHTML=`<form class="bc-modal"><div class="bc-modal-head"><div><div class="bc-kicker">BNR NETWORK</div><h2>${b?'Edit contact':'Add a broker'}</h2></div><button type="button" class="bc-close" aria-label="Close">×</button></div><div class="bc-form-grid">
 <label>Full name *<input name="name" required value="${esc(b?.name)}" placeholder="Broker's full name"></label><label>Mobile number *<input name="phone" required inputmode="tel" value="${esc(b?.phone)}" placeholder="+91 98XXXXXXXX"></label>
 <label>Firm / company<input name="firm" value="${esc(b?.firm)}" placeholder="Company name"></label><label>Location<input name="location" value="${esc(b?.location)}" placeholder="e.g. Bandra West"></label>
 <label>Alternate number<input name="alternatePhone" inputmode="tel" value="${esc(b?.alternatePhone)}"></label><label>Specialization<select name="specialization"><option>General</option><option ${b?.specialization==='Commercial'?'selected':''}>Commercial</option><option ${b?.specialization==='Residential'?'selected':''}>Residential</option><option ${b?.specialization==='Luxury'?'selected':''}>Luxury</option><option ${b?.specialization==='Industrial'?'selected':''}>Industrial</option></select></label>
 <label class="bc-span">Areas of operation<input name="areas" value="${esc(b?.areas)}" placeholder="Worli, Lower Parel, BKC…"></label><label class="bc-span">Notes<textarea name="notes" rows="3" placeholder="Useful details, preferences, references…">${esc(b?.notes)}</textarea></label><label class="bc-check"><input type="checkbox" name="favourite" ${b?.favourite?'checked':''}> Add to favourites</label></div><div class="bc-modal-actions"><button type="button" class="bc-cancel">Cancel</button><button class="bc-save" type="submit">Save Contact</button></div></form>`;
 m.addEventListener('click',e=>{if(e.target===m||e.target.closest('.bc-close')||e.target.closest('.bc-cancel'))m.remove();});
 m.querySelector('form').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.currentTarget);const payload=Object.fromEntries(f.entries());payload.favourite=f.get('favourite')==='on';if(b)payload.id=b.id;const btn=m.querySelector('.bc-save');btn.disabled=true;btn.textContent='Saving…';try{await api('/api/brokers','POST',payload);m.remove();await load();}catch(err){alert(err.message);btn.disabled=false;btn.textContent='Save Contact';}});
 document.body.appendChild(m);m.querySelector('[name=name]').focus();
}
window.renderBrokerConnect=load;
})();
