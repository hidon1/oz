// A shared conversation is a read-only snapshot encoded in the fragment. No upload or account lookup.
const LINK_VERSION="v1.";
export const MAX_SHARE_URL=3800;
const MAX_LINK_BYTES=2700, MAX_LINK_MESSAGES=100;
const ROLE_LABEL=["משתמש","העוזר האישי"];

export function shareMessages(messages){
 if(!Array.isArray(messages))return [];
 return messages.flatMap(m=>m && (m.role==="user"||m.role==="assistant") && typeof m.text==="string" && m.text.trim()
   ? [[m.role==="assistant"?1:0,m.text]] : []);
}
export function formatShareText(rows){
 return "שיחה מתוך החבורה\n\n"+rows.map(([role,text])=>ROLE_LABEL[role]+":\n"+text).join("\n\n");
}
function validRows(rows){
 return Array.isArray(rows)&&rows.length>0&&rows.length<=MAX_LINK_MESSAGES&&rows.every(row=>
  Array.isArray(row)&&row.length===2&&(row[0]===0||row[0]===1)&&typeof row[1]==="string"&&row[1].trim()&&row[1].length<=MAX_LINK_BYTES);
}
export function makeShareLink(rows,pageURL){
 if(!validRows(rows))return "";
 // Reject oversized plain strings before serialization; no compression/decompression.
 if(rows.reduce((sum,row)=>sum+row[1].length,0)>MAX_LINK_BYTES)return "";
 const bytes=new TextEncoder().encode(JSON.stringify(rows));
 if(bytes.length>MAX_LINK_BYTES)return "";
 const target=new URL("./chat-share.html",pageURL);
 if(target.protocol!=="https:")return "";
 const code=btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
 target.hash=LINK_VERSION+code;
 return target.href.length<=MAX_SHARE_URL?target.href:"";
}
export function parseShareHash(hash){
 if(typeof hash!=="string"||hash.length>MAX_SHARE_URL||!hash.startsWith("#"+LINK_VERSION))return null;
 const code=hash.slice(1+LINK_VERSION.length);
 if(!/^[A-Za-z0-9_-]+$/.test(code)||code.length%4===1)return null;
 try{
  const binary=atob(code.replace(/-/g,"+").replace(/_/g,"/"));
  if(binary.length>MAX_LINK_BYTES)return null;
  const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
  const rows=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
  return validRows(rows)?rows:null;
 }catch{return null}
}
function element(tag,className,text){
 const node=document.createElement(tag);
 if(className)node.className=className;
 if(text!==undefined)node.textContent=text;
 return node;
}
function button(label,action,className){
 const node=element("button",className,label);node.type="button";node.onclick=action;return node;
}
function selectField(field){
 field.focus();
 field.select();
 field.setSelectionRange(0,field.value.length);
}
export async function copyFromField(field,clipboard=globalThis.navigator?.clipboard,doc=globalThis.document){
 try{
  if(clipboard?.writeText){await clipboard.writeText(field.value);return true}
 }catch{}
 try{
  selectField(field);
  if(doc?.execCommand?.("copy"))return true;
 }catch{}
 return false;
}
export function shouldOfferNativeShare(payload,nav=globalThis.navigator){
 try{return typeof nav?.share==="function"&&(!nav.canShare||nav.canShare(payload))}catch{return false}
}
function downloadText(text){
 const link=element("a");const url=URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}));
 link.href=url;link.download="השיחה-שלי-בחבורה.txt";document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function statusMessage(status,text){status.textContent=text}
