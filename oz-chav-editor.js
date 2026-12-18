(() => {
  "use strict";
  const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
  const unescapeMarkup=s=>s.replace(/\\([\\*#.])/g,"$1");
  const escapeMarkup=s=>s.replace(/\\/g,"\\\\").replace(/\*/g,"\\*").replace(/^#(?=#? )/,"\\#").replace(/^(\d+)\.(?= )/,"$1\\.");
  function inline(target,text) {
    const tokens=text.match(/\\[\\*#.]|\*\*(?:\\.|[^*\\])+\*\*|[^\\*]+|./gu)||[];
    for(const token of tokens){
      if(token.startsWith("**")&&token.endsWith("**")&&token.length>4)target.append(make("strong",null,unescapeMarkup(token.slice(2,-2))));
      else target.append(document.createTextNode(unescapeMarkup(token)));
    }
  }
  function renderInto(target,text) {
    let list=null;
    target.replaceChildren();
    for(const line of String(text??"").replace(/\r\n?/g,"\n").split("\n")){
      const item=line.match(/^(\d+)\. (.*)$/);
      if(item){
        if(!list){list=make("ol");const n=Number(item[1]);if(n>0&&n<100000)list.start=n;target.append(list)}
        const li=make("li");inline(li,item[2]);if(!li.childNodes.length)li.append(make("br"));list.append(li);continue;
      }
      list=null;
      const match=line.match(/^(#{1,2}) (.*)$/), p=make(match?(match[1]==="#"?"h1":"h2"):"p");
      inline(p,match?match[2]:line);if(!p.childNodes.length)p.append(make("br"));target.append(p);
    }
  }
  const block=/^(P|DIV|H[1-6]|LI|OL|UL)$/;
  function toText(area){
    const lines=[];
    const walk=(node)=>{
      if(node.nodeType===3)return escapeMarkup(node.textContent.replace(/\u00a0/g," "));
      if(node.nodeType!==1)return "";
      if(node.tagName==="BR")return "\n";
      const part=[...node.childNodes].map(walk).join("");
      if((node.tagName==="STRONG"||node.tagName==="B"||/^(bold|[6-9]00)$/.test(node.style.fontWeight))&&part.trim()){
        return part.split("\n").map(p=>p.replace(/^(\s*)(\S(?:.*\S)?)(\s*)$/u,"$1**$2**$3")).join("\n");
      }
      return part;
    };
    const add=(node,prefix="")=>{
      const text=walk(node).replace(/\n$/,"");
      if(prefix)lines.push(prefix+text.replace(/\n/g," "));
      else lines.push(...text.split("\n"));
    };
    const visit=(parent)=>{
      let pending="";
      const flush=()=>{if(pending){lines.push(...pending.replace(/\n$/,"").split("\n"));pending=""}};
      for(const node of parent.childNodes){
        if(node.nodeType!==1||!block.test(node.tagName)){pending+=walk(node);continue}
        flush();
        if(node.tagName==="OL"||node.tagName==="UL"){
          let number=Number(node.start)||1;
          for(const li of node.children)if(li.tagName==="LI")add(li,number+++". ");
        }else if(node.tagName==="H1")add(node,"# ");
        else if(node.tagName==="H2")add(node,"## ");
        else if(/^(DIV|P)$/.test(node.tagName)&&[...node.children].some(el=>block.test(el.tagName)))visit(node);
        else add(node);
      }
      flush();
    };
    visit(area);
    return lines.join("\n");
  }
  function build({name,body,onSave,onFind}){
    const wrap=make("div","oz-chav-editor"), title=make("input","oz-chav-title"), tools=make("div","oz-chav-tools"), primary=make("div","oz-chav-primary");
    title.type="text";title.maxLength=240;title.placeholder="שם החבורה";title.value=name;title.setAttribute("aria-label","שם החבורה");
    tools.setAttribute("role","group");tools.setAttribute("aria-label","סרגל עריכה");
    const area=make("div","oz-chav-writing chav-preview single");area.contentEditable="true";area.dir="rtl";area.dataset.paper="A4";area.setAttribute("role","textbox");area.setAttribute("aria-label","גוף החבורה");area.setAttribute("aria-multiline","true");area.setAttribute("data-placeholder","כאן כותבים את החבורה…");
    renderInto(area,body);
    let selection=null;
    function remember(){
      const s=window.getSelection();if(!s?.rangeCount)return;
      const r=s.getRangeAt(0);if(area.contains(r.startContainer)&&area.contains(r.endContainer))selection=r.cloneRange();
    }
    function restore(){
      const saved=selection;
      area.focus({preventScroll:true});
      const s=window.getSelection();
      if(saved&&area.contains(saved.startContainer)&&area.contains(saved.endContainer)){s.removeAllRanges();s.addRange(saved)}
      else if(!s.rangeCount||!area.contains(s.anchorNode)){const r=document.createRange();r.selectNodeContents(area);r.collapse(false);s.removeAllRanges();s.addRange(r)}
    }
    for(const event of ["focus","beforeinput","input","pointerup","keyup","focusout","selectstart"])area.addEventListener(event,remember);
    tools.addEventListener("pointerdown",remember,true);
    const choice=(label,options)=>{
      const select=make("select");select.setAttribute("aria-label",label);
      for(const [value,caption] of options){const opt=make("option",null,caption);opt.value=value;select.append(opt)}
      return select;
    };
    const style=choice("סגנון פסקה",[["p","טקסט רגיל"],["h1","כותרת ראשית"],["h2","כותרת משנה"]]);
    const bold=make("button","oz-chav-bold","ב");bold.type="button";bold.title="הדגשה";bold.setAttribute("aria-label","הדגשה");bold.setAttribute("aria-pressed","false");
    const list=make("button",null,"מספור");list.type="button";list.setAttribute("aria-label","רשימה ממוספרת");list.setAttribute("aria-pressed","false");
    const find=make("button","oz-chav-find-button","חיפוש");find.type="button";find.onclick=onFind;
    function sync(){
      const s=window.getSelection();if(!s||!area.contains(s.anchorNode))return;
      const el=s.anchorNode.nodeType===1?s.anchorNode:s.anchorNode.parentElement;
      style.value=el?.closest("h1")?"h1":el?.closest("h2")?"h2":"p";
      bold.setAttribute("aria-pressed",String(document.queryCommandState("bold")&&style.value==="p"));
      list.setAttribute("aria-pressed",String(!!el?.closest("ol")));
      remember();
    }
    for(const event of ["pointerup","keyup","input","focus"])area.addEventListener(event,sync);
    function command(key,value){restore();document.execCommand(key,false,value);sync()}
    style.onchange=()=>{const tag=style.value;command("formatBlock",tag)};
    bold.onclick=()=>command("bold");
    list.onclick=()=>command("insertOrderedList");
    for(const b of [bold,list])b.addEventListener("mousedown",e=>e.preventDefault());
    area.addEventListener("paste",e=>{e.preventDefault();const text=e.clipboardData?.getData("text/plain");if(text)document.execCommand("insertText",false,text)});
    area.addEventListener("drop",e=>e.preventDefault());
    area.addEventListener("dragover",e=>e.preventDefault());
    area.addEventListener("keydown",e=>{
      if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){
        const s=window.getSelection();const node=s?.anchorNode;const h=(node?.nodeType===1?node:node?.parentElement)?.closest("h1,h2");
        if(h&&s.isCollapsed){const end=document.createRange();end.selectNodeContents(h);end.setStart(node,s.anchorOffset);if(!end.toString()){
          e.preventDefault();document.execCommand("insertParagraph");document.execCommand("formatBlock",false,"p");sync();
        }}
      }
    });
    primary.append(style,bold,list,find);
    const layout=make("details","oz-chav-layout"), summary=make("summary",null,"עימוד והדפסה"), settings=make("div","oz-chav-settings");
    const columns=choice("מספר עמודות בהדפסה",[["1","עמודה אחת"],["2","שתי עמודות"]]);columns.onchange=()=>area.style.setProperty("--print-columns",columns.value);
    const paper=choice("גודל דף",[["A4","A4"],["A5","A5"],["letter","Letter"]]);paper.onchange=()=>area.dataset.paper=paper.value;
    const font=choice("גודל כתב",[["16","כתב רגיל"],["14","כתב קטן"],["18","כתב גדול"],["20","כתב גדול מאוד"]]);font.onchange=()=>area.style.fontSize=font.value+"px";
    const align=choice("יישור טקסט",[["right","יישור לימין"],["justify","יישור לשני הצדדים"],["center","מרכוז"]]);align.onchange=()=>area.style.textAlign=align.value;
    const print=make("button",null,"הדפסה / PDF");print.type="button";print.onclick=()=>{
      const pageRule=make("style");pageRule.textContent="@page{size:"+({A4:"A4",A5:"A5",letter:"letter"}[paper.value]||"A4")+"}";
      document.head.append(pageRule);window.addEventListener("afterprint",()=>pageRule.remove(),{once:true});window.print();
    };
    settings.append(columns,paper,font,align,print);layout.append(summary,settings);
    tools.append(primary,layout);
    const header=make("div","oz-chav-header"), save=make("button","oz-chav-save","שמירת חבורה");save.type="button";
    save.onclick=async()=>{const value=title.value.trim();if(!value){title.focus();onSave("",null);return}save.disabled=true;try{await onSave(value,toText(area))}finally{save.disabled=false}};
    header.append(title,save);wrap.append(header,tools,area);
    function placeholder(){area.classList.toggle("oz-chav-is-empty",!area.textContent.trim())}
    area.addEventListener("input",placeholder);placeholder();
    return wrap;
  }
  window.ozChavEditor={renderInto,build};
})();
