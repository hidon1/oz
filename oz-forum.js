const TOPICS = "forumTopics";
const TOPIC_PAGE = 25;
const REPLY_PAGE = 50;
const MAX_BODY = 5000;
const date = new Intl.DateTimeFormat("he-IL", {dateStyle:"medium", timeStyle:"short"});

export function forumAuthorName(claims) {
  // Match the Firestore rule: never derive a name from the email address.
  const name=claims?.name;
  return typeof name==="string" && Array.from(name).length>=1 && Array.from(name).length<=60 && !name.includes("@") ? name : "לומד";
}
export function forumContent({title, body}, isTopic) {
  const text=String(body??"").trim();
  const heading=String(title??"").trim();
  if (!text || text.length>MAX_BODY) throw Error("כתבו תוכן באורך של עד 5,000 תווים.");
  if (isTopic && (heading.length<3 || heading.length>120)) throw Error("כתבו כותרת באורך 3 עד 120 תווים.");
  return isTopic ? {title:heading, body:text} : {body:text};
}
const empty=(message)=>element("p",message,"oz-forum-empty");
function element(tag,text,className) {
  const node=document.createElement(tag);
  if (text!==undefined) node.textContent=text;
  if (className) node.className=className;
  return node;
}
function button(text, action, className) {
  const control=element("button",text,className);
  control.type="button";
  control.onclick=action;
  return control;
}
function authorMeta(row) {
  const info=element("p",undefined,"oz-forum-meta");
  const publicName=element("bdi",forumAuthorName({name:row.authorName}));
  const saved=row.createdAt?.toDate?.();
  info.append(publicName);
  if (saved && Number.isFinite(saved.getTime())) info.append(" · ",element("time",date.format(saved)));
  return info;
}
function cleanError(error) {
  const code=String(error?.code||"");
  if (code.endsWith("permission-denied") || code.endsWith("unauthenticated")) return "אין גישה לפורום. בדקו שהחשבון מחובר וכתובת הדוא״ל מאומתת.";
  if (code.endsWith("unavailable") || code.endsWith("deadline-exceeded")) return "לא ניתן להגיע לפורום כרגע. בדקו את החיבור ונסו שוב.";
  return error instanceof Error && !code ? error.message : "הפעולה לא הושלמה. נסו שוב.";
}