export function openShareDialog({messages,stillCurrent=()=>true,returnFocus=()=>{}}){
 const rows=shareMessages(messages);
 if(!rows.length||!stillCurrent())return null;
 const text=formatShareText(rows), potentialLink=makeShareLink(rows,location.href);
 const dialog=element("dialog","oz-dialog oz-chat-share");
 dialog.setAttribute("aria-labelledby","ozShareTitle");
 const head=element("header","oz-share-heading"), desc=element("div");
 const title=element("h2","","שיתוף שיחה");title.id="ozShareTitle";
 desc.append(title,element("p","","העתיקו את השיחה למייל או לוואטסאפ. דבר לא נשלח בלי פעולה שלכם."));
 head.append(desc,button("סגירה",()=>dialog.close()));
 const main=element("div","oz-share-content");
 const intro=element("p","oz-share-note","משתפים את הטקסט שמופיע בתצוגה כאן בלבד, בלי קבצים מצורפים או כרטיסי מקורות. לפני השיתוף בדקו אם הטקסט עצמו כולל מידע פרטי.");
 const preview=element("textarea","oz-share-preview");preview.readOnly=true;preview.rows=8;preview.value=text;preview.dir="rtl";
 preview.setAttribute("aria-label","הטקסט המלא לשיתוף");
 const status=element("p","oz-share-status");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 const allowed=()=>{if(stillCurrent())return true;dialog.close();return false};
 const textActions=element("div","oz-share-actions");
 textActions.append(button("העתקת הטקסט",async()=>{
  if(!allowed())return;
  const copied=await copyFromField(preview);
  if(!allowed())return;
  statusMessage(status,copied?"השיחה הועתקה. אפשר להדביק במייל או בוואטסאפ.":"הטקסט סומן. השתמשו ב״העתקה״ בתפריט של המכשיר.");
 },"oz-share-primary"),button("שמירה כקובץ טקסט",()=>{
  if(!allowed())return;
  try{downloadText(text)}catch{selectField(preview);statusMessage(status,"לא ניתן לשמור קובץ במכשיר הזה. אפשר להעתיק את הטקסט המסומן.")}
 }));
 const payload={title:"שיחה מתוך החבורה",text};
 if(shouldOfferNativeShare(payload))textActions.append(button("שיתוף דרך המכשיר",async()=>{
  if(!allowed())return;
  try{await navigator.share(payload)}catch(error){if(error?.name!=="AbortError" && allowed()){selectField(preview);statusMessage(status,"השיתוף הישיר אינו זמין. אפשר להעתיק את הטקסט המסומן.")}}
 }));
 main.append(intro,preview,textActions);
 const linkBox=element("details","oz-share-link");
 linkBox.append(element("summary","","שיתוף בקישור"));
 if(potentialLink){
  const warning=element("p","oz-share-note","כל מי שיש לו קישור יוכל לקרוא את השיחה, גם בלי חשבון. הקישור מכיל את הטקסט עצמו ואי אפשר לבטל אותו אחרי ששיתפתם.");
  const confirm=element("label","oz-share-ack");
  const tick=element("input");tick.type="checkbox";
  confirm.append(tick,element("span","","ברור לי שכל מי שיקבל את הקישור יוכל לקרוא את השיחה."));
  const linkField=element("textarea","oz-share-url");linkField.readOnly=true;linkField.rows=3;linkField.dir="ltr";linkField.hidden=true;
  linkField.setAttribute("aria-label","קישור לשיחה");
  const createLink=button("יצירת קישור והעתקה",async()=>{
   if(!allowed()||!tick.checked)return;
   linkField.value=potentialLink;linkField.hidden=false;
   const copied=await copyFromField(linkField);
   if(!allowed())return;
   statusMessage(status,copied?"הקישור הועתק. שתפו אותו רק עם מי שצריך לקרוא.":"הקישור סומן. השתמשו ב״העתקה״ בתפריט המכשיר.");
  });
  createLink.disabled=true;
  tick.onchange=()=>{createLink.disabled=!tick.checked;if(!tick.checked){linkField.value="";linkField.hidden=true}};
  linkBox.append(warning,confirm,createLink,linkField);
 }else linkBox.append(element("p","oz-share-note","השיחה ארוכה מדי לקישור או שהקישור אינו זמין כאן. הטקסט המלא עדיין זמין להעתקה או לשמירה בקובץ."));
 main.append(linkBox,status);
 dialog.append(head,main);document.body.append(dialog);
 dialog.addEventListener("close",()=>{preview.value="";dialog.remove();returnFocus()},{once:true});
 dialog.showModal();
 return dialog;
}
function paintSharedSnapshot(){
 const content=document.querySelector("#ozSharedChat"),notice=document.querySelector("#ozSharedNotice");
 if(!content||!notice)return;
 const rows=parseShareHash(location.hash);
 content.replaceChildren();
 if(!rows){notice.textContent="הקישור חסר, לא תקין או ארוך מדי. בקשו מהשולח קישור חדש או עותק טקסט.";return}
 notice.textContent="עותק לקריאה בלבד. הטקסט נשמר בקישור, לא במאגר של החבורה.";
 for(const [role,text] of rows){
  const article=element("article","oz-shared-message");
  article.append(element("h2","",ROLE_LABEL[role]),element("p","oz-shared-text",text));content.append(article);
 }
}
if(typeof document!=="undefined"&&document.querySelector("#ozSharedChat")){
 paintSharedSnapshot();
 window.addEventListener("hashchange",paintSharedSnapshot);
}
