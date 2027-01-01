(()=>{
const sb=supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
const subs=new Set();let timer;
const must=r=>{if(r.error)throw r.error;return r.data};
const snap=(id,d)=>({id,data:()=>d});
const changed=()=>{clearTimeout(timer);timer=setTimeout(()=>subs.forEach(f=>f()),500)};
async function read(p){
  if(p[0]==='data')return must(await sb.from('favs').select().eq('owner',p[2])).map(x=>snap('favs',{list:x.list}));
  if(p.length===1)return must(await sb.from('profiles').select()).map(x=>snap(x.id,{name:x.name,avatar:x.avatar,admin:x.admin}));
  let all=[];
  for(let from=0;;from+=1000){const d=must(await sb.from('recipes').select().eq('owner',p[1]).range(from,from+999));all=all.concat(d);if(d.length<1000)break}
  return all.map(x=>snap(x.id,x.data));
}
const db={
  async rename(id,name){const d=must(await sb.from('profiles').update({name}).eq('id',id).select());if(!d.length)throw Error('denied');changed()},
  async avatar(id,url){const d=must(await sb.from('profiles').update({avatar:url}).eq('id',id).select());if(!d.length)throw Error('denied');changed()},
  async move(id,from,to){must(await sb.from('recipes').update({owner:to}).eq('owner',from).eq('id',id));changed()},
  collection:path=>({onSnapshot(next,fail){const f=()=>read(path.split('/')).then(docs=>next({docs,metadata:{fromCache:false}}),e=>fail&&fail(e));subs.add(f);f()}}),
  doc:path=>{const p=path.split('/');return{
    async set(v){
      must(p[0]==='data'?await sb.from('favs').upsert({owner:p[2],list:v.list})
        :p.length===2?await sb.from('profiles').upsert({id:p[1],name:v.name})
        :await sb.from('recipes').upsert({owner:p[1],id:p[3],data:v}));changed()},
    async delete(){must(await sb.from('recipes').delete().eq('owner',p[1]).eq('id',p[3]));changed()}}}
};
let uid;
const assets={async upload(blob){const path=`${uid}/${crypto.randomUUID()}.jpg`;must(await sb.storage.from('photos').upload(path,blob,{contentType:'image/jpeg'}));return{id:sb.storage.from('photos').getPublicUrl(path).data.publicUrl}}};
// שם המשתמש הופך לכתובת פנימית, לא נשלח אליה שום מייל
const mail=n=>'u'+[...new TextEncoder().encode(n.toLowerCase())].map(b=>b.toString(16).padStart(2,'0')).join('').slice(0,60)+'@hagitbagno.com';
window.login=()=>{
  const d=document.getElementById('dlg');d.onchange=null;
  d.innerHTML='<h2>התחברות</h2><label for="u">שם משתמש</label><input id="u" autocomplete="username"><label for="pw">סיסמה</label><input id="pw" type="password" autocomplete="current-password"><div class="row"><button class="main" id="in">כניסה</button><button id="lc">סגירה</button></div><p id="le" role="alert"></p>';
  d.querySelector('#lc').onclick=()=>d.close();
  d.querySelector('#in').onclick=async()=>{
    const r=await sb.auth.signInWithPassword({email:mail(d.querySelector('#u').value.trim()),password:d.querySelector('#pw').value});
    if(r.error){d.querySelector('#le').textContent='שם משתמש או סיסמה שגויים.';return}
    location.reload();
  };
  d.showModal();
};
window.savePrefs=async prefs=>{const r=await sb.auth.updateUser({data:{prefs}});if(r.error)throw r.error};
window.logout=async()=>{await sb.auth.signOut();location.reload()};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)changed()});
window.claude={async use(n){
  const s=(await sb.auth.getSession()).data.session;
  uid=s?s.user.id:null;
  return n==='db'?db:n==='assets'?assets:{id:async()=>uid,prefs:async()=>(await sb.auth.getUser()).data.user?.user_metadata?.prefs||{},isOwner:async()=>true};
}};
})();
