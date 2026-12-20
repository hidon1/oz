// Sefaria gets only prewritten Torah topics or canonical refs, never a raw question or private file data.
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
 try{
  const url=new URL(v.versionSource);
  if((url.protocol==="https:"||url.protocol==="http:")&&url.hostname==="he.wikisource.org"&&!url.port&&!url.username&&!url.password&&url.pathname.startsWith("/wiki/")){
   url.protocol="https:";return url.href
  }
 }catch{}
 return "";
}
export function publicSourceFromPayload(ref,data,query) {
 if(!data||data.error||typeof data.heRef!=="string"||!data.heRef.trim()||typeof data.ref!=="string")return null;
 // Reject API fallback to a location other than the requested canonical ref.
 const expected=ref.book+" "+ref.section.replace(/\./g,":");
 if(data.ref!==expected||!Array.isArray(data.sections)||data.sections.map(String).join(".")!==ref.section)return null;
 const out={kind:"public",name:data.heRef.slice(0,140),slug:slugFor(ref.book,ref.section),category:ref.category,excerpt:"",version:"",license:""};
 const valid=v=>v?.language==="he"&&(v.actualLanguage===undefined||v.actualLanguage==="he")&&(isPD(v)||wikiSource(v))&&strings(v.text).some(s=>s.trim()&&!/[<>]/.test(s));
 const version=Array.isArray(data.versions)?data.versions.find(valid):null;
 if(!version)return out;
 const ts=terms(query);
 const ranked=strings(version.text).filter(s=>s.trim()&&!/[<>]/.test(s)).map((text,i)=>({text,score:score(text,ts),i})).sort((a,b)=>b.score-a.score||a.i-b.i);
 if(!ranked[0]||(ref.searchHit&&ranked[0].score===0))return out;
 return {...out,excerpt:clip(ranked[0].text,ts),version:String(version.versionTitle||"").slice(0,140),license:String(version.license||"").slice(0,35),attribution:wikiSource(version)};
}
// Only these prewritten topic phrases may leave the browser in keyword lookup.
const PUBLIC_TOPICS=[
 ["עציץ נקוב",["עציץ נקוב","עציץ שאינו נקוב","עציצים נקובים"]],
 ["כבתה זקוק לה",["כבתה זקוק לה","כבתה אין זקוק לה"]],
 ["נר חנוכה",["נר חנוכה","נרות חנוכה","הדלקת חנוכה","שימוש לאורה","פרסומי ניסא","חנוכה"]],
 ["שנים אוחזין",["שנים אוחזין","שניים אוחזים"]],
 ["יאוש שלא מדעת",["יאוש שלא מדעת","ייאוש שלא מדעת"]],
 ["אבידה",["השבת אבידה","השבת אבדה","השבת אבדות"]],
 ["מצוות צריכות כוונה",["מצוות צריכות כוונה","מצות צריכות כוונה"]],
 ["מצוה הבאה בעבירה",["מצוה הבאה בעבירה","מצווה הבאה בעבירה"]],
 ["עדות שבטלה מקצתה",["עדות שבטלה מקצתה","עדות שבטלה"]],
 ["שור שנגח",["שור שנגח","שור תם ומועד"]],
 ["מיגו",["מיגו","מה לי לשקר"]],
 ["חזקה",["חזקת שלש שנים","חזקת שלוש שנים","חזקת ממון","חזקה"]],
 ["ברי ושמא",["ברי ושמא","ברי עדיף"]],
 ["ספק ספיקא",["ספק ספיקא","ספק ספקא"]],
 ["דבר שיש לו מתירין",["דבר שיש לו מתירין","דבר שיש לו מתירים"]],
 ["ביטול בשישים",["ביטול בשישים","ביטול בששים","בטל בשישים","בטל בששים"]],
 ["בשר בחלב",["בשר בחלב","המתנה אחרי בשר"]],
 ["טעם כעיקר",["טעם כעיקר","נותן טעם לפגם"]],
 ["כלי שני",["כלי שני","כלי ראשון","עירוי מכלי ראשון"]],
 ["בישול בשבת",["בישול בשבת","בישול אחר בישול","אין בישול אחר בישול"]],
 ["מוקצה",["מוקצה","כלי שמלאכתו לאיסור"]],
 ["פיקוח נפש",["פיקוח נפש","פקוח נפש","ספק נפשות"]],
 ["פסיק רישא",["פסיק רישא","דבר שאינו מתכוון","דבר שאינו מתכוין"]],
 ["מלאכה שאינה צריכה לגופה",["מלאכה שאינה צריכה לגופה","מלאכה שאין צריכה לגופה"]],
 ["שבות דשבות",["שבות דשבות","אמירה לנכרי","אמירה לגוי"]],
 ["גרמא",["גרמא","גרמי"]],
 ["עירוב",["עירוב חצרות","עירוב תבשילין","עירוב תחומין","עירוב"]],
 ["הוצאה מרשות לרשות",["הוצאה מרשות לרשות","רשות הרבים","רשות היחיד","כרמלית"]],
 ["הבדלה",["הבדלה","בשמים בהבדלה"]],
 ["קידוש במקום סעודה",["קידוש במקום סעודה","אין קידוש אלא במקום סעודה"]],
 ["תוספת שבת",["תוספת שבת","בין השמשות","זמן רבנו תם"]],
 ["קריאת שמע",["קריאת שמע","קבלת עול מלכות שמים"]],
 ["תפילת תשלומין",["תפילת תשלומין","תשלומין לתפילה"]],
 ["ברכת המזון",["ברכת המזון","זימון"]],
 ["ברכת הנהנין",["ברכת הנהנין","ברכות הנהנין","ברכה על לחם"]],
 ["ברכת התורה",["ברכת התורה","ברכות התורה"]],
 ["תפילין",["תפילין","תפילין דרבנו תם"]],
 ["ציצית",["ציצית","תכלת"]],
 ["מזוזה",["מזוזה","מזוזות"]],
 ["נטילת ידים",["נטילת ידים","נטילת ידיים"]],
 ["צדקה",["מצוות צדקה","מצות צדקה","צדקה"]],
 ["מעשר כספים",["מעשר כספים","מעשרות כספים"]],
 ["לשון הרע",["לשון הרע","רכילות"]],
 ["ריבית",["איסור ריבית","היתר עסקה","ריבית"]],
 ["ריבית דרבנן",["ריבית דרבנן","אבק ריבית"]],
 ["אונאה",["אונאה","אונאת דברים"]],
 ["קניין סודר",["קניין סודר","קנין סודר","חליפין"]],
 ["שלוחו של אדם כמותו",["שלוחו של אדם כמותו","שליחות לדבר עבירה"]],
 ["זכין לאדם שלא בפניו",["זכין לאדם שלא בפניו","זכין לאדם"]],
 ["אין אדם מקנה דבר שלא בא לעולם",["דבר שלא בא לעולם","אין אדם מקנה"]],
 ["פרוזבול",["פרוזבול","שמיטת כספים"]],
 ["גט",["כתיבת גט","גט על תנאי","גט"]],
 ["קידושין",["קידושין","קידושי כסף"]],
 ["ייבום וחליצה",["ייבום וחליצה","יבום","ייבום","חליצה"]],
 ["נדר",["התרת נדרים","נדרים","שבועת ביטוי","נדר"]],
 ["שומר חינם",["שומר חינם","שומר חנם"]],
 ["שומר שכר",["שומר שכר","שואל ושוכר"]],
 ["דיני שומרים",["דיני שומרים","ארבעה שומרים"]],
 ["תשלומי כפל",["תשלומי כפל","ארבעה וחמישה"]],
 ["בר מצרא",["בר מצרא","דינא דבר מצרא"]],
 ["היזק ראייה",["היזק ראייה","היזק ראיה"]],
 ["נר שבת",["נר שבת","נרות שבת"]],
 ["אכילת מצה",["אכילת מצה","מצוות מצה","מצה בליל הסדר"]],
 ["סיפור יציאת מצרים",["סיפור יציאת מצרים","יציאת מצרים","פסח"]],
 ["ביעור חמץ",["ביעור חמץ","בדיקת חמץ","ביטול חמץ"]],
 ["חמץ שעבר עליו הפסח",["חמץ שעבר עליו הפסח"]],
 ["קרבן פסח",["קרבן פסח","קורבן פסח","פסח שני"]],
 ["ספירת העומר",["ספירת העומר","ספירת עומר"]],
 ["סוכה",["סוכה","דופן עקומה","צילתה מרובה מחמתה"]],
 ["ארבעה מינים",["ארבעה מינים","ארבעת המינים","לולב ואתרוג"]],
 ["שמחת יום טוב",["שמחת יום טוב","שמחת החג"]],
 ["יום הכיפורים",["יום הכיפורים","יום כיפור","תענית יום כיפור"]],
 ["תקיעת שופר",["תקיעת שופר","תקיעות שופר"]],
 ["ראש השנה",["ראש השנה","מלכויות זכרונות ושופרות"]],
 ["קריאת מגילה",["קריאת מגילה","מקרא מגילה","שמיעת מגילה"]],
 ["משלוח מנות",["משלוח מנות","מתנות לאביונים","סעודת פורים"]],
 ["ברית מילה",["ברית מילה","מילה בשבת","מצוות מילה"]],
 ["פדיון הבן",["פדיון הבן"]],
 ["כיבוד אב ואם",["כיבוד אב ואם","כבוד אב ואם","כיבוד הורים"]],
 ["תלמוד תורה",["תלמוד תורה","לימוד תורה","מצוות תלמוד תורה"]],
 ["לימוד תורה לשמה",["תורה לשמה","לימוד לשמה"]],
 ["ברכות השחר",["ברכות השחר"]],
 ["קריאת התורה",["קריאת התורה","עלייה לתורה"]],
 ["וידוי ותשובה",["מצות תשובה","מצוות תשובה","וידוי ותשובה","תשובה מאהבה"]],
 ["טבילת כלים",["טבילת כלים","טבילה לכלים"]],
 ["טהרת המשפחה",["טהרת המשפחה","שבעה נקיים","הפסק טהרה"]],
 ["מקווה",["מקווה","מקוה"]],
 ["שמיטה",["שנת שמיטה","שמיטת קרקעות","שמיטה","פירות שביעית"]],
 ["תרומות ומעשרות",["תרומות ומעשרות","תרומה גדולה","מעשר ראשון","מעשר שני"]],
 ["ערלה",["איסור ערלה","דיני ערלה","ערלה"]],
 ["כלאיים",["כלאיים","כלאים","כלאי הכרם"]],
 ["הפרשת חלה",["הפרשת חלה","מצוות חלה"]],
 ["מצוות התלויות בארץ",["מצוות התלויות בארץ","מצות התלויות בארץ"]]
];
const TOPIC_KEYS=new Set(PUBLIC_TOPICS.map(t=>t[0]));
const TOPIC_ALIASES=PUBLIC_TOPICS.flatMap(([topic,aliases])=>aliases.map(alias=>[topic,plain(alias)])).sort((a,b)=>b[1].length-a[1].length);
const PRIVATE_QUERY=/(?:@|https?:|טלפון|כתובת|אימייל|דוא[״"']?ל|מייל|תעודת זהות|מספר חשבון|מספר אשראי|שם מלא|(?:אבא|אמא|אחי|אחותי|אחות|הילד|הבן|הבת|אשתי|התינוק|הבית|השם|הטלפון|החשבון|הלקוחות|החבורה|החבורות|הטיוטה|המסמך|הספרי[יה]ה?|הקבצים|הקובץ)\s+שלי|אשתי|בעלי|העליתי|צירפתי|\.(?:docx?|pdf|mp3|png|jpg)(?:\s|$)|[\d]{5,})/iu;
export function publicLookupOptOut(question) {
 const q=plain(question);
 return /(?:בלי|ללא)\s+(?:חיפוש\s+)?(?:ב?אינטרנט|ב?רשת|ב?ספריא|מקורות חיצוניים|מאגר ציבורי)|(?:אל|לא)\s+(?:ת?חפש(?:י)?|לחפש|ת?בדוק|לבדוק|ת?שתמש|להשתמש)\s+[^.!?]{0,32}(?:אינטרנט|ברשת|בספריא|מקורות חיצוניים|מאגר ציבורי)/u.test(q);
}
export function vettedPublicTopic(question,previousTopic) {
 const q=plain(question).slice(0,1500);
 if(!q||PRIVATE_QUERY.test(question)||publicLookupOptOut(question))return "";
 for(const [topic,alias] of TOPIC_ALIASES)if(new RegExp(boundary+"(?:ו?[בלכמשה]?)"+alias+tail,"u").test(q))return topic;
 if(TOPIC_KEYS.has(previousTopic)&&q.length<=50&&/^(?:ומה|ו)?\s*(?:תביא(?:ו|י)?|תן|תני|אפשר|יש|מה עם|עוד|תוסיף|הבא|חפש)?\s*(?:לי\s+)?(?:גם\s+)?(?:אומרים\s+|כתבו\s+)?(?:מקורות\s+(?:מן\s+|מ)?|מ)?(?:ב?גמרא|ב?תלמוד|ה?ראשונים|ה?אחרונים|מפרשים|מקורות)(?:\s+ואחרונים)?[?!. ]*$/u.test(q))return previousTopic;
 return "";
}
// Explicitly supplied Hebrew keywords may be searched beyond the built-in topic list.
export function explicitPublicTopic(question){
 const raw=String(question??"").trim();
 if(raw.length>110||PRIVATE_QUERY.test(raw)||/\b(?:pdf|docx?)\b/i.test(raw)||publicLookupOptOut(raw))return "";
 const match=plain(raw).match(/^(?:חפש(?:י)?(?: לי)?|תחפש(?:י)?|חיפוש)\s+(?:בספריא|במאגר הציבורי)\s*:\s*([א-ת]{2,18}(?:\s+[א-ת]{1,18}){0,4})[.!?]?$/u);
 const value=match?.[1]||"";
 if(!value||value.length>62||/\b(?:[a-z]|[0-9])\b/i.test(value)||/(?:^|\s)(?:שלי|שלנו|שלה|שלו|האישי|פרטי|משפחה|מר|גברת)(?:\s|$)/u.test(value))return "";
 return value;
}
const FILTERS={
 talmud:["Talmud/Bavli"],
 yerushalmi:["Talmud/Yerushalmi"],
 rishonim:["Talmud Commentary/Rishonim on Talmud","Halakhah/Rishonim","Tanakh/Commentary/Rishonim on Tanakh"],
 acharonim:["Talmud Commentary/Acharonim on Talmud","Halakhah/Acharonim","Halakhah/Shulchan Arukh","Tanakh/Commentary/Acharonim on Tanakh"]
};
function wantedLayers(question){
 const q=plain(question);
 return [
  /ירושלמי/u.test(q)?"yerushalmi":/(?:גמרא|תלמוד|בבלי)/u.test(q)?"talmud":"",
  /ראשונים/u.test(q)?"rishonim":"",
  /אחרונים/u.test(q)?"acharonim":""
 ].filter(Boolean);
}
const SEARCH_PATH="/api/search-wrapper";
const EDITION={tanakh:"Tanach with Text Only",talmud:"Wikisource Talmud Bavli",rishonim:"Vilna Edition"};
const selectedRishonim=Object.values(SELECTED_RISHONIM);
function recognizedCategory(book,hints=[]){
 const detail=hints.join("/");
 if(Object.values(TANAKH).includes(book))return "tanakh";
 if(Object.values(BAVLI).includes(book))return "talmud";
 if(/^Jerusalem Talmud /u.test(book))return "yerushalmi";
 if(/(?:^|\/)Acharonim(?: on [^/]+)?(?:$|\/)/i.test(detail)||/^(?:Shulchan Arukh|Mishnah Berurah|Arukh HaShulchan|Magen Avraham|Pri Megadim|Ketzot HaChoshen|Netivot HaMishpat|Penei Yehoshua|Maharsha|Maharam Shif|Beur HaGra|Chafetz Chaim)(?:$|[ ,])/u.test(book))return "acharonim";
 if(/(?:^|\/)Rishonim(?: on [^/]+)?(?:$|\/)/i.test(detail)||/^(?:Rashi on|Tosafot on|Rashba on|Ritva on|Ramban on|Rashbam on|Rabbeinu Chananel on|Ran on|Rif |Rosh on|Mishneh Torah,|Ohr Zarua|Sefer HaChinukh|Meiri on)(?:$|[A-Za-z ,])/u.test(book))return "rishonim";
 if(/^Mishnah /u.test(book))return "mishnah";
 return "public";
}
export function searchResultReference(value,meta={}){
 if(typeof value!=="string"||value.length>150)return null;
 const found=value.match(/^([A-Z][A-Za-z0-9 ,.'()-]{1,95}) (\d{1,3}(?:[ab])?(?::\d{1,3}){0,4})$/u);
 if(!found||!found[2].split(/[:ab]/u).filter(Boolean).every(n=>+n>0))return null;
 const book=found[1],section=found[2].replace(/:/g,".");
 const hints=Array.isArray(meta.categories)?meta.categories.filter(x=>typeof x==="string").slice(0,15):[];
 if(typeof meta.path==="string")hints.push(meta.path.slice(0,300));
 return {book,section,category:recognizedCategory(book,hints),searchHit:true};
}
function officialLinkSlug(ref) {
 return ref.book.replace(/\s+/g,"_")+"."+ref.section;
}
async function readJson(url,init,fetcher,ms){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),ms);
 try{
  const r=await fetcher(url,{credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",...init,signal:ctrl.signal});
  if(!r.ok)throw Error("מקור לא זמין");
  return await r.json();
 }finally{clearTimeout(timer)}
}
async function topicHitRefs(topic,layer,fetcher){
 const body={query:topic,type:"text",size:12,slop:3,field:"naive_lemmatizer",source_proj:["ref","heRef","categories","path"]};
 if(FILTERS[layer])body.filters=FILTERS[layer];
 const res=await readJson(BASE+SEARCH_PATH,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)},fetcher,4500);
 const hits=res?.hits?.hits;
 if(!Array.isArray(hits))throw Error("לא התקבל אינדקס מקורות");
 const refs=hits.slice(0,12).map(hit=>searchResultReference(hit?._source?.ref,hit?._source)).filter(Boolean);
 if(layer)return refs.filter(r=>r.category===layer);
 return refs;
}
function rankTopicHits(groups,preferences){
 const uniq=[...new Map(groups.flat().map(r=>[officialLinkSlug(r),r])).values()];
 if(preferences.length)return [...preferences.map(tag=>uniq.find(r=>r.category===tag)).filter(Boolean),...uniq].filter((item,index,all)=>all.indexOf(item)===index).slice(0,4);
 const top=[];
 for(const tag of ["talmud","rishonim","acharonim","tanakh","yerushalmi","mishnah"]){
  const ref=uniq.find(r=>r.category===tag);
  if(ref)top.push(ref);
 }
 for(const ref of uniq)if(!top.includes(ref))top.push(ref);
 return top.slice(0,4);
}
async function exactPublicRef(ref,query,fetcher){
 const url=new URL(BASE+"/api/v3/texts/"+encodeURIComponent(officialLinkSlug(ref)));
 const edition=ref.category==="rishonim"&&!selectedRishonim.includes(ref.book)?"":EDITION[ref.category];
 url.searchParams.set("version","hebrew"+(edition?"|"+edition:""));
 url.searchParams.set("fill_in_missing_segments","0");
 url.searchParams.set("return_format","text_only");
 let raw;
 try{raw=await readJson(url.href,{},fetcher,4800)}catch(error){throw error}
 return publicSourceFromPayload(ref,raw,query);
}
export async function publicEvidence(question,fetcher=fetch,{enabled=true,previousTopic=""}={}) {
 if(!enabled||publicLookupOptOut(question)||PRIVATE_QUERY.test(question))return {sources:[],checked:false,unavailable:false,topic:"",disabled:true};
 const topic=explicitPublicTopic(question)||vettedPublicTopic(question,previousTopic);
 const exact=refsForQuestion(question), layers=wantedLayers(question);
 const precise=Promise.allSettled(exact.map(ref=>exactPublicRef(ref,question,fetcher)));
 let pointers=[],networkFailure=false;
 if(topic){
  const groups=await Promise.allSettled((layers.length?layers:["all","talmud"]).map(layer=>topicHitRefs(topic,layer,fetcher)));
  networkFailure=groups.some(g=>g.status==="rejected");
  const discovered=rankTopicHits(groups.flatMap(g=>g.status==="fulfilled"?[g.value]:[]),layers);
  const already=new Set(exact.map(officialLinkSlug));
  pointers=discovered.filter(r=>!already.has(officialLinkSlug(r))).slice(0,Math.max(0,4-exact.length));
 }
 const evaluated=await Promise.all([precise,Promise.allSettled(pointers.map(ref=>exactPublicRef(ref,topic,fetcher)))]);
 const results=evaluated.flat();
 return {sources:results.flatMap(r=>r.status==="fulfilled"&&r.value?[r.value]:[]),checked:!!(exact.length||topic),
  unavailable:networkFailure||results.some(r=>r.status==="rejected"),topic};
}
export function verifiedHref(slug) {
 if(typeof slug!=="string"||slug.length>150||!/^[-A-Za-z0-9_,'().]+$/u.test(slug))return "";
 const parts=slug.match(/^(.+?)\.(\d{1,3}(?:[ab])?(?:\.\d{1,3}){0,4})$/u);
 if(!parts)return "";
 const book=parts[1].replace(/_/g," ");
 const ref=searchResultReference(book+" "+parts[2].replace(/\./g,":"));
 return ref&&officialLinkSlug(ref)===slug?BASE+"/"+encodeURIComponent(slug):"";
}
