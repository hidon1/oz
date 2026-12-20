// Sefaria gets only allowlisted canonical refs, never a raw question or private file data.
const BASE="https://www.sefaria.org";
const TANAKH={"בראשית":"Genesis","שמות":"Exodus","ויקרא":"Leviticus","במדבר":"Numbers","דברים":"Deuteronomy","יהושע":"Joshua","שופטים":"Judges","שמואל א":"I Samuel","שמואל ב":"II Samuel","מלכים א":"I Kings","מלכים ב":"II Kings","ישעיה":"Isaiah","ישעיהו":"Isaiah","ירמיה":"Jeremiah","ירמיהו":"Jeremiah","יחזקאל":"Ezekiel","הושע":"Hosea","יואל":"Joel","עמוס":"Amos","עובדיה":"Obadiah","יונה":"Jonah","מיכה":"Micah","נחום":"Nahum","חבקוק":"Habakkuk","צפניה":"Zephaniah","חגי":"Haggai","זכריה":"Zechariah","מלאכי":"Malachi","תהילים":"Psalms","תהלים":"Psalms","משלי":"Proverbs","איוב":"Job","שיר השירים":"Song of Songs","רות":"Ruth","איכה":"Lamentations","קהלת":"Ecclesiastes","אסתר":"Esther","דניאל":"Daniel","עזרא":"Ezra","נחמיה":"Nehemiah","דברי הימים א":"I Chronicles","דברי הימים ב":"II Chronicles"};
const BAVLI={"ברכות":"Berakhot","שבת":"Shabbat","עירובין":"Eruvin","פסחים":"Pesachim","יומא":"Yoma","סוכה":"Sukkah","ביצה":"Beitzah","ראש השנה":"Rosh Hashanah","תענית":"Taanit","מגילה":"Megillah","מועד קטן":"Moed Katan","חגיגה":"Chagigah","יבמות":"Yevamot","כתובות":"Ketubot","נדרים":"Nedarim","נזיר":"Nazir","סוטה":"Sotah","גיטין":"Gittin","קידושין":"Kiddushin","בבא קמא":"Bava Kamma","בבא מציעא":"Bava Metzia","בבא בתרא":"Bava Batra","סנהדרין":"Sanhedrin","מכות":"Makkot","שבועות":"Shevuot","עבודה זרה":"Avodah Zarah","הוריות":"Horayot","זבחים":"Zevachim","מנחות":"Menachot","חולין":"Chullin","בכורות":"Bekhorot","ערכין":"Arakhin","תמורה":"Temurah","כריתות":"Keritot","מעילה":"Meilah","תמיד":"Tamid","נידה":"Niddah","נדה":"Niddah"};
const SELECTED_RISHONIM={"רשי על שבת":"Rashi on Shabbat","רשי על ברכות":"Rashi on Berakhot"};
const STOP=new Set("של את אשר אלא לפי עם מה כי על זה איך יש מהו מהי האם תן תני תביא מקור מקורות איפה חפש תחפש הסבר תסביר הסברתי בנושא בשביל מצא אפשר הספריה בספריה בספרייה החבורה בחבורה חבורה בקבצים שלי שם מסמך קובץ תמצא תאתר חיפוש בבקשה תפתח".split(" "));
const knownTopics=[
 [/כבתה\s+(?:אין\s+)?זקוק\s+לה|אסור\s+להשתמש\s+לאורה|מותר\s+להשתמש\s+לאורה/u,"Shabbat","21b"],
 [/נר\s+חנוכה\s+(?:על\s+)?פתח\s+ביתו/u,"Shabbat","21b"]
];
const plain=s=>String(s??"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[״"'׳]/g,"").replace(/\s+/g," ").trim();
const letters="אבגדהוזחטיכלמנסעפצקרשת", values=[1,2,3,4,5,6,7,8,9,10,20,30,40,50,60,70,80,90,100,200,300,400];
const number=n=>/^\d{1,3}$/.test(n)?+n:[...n].reduce((total,c)=>total+(values[letters.indexOf(c)]||0),0);
const token="([0-9]{1,3}|[א-ת]{1,4})", boundary="(?:^|[^\\p{L}\\p{N}])",tail="(?=$|[^\\p{L}\\p{N}])";
const titlePattern=names=>names.sort((a,b)=>b.length-a.length).join("|");
const slugFor=(book,section)=>book.replace(/\s+/g,"_")+"."+section;
export function refsForQuestion(question){
 const q=plain(question).slice(0,1500), out=[];
 function extract(table,category,pattern,resolve){
  const re=new RegExp(boundary+"(?:ו?ב?)("+titlePattern(Object.keys(table))+")\\s+"+pattern+tail,"gu");
  for(const m of q.matchAll(re)){
   const section=resolve(m);
   if(section)out.push({book:table[m[1]],section,category});
  }
 }
 extract(SELECTED_RISHONIM,"rishonim","(?:דף\\s+)?"+token+"\\s+ע\\s*([אב])\\s*[:.]\\s*"+token,m=>{
  const n=number(m[2]),s=number(m[4]);return n>=2&&n<=180&&s>0&&s<=150?n+(m[3]==="א"?"a":"b")+"."+s:null;
 });
 extract(BAVLI,"talmud","(?:דף\\s+)?"+token+"\\s+ע\\s*([אב])",m=>{
  if(/רשי על\s*$/.test(q.slice(0,m.index+1)))return null;
  const n=number(m[2]);return n>=2&&n<=180?n+(m[3]==="א"?"a":"b"):null;
 });
 extract(TANAKH,"tanakh","(?:פרק\\s+)?"+token+"\\s*(?::|,?\\s*פסוק\\s+)\\s*"+token,m=>{
  const c=number(m[2]),v=number(m[3]);return c>0&&c<=176&&v>0&&v<=176?c+"."+v:null;
 });
 for(const [category,table,pattern] of [["rishonim",SELECTED_RISHONIM,"[1-9]\\d{0,2}[ab][:.][1-9]\\d{0,2}"],["tanakh",TANAKH,"[1-9]\\d{0,2}[:.][1-9]\\d{0,2}"],["talmud",BAVLI,"[1-9]\\d{0,2}[ab](?:[:.][1-9]\\d{0,2})?"]]){
  const names=new Map([...new Set(Object.values(table))].map(n=>[n.toLowerCase(),n]));
  const re=new RegExp(boundary+"("+titlePattern([...names.keys()])+")\\s*\\.?\\s*("+pattern+")"+tail,"gu");
  for(const m of q.matchAll(re)){
   if(category==="talmud"&&/rashi on\s*$/.test(q.slice(0,m.index+1)))continue;
   out.push({book:names.get(m[1]),section:m[2].replace(":", "."),category});
  }
 }
 if(!out.length)for(const [trigger,book,section] of knownTopics)if(trigger.test(q))out.push({book,section,category:"talmud"});
 return [...new Map(out.map(x=>[slugFor(x.book,x.section),x])).values()].slice(0,3);
}
const terms=q=>[...new Set(plain(q).match(/[\p{L}\p{N}]{3,40}/gu)||[])].filter(t=>!STOP.has(t)).slice(0,12);
const score=(text,ts)=>{const p=plain(text);return ts.reduce((n,t)=>n+Number(p.includes(t)),0)};
export function relevantPrivateExcerpt(body,query,explicit=false) {
 const src=String(body??"").slice(0,18000).trim(), ts=terms(query);
 const chunks=src.match(/[\s\S]{1,850}/gu)||[];
 const best=chunks.map((text,i)=>({text:text.trim(),score:score(text,ts),i})).sort((a,b)=>b.score-a.score||a.i-b.i)[0];
 return best?.text&&(explicit||(ts.length&&best.score>=Math.min(ts.length,2)))?best.text:"";
}
const strings=source=>typeof source==="string"?[source]:Array.isArray(source)?source.flatMap(strings):[];
const clip=(text,ts)=>{
 const words=[...text.matchAll(/\S+/gu)];
 if(!words.length)return "";
 let startWord=0;
 if(words.length>25){
  const word=words.findIndex(w=>ts.some(term=>plain(w[0]).includes(term)));
  if(word>=0)startWord=Math.max(0,Math.min(words.length-25,word-8));
 }
 const end=words[Math.min(startWord+24,words.length-1)];
 return text.slice(words[startWord].index,end.index+end[0].length).trim().slice(0,650);
};
const licenseType=v=>String(v?.license||"").trim().toLowerCase();
const isPD=v=>["public domain","pd","cc0"].includes(licenseType(v));
function wikiSource(v){
 if(v?.versionTitle!=="Wikisource Talmud Bavli"||licenseType(v)!=="cc-by-sa")return "";
 try{const url=new URL(v.versionSource);if(url.protocol==="https:"&&url.hostname==="he.wikisource.org"&&!url.username&&!url.password)return url.href}catch{}
 return "";
}
export function publicSourceFromPayload(ref,data,query) {
 if(!data||data.error||typeof data.heRef!=="string"||!data.heRef.trim()||typeof data.ref!=="string")return null;
 // Reject API fallback to a location other than the requested canonical ref.
 const expected=ref.book+" "+ref.section.replace(/\.(?=\d+$)/,":");
 if(data.ref!==expected||!Array.isArray(data.sections)||data.sections.map(String).join(".")!==ref.section)return null;
 const out={kind:"public",name:data.heRef.slice(0,140),slug:slugFor(ref.book,ref.section),category:ref.category,excerpt:"",version:"",license:""};
 const valid=v=>v?.language==="he"&&(v.actualLanguage===undefined||v.actualLanguage==="he")&&(isPD(v)||wikiSource(v))&&strings(v.text).some(s=>s.trim()&&!/[<>]/.test(s));
 const version=Array.isArray(data.versions)?data.versions.find(valid):null;
 if(!version)return out;
 const ts=terms(query);
 const ranked=strings(version.text).filter(s=>s.trim()&&!/[<>]/.test(s)).map((text,i)=>({text,score:score(text,ts),i})).sort((a,b)=>b.score-a.score||a.i-b.i);
 if(!ranked[0])return out;
 return {...out,excerpt:clip(ranked[0].text,ts),version:String(version.versionTitle||"").slice(0,140),license:String(version.license||"").slice(0,35),attribution:wikiSource(version)};
}
export async function publicEvidence(question,fetcher=fetch) {
 const refs=refsForQuestion(question);
 if(!refs.length)return {sources:[],checked:false,unavailable:false};
 const results=await Promise.allSettled(refs.map(async ref=>{
  const url=new URL(BASE+"/api/v3/texts/"+encodeURIComponent(slugFor(ref.book,ref.section)));
  const edition={tanakh:"Tanach with Text Only",talmud:"Wikisource Talmud Bavli",rishonim:"Vilna Edition"}[ref.category];
  url.searchParams.set("version","hebrew|"+edition);
  url.searchParams.set("fill_in_missing_segments","0");
  url.searchParams.set("return_format","text_only");
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),4200);
  try{
   const response=await fetcher(url.href,{credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",signal:ctrl.signal});
   if(!response.ok)throw Error("מקור לא זמין");
   return publicSourceFromPayload(ref,await response.json(),question);
  }finally{clearTimeout(timer)}
 }));
 return {sources:results.flatMap(r=>r.status==="fulfilled"&&r.value?[r.value]:[]),checked:true,unavailable:results.some(r=>r.status==="rejected")};
}
export function verifiedHref(slug) {
 if(typeof slug!=="string"||!/^[A-Z][A-Za-z_]{1,80}\.[1-9]\d{0,2}(?:(?:[ab](?:\.[1-9]\d{0,2})?)|(?:\.[1-9]\d{0,2}))$/.test(slug))return "";
 const [book,...rest]=slug.split(".");
 const allowed=Object.values(/[ab]/.test(rest[0])?{...BAVLI,...SELECTED_RISHONIM}:TANAKH);
 return allowed.some(name=>slugFor(name,rest.join("."))===slug)?BASE+"/"+slug:"";
}