export function mountOzForum({getSession, getFirestore, requestAccount}) {
  const dialog=element("dialog",undefined,"oz-dialog oz-forum");
  dialog.id="ozForumDialog";
  dialog.setAttribute("aria-labelledby","ozForumTitle");
  dialog.innerHTML='<header class="oz-forum-head"><div><small>החבורה</small><h2 id="ozForumTitle">פורום לימוד</h2><p>שאלות, מקורות וחידושים בלימוד תורה.</p></div><button type="button" aria-label="סגירת הפורום" data-close>×</button></header><div class="oz-forum-main"></div><p class="oz-forum-status" role="status" aria-live="polite"></p>';
  document.body.append(dialog);
  const main=dialog.querySelector(".oz-forum-main"),status=dialog.querySelector(".oz-forum-status");
  dialog.querySelector("[data-close]").onclick=()=>dialog.close();
  const notice="כל חברי הפורום המחוברים יכולים לקרוא את מה שתפרסמו ואת שם התצוגה. אל תפרסמו פרטים אישיים. הפורום מיועד לדיונים בלימוד תורה בלבד.";
  let epoch=0, session, knownUid, hasObserver=false, pending=false, active=false, connection;
  const valid=(id,c)=>active&&dialog.open&&epoch===id&&(!c||c.auth.currentUser?.uid===c.user.uid);
  function permissions() {
    const offline=!navigator.onLine;
    for(const control of main.querySelectorAll('button[type=submit], [data-forum-compose]')) control.disabled=offline||pending;
  }
  function changeView() {
    epoch++;
    main.replaceChildren();
    status.textContent="";
    return epoch;
  }
  window.addEventListener("offline",()=>{if(active){permissions();status.textContent="אין חיבור לאינטרנט. אי אפשר לפרסם כרגע."}});
  window.addEventListener("online",()=>{if(active){permissions();if(!pending)status.textContent="החיבור חזר. אפשר לרענן את הפורום."}});
  dialog.addEventListener("close",()=>{if(dialog.open)return;active=false;connection=null;changeView()});
  async function open() {
    if(active&&dialog.open)return;
    active=true;
    const id=changeView();
    dialog.showModal();
    main.append(empty("מתחבר לפורום…"));
    try {
      session=await getSession();
      if (!valid(id))return;
      const {app,auth,authApi}=session;
      const user=auth.currentUser;
      knownUid=user?.uid||null;
      if(!hasObserver){
        hasObserver=true;
        authApi.onAuthStateChanged(auth,next=>{
          if((next?.uid||null)!==knownUid && active && dialog.open)dialog.close();
        });
      }
      main.replaceChildren();
      if (!user?.emailVerified) {
        main.append(empty(user?"כדי להשתתף בפורום, יש לאמת את כתובת הדוא״ל.":"כדי לקרוא ולפרסם בפורום, יש להתחבר לחשבון."));
        main.append(button(user?"אימות החשבון":"התחברות לחשבון",()=>{dialog.close();requestAccount()}));
        return;
      }
      if (!navigator.onLine) {main.append(empty("אין חיבור לאינטרנט."),button("נסה שוב",()=>{dialog.close();void open()}));return}
      const fs=await getFirestore();
      if (!valid(id,{auth,user}))return;
      connection={auth,user,authApi,fs,db:fs.getFirestore(app)};
      showTopics(connection);
    } catch(error) {
      if(valid(id)) {main.replaceChildren(empty(cleanError(error)),button("נסה שוב",()=>{dialog.close();void open()}))}
    }
  }
  function tools(...controls) {
    const row=element("div",undefined,"oz-forum-tools");
    row.append(...controls);
    return row;
  }
  function composeButton(c) {
    const item=button("＋ נושא חדש",()=>showComposer(c),"oz-forum-primary");
    item.dataset.forumCompose="";
    return item;
  }
  function showTopics(c) {
    const id=changeView();
    const list=element("ul",undefined,"oz-forum-topics");
    list.setAttribute("aria-label","נושאי דיון");
    const pager=element("div");
    const feedback=element("p","טוען נושאים…","oz-forum-feedback");
    feedback.setAttribute("role","status");
    main.append(element("p",notice,"oz-forum-notice"),tools(composeButton(c),button("רענון",()=>showTopics(c))),feedback,list,pager);
    permissions();
    let cursor=null;
    async function more(){
      pager.replaceChildren();
      feedback.textContent="טוען נושאים…";
      try {
        const {fs,db}=c, collection=fs.collection(db,TOPICS);
        const filters=[fs.orderBy("createdAt","desc"),fs.limit(TOPIC_PAGE)];
        if(cursor)filters.push(fs.startAfter(cursor));
        const result=await fs.getDocsFromServer(fs.query(collection,...filters));
        if(!valid(id,c))return;
        if(!list.children.length && result.empty) list.append(element("li","אין עדיין דיונים. אפשר לפתוח את הדיון הראשון.","oz-forum-empty"));
        for(const snapshot of result.docs) {
          const topic={...snapshot.data(),id:snapshot.id};
          const entry=element("li"), control=button(String(topic.title||"דיון"),()=>showThread(c,topic),"oz-forum-topic");
          entry.append(control,authorMeta(topic));
          list.append(entry);
        }
        feedback.textContent="";
        if(result.docs.length===TOPIC_PAGE) {cursor=result.docs.at(-1);pager.append(button("נושאים נוספים",()=>void more()))}
      } catch(error) {
        if(valid(id,c)){feedback.textContent=cleanError(error);pager.append(button("נסה שוב",()=>void more()))}
      }
    }
    void more();
  }
  function showComposer(c) {
    changeView();
    const heading=element("h3","פתיחת נושא חדש");
    heading.tabIndex=-1;
    main.append(tools(button("← לכל הדיונים",()=>showTopics(c))),heading,element("p",notice,"oz-forum-notice"),form(c,null));
    permissions();
    heading.focus();
  }
  function showThread(c,topic) {
    const id=changeView();
    const heading=element("h3",topic.title);
    heading.tabIndex=-1;
    const original=element("article",undefined,"oz-forum-post");
    original.append(heading,authorMeta(topic),element("p",topic.body,"oz-forum-copy"));
    const list=element("ul",undefined,"oz-forum-replies");
    list.setAttribute("aria-label","תגובות");
    const pager=element("div");
    const feedback=element("p","טוען תגובות…","oz-forum-feedback");
    feedback.setAttribute("role","status");
    main.append(tools(button("← לכל הדיונים",()=>showTopics(c)),button("רענון תגובות",()=>showThread(c,topic))),original,element("h3","תגובות"),feedback,pager,list,element("p",notice,"oz-forum-notice"),form(c,topic));
    permissions();
    heading.focus({preventScroll:true});
    let cursor=null;
    async function more(){
      pager.replaceChildren();
      feedback.textContent="טוען תגובות…";
      try{
        const {fs,db}=c;
        const coll=fs.collection(db,TOPICS,topic.id,"replies");
        const filters=[fs.orderBy("createdAt","desc"),fs.limit(REPLY_PAGE)];
        if(cursor)filters.push(fs.startAfter(cursor));
        const result=await fs.getDocsFromServer(fs.query(coll,...filters));
        if(!valid(id,c))return;
        if(!list.children.length&&result.empty)list.append(element("li","אין תגובות עדיין.","oz-forum-empty"));
        const replies=document.createDocumentFragment();
        for(const snapshot of [...result.docs].reverse()) {
          const reply=snapshot.data();
          const row=element("li",undefined,"oz-forum-post");
          row.append(authorMeta(reply),element("p",reply.body,"oz-forum-copy"));
          replies.append(row);
        }
        list.prepend(replies);
        feedback.textContent="";
        if(result.docs.length===REPLY_PAGE){cursor=result.docs.at(-1);pager.append(button("תגובות קודמות",()=>void more()))}
      } catch(error) {if(valid(id,c)){feedback.textContent=cleanError(error);pager.append(button("נסה שוב",()=>void more()))}}
    }
    void more();
  }
  function input(formNode,name,labelText,options={}) {
    const label=element("label",labelText);
    const field=element(options.multiline?"textarea":"input");
    field.name=name;
    field.required=true;
    field.maxLength=options.max;
    if(options.min)field.minLength=options.min;
    if(options.multiline)field.rows=4;
    label.append(field);
    formNode.append(label);
    return field;
  }
  function form(c,topic) {
    const node=element("form",undefined,"oz-forum-form");
    const name=c.user.displayName;
    if(!name) {
      input(node,"displayName","שם תצוגה",{min:2,max:60});
      node.append(element("small","השם יישמר כשם התצוגה בחשבון ויופיע ליד ההודעות. אין להזין כתובת דוא״ל."));
    } else node.append(element("small","הפרסום יופיע תחת שם התצוגה: "+forumAuthorName({name})));
    if(!topic)input(node,"title","כותרת הדיון",{min:3,max:120});
    input(node,"body",topic?"כתיבת תגובה":"תוכן הדיון",{max:MAX_BODY,multiline:true});
    const submit=element("button",topic?"פרסום תגובה":"פרסום הדיון","oz-forum-primary");
    submit.type="submit";node.append(submit);
    node.onsubmit=async event=>{
      event.preventDefault();
      const id=epoch;
      if(!valid(id,c)||pending)return;
      if(!navigator.onLine){status.textContent="אין חיבור לאינטרנט. הפרסום לא נשלח.";return}
      pending=true;permissions();
      const fields=new FormData(node);
      try{
        const content=forumContent({title:fields.get("title"),body:fields.get("body")},!topic);
        const chosen=String(fields.get("displayName")||"").trim();
        if(!c.user.displayName && (chosen.length<2||chosen.length>60||/[@\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/u.test(chosen)))throw Error("בחרו שם תצוגה באורך 2 עד 60 תווים, ללא כתובת דוא״ל.");
        status.textContent="ממתין לאישור הפרסום…";
        if(!c.user.displayName)await c.authApi.updateProfile(c.user,{displayName:chosen});
        const token=await c.authApi.getIdTokenResult(c.user,!name);
        if(!valid(id,c)||!navigator.onLine)throw Error("הפרסום לא נשלח. בדקו את החיבור ונסו שוב.");
        if(token.claims.email_verified!==true)throw Error("יש לאמת את כתובת הדוא״ל לפני הפרסום.");
        const {fs,db}=c;
        const coll=topic?fs.collection(db,TOPICS,topic.id,"replies"):fs.collection(db,TOPICS);
        const record={...content,authorUid:c.user.uid,authorName:forumAuthorName(token.claims),createdAt:fs.serverTimestamp()};
        const posted=await fs.addDoc(coll,record);
        if(!valid(id,c))return;
        showThread(c,topic||{...record,id:posted.id,createdAt:null});
        status.textContent=topic?"התגובה פורסמה.":"הדיון פורסם.";
      } catch(error){
        if(valid(id,c))status.textContent=cleanError(error);
      } finally {
        pending=false;if(active)permissions();
      }
    };
    return node;
  }
  return {open};
}
