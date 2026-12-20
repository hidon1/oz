import {readFile} from "node:fs/promises";
// In-memory Firestore only; no credentials or network. Run: node tests/oz-chat-sync.mock.mjs
const src=await readFile(new URL("../oz-chat-sync.js",import.meta.url),"utf8");
const result=await (async()=>{

const queueMicrotask=fn=>Promise.resolve().then(fn), make=Function("queueMicrotask",src.replace("export function","function")+"\nreturn createOzChatSync")(queueMicrotask);
const mem=new Map(),listeners=new Set();let time=0;
const stamp=ms=>({toMillis:()=>ms}), snap=(k,v)=>({id:k.split('/').at(-1),exists:()=>Boolean(v),data:()=>v,k}), delay=ms=>new Promise(r=>setTimeout(r,ms));
const list=q=>{
 const data=[...mem].filter(([k])=>k.startsWith(q.p+'/')&&k.split('/').length===q.p.split('/').length+1).map(([k,v])=>snap(k,v));
 if(q.order){const [f,dir]=q.order;data.sort((a,b)=>((a.data()[f]?.toMillis?.()||0)-(b.data()[f]?.toMillis?.()||0))*(dir==='desc'?-1:1)||a.id.localeCompare(b.id))}
 const i=q.after?data.findIndex(d=>d.id===q.after.id)+1:0;return {docs:data.slice(i,i+q.limit),metadata:{}};
};
function device(uid,initial=[]){
 const db={uid},auth={currentUser:{uid,emailVerified:true}},p=new Map();let chats=initial,state,net=true;
 const fs={doc:(_, ...path)=>path.join('/'),collection:(_, ...path)=>path.join('/'),query:(p,...parts)=>Object.assign({p},...parts), orderBy:(...order)=>({order}),startAfter:after=>({after}),limit:limit=>({limit}),serverTimestamp:()=>({timeMarker:true}),
   onSnapshot(q,_,fn){const l={q,fn};listeners.add(l);queueMicrotask(()=>{if(listeners.has(l))fn(list(q))});return()=>listeners.delete(l)},
   getDocsFromServer:async q=>{if(!net)throw Error("offline");if(!q.p.startsWith("ozUsers/"+auth.currentUser?.uid+"/"))throw Error("scope");return list(q)},
   runTransaction:async(_,call)=>{
     if(!net)throw Error("offline");
     const writes=[];
     const scope=k=>{if(!k.startsWith("ozUsers/"+auth.currentUser?.uid+"/"))throw Error("scope")};
     const result=await call({get:async k=>{scope(k);return snap(k,mem.get(k))},set:(k,v)=>{scope(k);writes.push([k,v])},update:(k,v)=>{scope(k);writes.push([k,{...mem.get(k),...v}])}});
     const ts=stamp(++time);
     for(const [k,v] of writes)mem.set(k,Object.fromEntries(Object.entries(v).map(([k,v])=>[k,v?.timeMarker?ts:v])));
     if(writes.length)for(const l of listeners)queueMicrotask(()=>{if(listeners.has(l))l.fn(list(l.q))});
     return result;
   }
 };
 const h=make({getConnection:async()=>({fs,db,auth}),readChats:()=>chats,replaceChats:v=>{chats=v},activeChat:()=>chats[0],persistChats:()=>{},onStatus:v=>{state=v},storage:{getItem:k=>p.get(k)||null,setItem:(k,v)=>p.set(k,v)},online:()=>net});
 h.account(auth.currentUser);
 return {h,get chats(){return chats},set chats(x){chats=x},get state(){return state},set online(x){net=x;if(x)h.retry()},change(newUid,newChats=[]){chats=newChats;auth.currentUser=newUid?{uid:newUid,emailVerified:true}:null;h.account(auth.currentUser)}};
}
const same=(x,y,m)=>{if(x!==y)throw Error(m+" expected "+y+", got "+x)};
const key="12345678-aaaa-bbbb-cccc-1234567890ab", turn="12345678-aaaa-bbbb-cccc-1234567890ac", turn2="12345678-aaaa-bbbb-cccc-1234567890ad";
const A=device("owner-a",[{id:key,title:"זקן",updated:1,messages:[{role:"user",text:"שלום ישן"},{role:"assistant",text:"תשובה ישנה"}]}]);
await delay(30);
const B=device("owner-a"),C=device("owner-b");
await delay(30);
same(B.chats.length,1,"metadata mirrored "+JSON.stringify(A.state)+" "+JSON.stringify(B.state));
await B.h.context(B.chats[0]);same(B.chats[0].messages.length,2,"context loaded");
same(C.chats.length,0,"other account blank");
A.online=false;A.chats[0].messages.push({id:turn,role:"user",delivery:"pending",text:"טיוטה"});A.h.save();
same(A.chats[0].messages.length,3,"optimistic local");same(B.chats[0].messages.length,2,"no pending sent");
A.chats[0].messages[2].delivery="sent";A.chats[0].messages.push({id:turn2,role:"assistant",text:"סופי",delivery:"sent",citations:[{title:"מקור"}]});A.h.save();
A.online=true;await delay(40);
await B.h.context(B.chats[0]);same(B.chats[0].messages.length,4,"offline queue synced");same(A.chats[0].messages[3].citations[0].title,"מקור","local metadata retained");
B.chats[0].title="חדש";B.h.save();await delay(30);same(A.chats[0].title,"חדש","rename");
B.chats=[];B.h.save();await delay(30);same(A.chats.length,0,"tombstone mirrored");
const stale=device("owner-a",[{id:key,title:"stale",messages:[{role:"user",text:"stale"}]}]);await delay(30);
same(stale.chats.length,0,"no resurrection");
A.change(null,[{id:key,title:"guest",messages:[{role:"user",text:"private guest"}]}]);A.h.save();
A.change("owner-b");await delay(20);same(A.chats.length,0,"auth change no migration");
same([...mem].some(([k,v])=>k.startsWith('ozUsers/owner-b/')||v.text==='private guest'),false,"no guest or cross-account remote writes");
return "PASS migration, two devices, strict owner, local pending, offline send, citations kept locally, rename, delete, no resurrection, guest/account transition";

})();
console.log(result);
