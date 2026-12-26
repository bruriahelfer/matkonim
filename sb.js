(()=>{
const sb=supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
const subs=new Set();let timer;
const must=r=>{if(r.error)throw r.error;return r.data};
const snap=(id,d)=>({id,data:()=>d});
const changed=()=>{clearTimeout(timer);timer=setTimeout(()=>subs.forEach(f=>f()),500)};
async function read(p){
  if(p[0]==='data')return must(await sb.from('favs').select().eq('owner',p[2])).map(x=>snap('favs',{list:x.list}));
  if(p.length===1)return must(await sb.from('profiles').select()).map(x=>snap(x.id,{name:x.name}));
  let all=[];
  for(let from=0;;from+=1000){const d=must(await sb.from('recipes').select().eq('owner',p[1]).range(from,from+999));all=all.concat(d);if(d.length<1000)break}
  return all.map(x=>snap(x.id,x.data));
}
const db={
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
function login(){return new Promise(()=>{
  const d=document.getElementById('dlg');
  d.innerHTML='<h2>כניסה לספר המתכונים</h2><label for="u">שם משתמש</label><input id="u" maxlength="30" autocomplete="username"><label for="pw">סיסמה (לפחות 6 תווים)</label><input id="pw" type="password" autocomplete="current-password"><div class="row"><button class="main" id="in">כניסה</button><button id="up">הרשמה</button></div><p id="le" role="alert"></p>';
  d.oncancel=e=>e.preventDefault();
  const go=async signup=>{
    const name=d.querySelector('#u').value.trim(),password=d.querySelector('#pw').value,out=d.querySelector('#le');
    if(!name||password.length<6){out.textContent='צריך שם משתמש וסיסמה של 6 תווים לפחות.';return}
    const cred={email:mail(name),password};
    const r=signup?await sb.auth.signUp(cred):await sb.auth.signInWithPassword(cred);
    if(r.error||!r.data.session){out.textContent=signup?'ההרשמה נכשלה. ייתכן שהשם תפוס או שההרשמה סגורה.':'שם משתמש או סיסמה שגויים.';return}
    if(signup){const e=(await sb.from('profiles').insert({id:r.data.user.id,name})).error;if(e){out.textContent='שמירת השם נכשלה.';return}}
    location.reload();
  };
  d.querySelector('#in').onclick=()=>go(false);d.querySelector('#up').onclick=()=>go(true);
  d.showModal();
})}
window.logout=async()=>{await sb.auth.signOut();location.reload()};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)changed()});
window.claude={async use(n){
  const s=(await sb.auth.getSession()).data.session;
  if(!s)return login();
  uid=s.user.id;
  return n==='db'?db:n==='assets'?assets:{id:async()=>uid,isOwner:async()=>true};
}};
})();
