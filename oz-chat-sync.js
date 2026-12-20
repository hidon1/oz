/* Owner-only chat synchronization. Firestore is never required to save locally. */
const ID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const MAX_TEXT=100000;
const OUTBOX_BATCH=16;
const epoch=x=>typeof x?.toMillis==="function"?x.toMillis():Number(x)||0;
const scopeValue=x=>x&&typeof x==="object"&&!Array.isArray(x)?x:{};
const plainTitle=x=>String(x||"").trim().slice(0,120)||"שיחה חדשה";
const eligible=m=>Boolean(m && (!m.delivery||m.delivery==="sent") && (m.role==="user"||m.role==="assistant") && typeof m.text==="string" && m.text.length>0 && m.text.length<=MAX_TEXT);
function legacyID(index,role,text){
  // This fingerprint is for stable migration IDs, not security or authorization.
  const value=role+"\0"+index+"\0"+text;
  const words=[2166136261,31337,5381,2654435761];
  for(let i=0;i<value.length;i++) for(let lane=0;lane<4;lane++) words[lane]=Math.imul(words[lane]^(value.charCodeAt(i)+i*(lane+1)),16777619+lane*2);
  const h=words.map(x=>(x>>>0).toString(16).padStart(8,"0")).join("");
  return h.slice(0,8)+"-"+h.slice(8,12)+"-"+h.slice(12,16)+"-"+h.slice(16,20)+"-"+h.slice(20);
}
function viewStamp(chats){return new Map(chats.filter(c=>ID.test(c?.id)).map(c=>[c.id,plainTitle(c.title)]))}
function journal(storage,key){
  try {
    const data=scopeValue(JSON.parse(storage.getItem(key)||"{}"));
    const valid=x=>Object.fromEntries(Object.entries(scopeValue(x)).filter(([id,v])=>ID.test(id)&&v&&typeof v==="object"));
    return {known:valid(data.known),pending:valid(data.pending)};
  } catch {return {known:{},pending:{}}}
}
function deadline(task,ms){
  let timer;
  return Promise.race([task,new Promise(resolve=>{timer=setTimeout(()=>resolve(false),ms)})]).finally(()=>clearTimeout(timer));
}
export function createOzChatSync({getConnection,readChats,replaceChats,activeChat,persistChats,onStatus=()=>{},storage=globalThis.localStorage,events=globalThis,online=()=>globalThis.navigator?.onLine!==false}){
  let actor=null;
  const alive=s=>actor===s;
  const pendingCount=s=>Object.keys(s.pending).length;
  function status(s,kind,text){if(alive(s))onStatus({kind,text,pending:pendingCount(s)})}
  function label(s){
    if(!s.enabled)return status(s,"local","השיחות נשמרות במכשיר הזה. אימות דוא״ל נדרש לסנכרון.");
    if(s.journalError)return status(s,"error","אין מקום לשמור את מצב הסנכרון במכשיר.");
    if(s.error)return status(s,"error","סנכרון השיחות לא הושלם. השינויים נשמרים במכשיר, ואפשר לנסות שוב.");
    if(!online())return status(s,"offline","אין חיבור. השיחות נשמרות במכשיר ויסתנכרנו בחיבור הבא.");
    if(s.running||pendingCount(s)||!s.ready)return status(s,"syncing","מסנכרן את השיחות עם הענן…");
    status(s,"synced",s.oversize?"השיחות סונכרנו. חלק מההודעות הארוכות זמינות רק במכשיר.":"השיחות מסונכרנות עם הענן.");
  }
  function keep(s){
    if(!alive(s))return;
    try{storage.setItem(s.key,JSON.stringify({known:s.known,pending:s.pending}));s.journalError=false}
    catch{s.journalError=true;status(s,"error","אין מקום לשמור את מצב הסנכרון במכשיר.")}
  }
  function saveLocal(s){if(alive(s))persistChats()}
  function publish(s,chats){
    if(!alive(s))return;
    chats.sort((a,b)=>(b.updated||0)-(a.updated||0));
    s.previous=viewStamp(chats);
    replaceChats(chats);
    saveLocal(s);
  }
  function capture(s){
    if(!alive(s))return;
    const chats=readChats(),next=viewStamp(chats);
    let idsAssigned=false;
    s.oversize=false;
    for(const [id,oldTitle] of s.previous){
      if(!next.has(id)&&!s.known[id]?.deleted){
        s.pending[id]={deleted:true,title:oldTitle,rev:++s.seq};
      }
    }
    for(const chat of chats){
      if(!ID.test(chat?.id)||s.known[chat.id]?.deleted||s.pending[chat.id]?.deleted)continue;
      const id=chat.id,title=plainTitle(chat.title),memo=s.known[id],previous=s.previous.get(id),old=s.pending[id];
      const unknown=[];
      const synced=new Set(memo?.messages||[]);
      for(let i=0;i<(chat.messages||[]).length;i++){
        const m=chat.messages[i];
        if(m&&(!m.delivery||m.delivery==="sent")&&m.text?.length>MAX_TEXT)s.oversize=true;
        if(m&&typeof m.text==="string"&&!ID.test(m.id)){m.id=legacyID(i,m.role,m.text);idsAssigned=true}
        if(!eligible(m))continue;
        if(!Number.isInteger(m.position)||m.position<0||m.position>1000000){m.position=Math.min(i,1000000);idsAssigned=true}
        if(!synced.has(m.id))unknown.push(m.id);
      }
      const rename=(previous!==undefined&&previous!==title)||Boolean(old?.rename);
      const create=!memo?.remote;
      if(!create&&!rename&&!unknown.length){if(old)delete s.pending[id];continue}
      if(!old||old.deleted||old.title!==title||Boolean(old.rename)!==rename||String(old.messages)!==String(unknown)){
        s.pending[id]={deleted:false,title,rename,messages:unknown,rev:++s.seq};
      }
    }
    s.previous=next;
    if(idsAssigned)saveLocal(s);
    keep(s);
  }
  async function connection(s){
    if(!alive(s)||!s.enabled||!online())throw Error("sync-offline");
    const c=await (s.connection??=Promise.resolve().then(getConnection).catch(e=>{s.connection=null;throw e}));
    guard(s,c);
    return c;
  }
  function guard(s,c){if(!alive(s)||c.auth.currentUser?.uid!==s.uid||!c.auth.currentUser.emailVerified)throw Error("sync-account-changed")}
  const chatRef=(c,id)=>c.fs.doc(c.db,"ozUsers",c.auth.currentUser.uid,"chats",id);
  const msgRef=(c,cid,id)=>c.fs.doc(c.db,"ozUsers",c.auth.currentUser.uid,"chats",cid,"messages",id);
  function remember(s,id,extra={}){
    const memo=s.known[id]||(s.known[id]={messages:[]});
    Object.assign(memo,extra);
    return memo;
  }
  function tombstone(s,id){
    remember(s,id,{deleted:true,remote:true});
    delete s.pending[id];
    s.hydrated.delete(id);
    if(readChats().some(chat=>chat.id===id))publish(s,readChats().filter(chat=>chat.id!==id));
    keep(s);
  }
  async function pushChat(s,c,id,op){
    guard(s,c);
    const {fs}=c,ref=chatRef(c,id);
    const metadata=await fs.runTransaction(c.db,async tx=>{
      guard(s,c);
      const before=await tx.get(ref);
      guard(s,c);
      if(!before.exists()){
        tx.set(ref,{title:op.title,deleted:op.deleted,createdAt:fs.serverTimestamp(),updatedAt:fs.serverTimestamp()});
        return {deleted:op.deleted};
      }
      const old=before.data();
      if(old.deleted)return {deleted:true};
      if(op.deleted){tx.update(ref,{deleted:true,updatedAt:fs.serverTimestamp()});return {deleted:true}}
      if(op.rename&&op.title!==old.title)tx.update(ref,{title:op.title,updatedAt:fs.serverTimestamp()});
      return {deleted:false};
    });
    guard(s,c);
    if(metadata.deleted){tombstone(s,id);return}
    const memo=remember(s,id,{remote:true});
    // In-flight saves can add messages, but deletion always wins.
    const live=s.pending[id];
    if(live?.deleted)return;
    const items=(readChats().find(chat=>chat.id===id)?.messages||[]).filter(eligible);
    const byID=new Map(items.map(m=>[m.id,m]));
    const queue=(op.messages||[]).map(mid=>byID.get(mid)).filter(Boolean);
    for(let i=0;i<queue.length;i+=OUTBOX_BATCH){
      guard(s,c);
      if(s.pending[id]?.deleted)return;
      const part=queue.slice(i,i+OUTBOX_BATCH);
      const exhausted=await fs.runTransaction(c.db,async tx=>{
        guard(s,c);
        const parent=await tx.get(ref);
        guard(s,c);
        if(!parent.exists()||parent.data().deleted)return true;
        const refs=part.map(m=>msgRef(c,id,m.id));
        const present=await Promise.all(refs.map(r=>tx.get(r)));
        guard(s,c);
        let changed=false;
        part.forEach((m,n)=>{
          if(!present[n].exists()){
            tx.set(refs[n],{role:m.role,text:m.text,createdAt:fs.serverTimestamp(),position:m.position});
            changed=true;
          }
        });
        if(changed)tx.update(ref,{updatedAt:fs.serverTimestamp()});
        return false;
      });
      guard(s,c);
      if(exhausted){tombstone(s,id);return}
      memo.messages=[...new Set([...(memo.messages||[]),...part.map(m=>m.id)])];
      keep(s);
    }
    if(s.pending[id]?.rev===op.rev)delete s.pending[id];
    // Detect confirmed messages added by the UI while this operation was in flight.
    capture(s);
  }
  function drain(s){
    if(!alive(s)||!s.enabled||s.running||!pendingCount(s)||!online()){if(alive(s))label(s);return}
    s.running=true;label(s);
    void (async()=>{
      try{
        const c=await connection(s);
        while(alive(s)&&pendingCount(s)&&online()){
          const [id,op]=Object.entries(s.pending)[0];
          await pushChat(s,c,id,op);
        }
        if(alive(s)){s.error=null;s.backoff=1000}
      }catch(error){if(alive(s))failure(s,error)}
      finally{if(alive(s)){s.running=false;keep(s);label(s);if(!s.error&&pendingCount(s)&&online())queueMicrotask(()=>drain(s))}}
    })();
  }
  function failure(s,error){
    if(!alive(s))return;
    s.error=error;label(s);
    if(!online()||s.timer||/permission-denied|unauthenticated|sync-account-changed/.test(String(error?.code||error?.message)))return;
    s.timer=setTimeout(()=>{s.timer=null;restart(s)},s.backoff);
    s.backoff=Math.min(60000,s.backoff*2);
  }
  async function allDocs(s,c,collection,sort,direction,max,first=null){
    const {fs}=c,docs=[];
    let last=null;
    if(first){docs.push(...first.docs);if(first.docs.length<max)return docs;last=first.docs.at(-1)}
    do{
      guard(s,c);
      const q=fs.query(collection,fs.orderBy(sort,direction),...(last?[fs.startAfter(last)]:[]),fs.limit(max));
      const page=await fs.getDocsFromServer(q);
      guard(s,c);
      docs.push(...page.docs);
      last=page.docs.length===max?page.docs.at(-1):null;
    }while(last);
    return docs;
  }
  function mergeMetadata(s,docs){
    if(!alive(s))return;
    const chats=[...readChats()],byID=new Map(chats.map(chat=>[chat.id,chat]));
    let changed=false;
    for(const doc of docs){
      if(!ID.test(doc.id))continue;
      const meta=doc.data(),sid=doc.id;
      if(meta.deleted){remember(s,sid,{deleted:true,remote:true});delete s.pending[sid];s.hydrated.delete(sid);if(byID.delete(sid))changed=true;continue}
      if(s.known[sid]?.deleted||s.pending[sid]?.deleted)continue;
      const now=epoch(meta.updatedAt),title=plainTitle(meta.title);
      remember(s,sid,{remote:true,updated:Math.max(s.known[sid]?.updated||0,now)});
      let local=byID.get(sid);
      if(!local){local={id:sid,title,updated:now,messages:[]};byID.set(sid,local);changed=true}
      if((!s.pending[sid]?.rename)&&local.title!==title){local.title=title;changed=true}
      if((local.updated||0)<now){local.updated=now;changed=true}
    }
    if(changed)publish(s,[...byID.values()]);
    keep(s);
  }
  function restart(s){
    if(!alive(s)||!s.enabled)return;
    s.error=null;
    if(s.timer)clearTimeout(s.timer);s.timer=null;
    if(s.off){s.off();s.off=null}
    const attempt=++s.listVersion;
    s.ready=false;
    if(!online()){label(s);return}
    void (async()=>{
      try{
        const c=await connection(s);
        if(!alive(s)||attempt!==s.listVersion)return;
        const list=c.fs.collection(c.db,"ozUsers",s.uid,"chats");
        const query=c.fs.query(list,c.fs.orderBy("updatedAt","desc"),c.fs.limit(100));
        s.off=c.fs.onSnapshot(query,{includeMetadataChanges:true},first=>{
          if(!alive(s)||attempt!==s.listVersion||first.metadata?.fromCache||first.metadata?.hasPendingWrites)return;
          // Serialize authoritative snapshots; generation discards superseded pagination.
          const generation=++s.snapVersion;
          void (async()=>{
            try{
              const docs=await allDocs(s,c,list,"updatedAt","desc",100,first);
              if(!alive(s)||attempt!==s.listVersion||generation!==s.snapVersion)return;
              mergeMetadata(s,docs);s.ready=true;s.error=null;s.backoff=1000;label(s);
              const chat=activeChat();if(chat)void observe(chat);
            }catch(error){failure(s,error)}
          })();
        },error=>{if(alive(s)&&attempt===s.listVersion)failure(s,error)});
        drain(s);
      }catch(error){failure(s,error)}
    })();
    label(s);
  }
  function observe(chat){
    const s=actor;
    if(!s||!s.enabled||!chat||!ID.test(chat.id)||!online())return Promise.resolve(false);
    const id=chat.id, memo=s.known[id];
    if(!memo?.remote||memo.deleted||s.pending[id]?.deleted)return Promise.resolve(!memo?.deleted);
    const rev=memo.updated||0;
    if(s.hydrated.get(id)===rev)return Promise.resolve(true);
    const busy=s.loads.get(id);
    if(busy)return busy;
    const task=(async()=>{
      try{
        const c=await connection(s);
        const docs=await allDocs(s,c,c.fs.collection(c.db,"ozUsers",s.uid,"chats",id,"messages"),"createdAt","asc",500);
        if(!alive(s)||!readChats().includes(chat)||s.known[id]?.deleted||s.pending[id]?.deleted)return false;
        const existing=new Map((chat.messages||[]).map(m=>[m.id,m]));
        for(const doc of docs){
          if(!ID.test(doc.id))continue;
          const m=doc.data(),cloudAt=epoch(m.createdAt);
          let item=existing.get(doc.id);
          if(!item){item={id:doc.id,role:m.role,text:m.text,delivery:"sent"};existing.set(doc.id,item)}
          // Preserve the local object, delivery details and local citation cards.
          item.cloudAt=cloudAt;item.position=m.position;
        }
        const acknowledged=new Set([...(s.known[id]?.messages||[]),...docs.map(doc=>doc.id)]);
        remember(s,id,{remote:true,messages:[...acknowledged]});
        const beforeKey=(chat.messages||[]).map(x=>x.id).join(",");
        chat.messages=[...existing.values()].sort((a,b)=>{
          if(a.cloudAt&&b.cloudAt&&a.cloudAt!==b.cloudAt)return a.cloudAt-b.cloudAt;
          if(Boolean(a.cloudAt)!==Boolean(b.cloudAt))return a.cloudAt?-1:1;
          return (a.position??Infinity)-(b.position??Infinity)||0;
        });
        s.hydrated.set(id,rev);
        if(beforeKey!==chat.messages.map(x=>x.id).join(","))publish(s,[...readChats()]);
        else saveLocal(s);
        keep(s);label(s);
        return true;
      }catch(error){if(alive(s))failure(s,error);return false}
      finally{s.loads.delete(id)}
    })();
    s.loads.set(id,task);
    // If remote changed again during load, observe latest context after this task settles.
    task.then(ok=>{if(ok&&alive(s)&&activeChat()===chat&&(s.known[id]?.updated||0)!==rev)void observe(chat)});
    return task;
  }
  async function context(chat){
    const s=actor;
    if(!s||!s.enabled||!s.known[chat?.id]?.remote)return;
    const ok=await deadline(observe(chat),8000);
    if(!alive(s)||!readChats().includes(chat))throw Error("החשבון או השיחה השתנו.");
    if(!ok&&!(chat.messages||[]).some(eligible))throw Error("היסטוריית השיחה עדיין לא זמינה מהמכשיר הזה. התחבר ונסה שוב.");
  }
  function account(user){
    const uid=user?.uid||null, enabled=!!user?.emailVerified;
    if(actor?.uid===uid&&uid){
      if(actor.enabled!==enabled){
        actor.enabled=enabled;
        if(enabled){capture(actor);restart(actor)}
        else{actor.off?.();actor.off=null;actor.listVersion++;label(actor)}
      }
      return;
    }
    const old=actor;actor=null;
    if(old){old.off?.();clearTimeout(old.timer)}
    if(!uid){onStatus({kind:"local",text:"השיחות במצב אורח נשמרות במכשיר הזה בלבד.",pending:0});return}
    const key="oz-chat-sync:v1:"+uid, stored=journal(storage,key);
    const s=actor={uid,key,enabled,...stored,previous:viewStamp(readChats()),seq:Date.now(),ready:false,error:null,running:false,backoff:1000,listVersion:0,snapVersion:0,hydrated:new Map(),loads:new Map()};
    // Only the caller's already account-scoped list ever reaches capture().
    const current=readChats(),filtered=current.filter(chat=>!s.pending[chat.id]?.deleted&&!s.known[chat.id]?.deleted);
    if(filtered.length!==current.length)publish(s,filtered);
    capture(s);label(s);
    if(enabled)restart(s);
  }
  function save(){
    if(!actor)return;
    capture(actor);drain(actor);
  }
  function resume(){if(actor)restart(actor)}
  events.addEventListener?.("online",resume);
  events.addEventListener?.("offline",()=>{if(actor)label(actor)});
  return {account,save,observe,context,retry:resume};
}
