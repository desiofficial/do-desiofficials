/* DO CONSTELLATION — build and share a board from real live catalogue products. */
(() => {
  "use strict";
  const grid=document.getElementById("productGrid");
  const root=document.getElementById("do-constellation");
  if(!grid||!root)return;
  const slots=root.querySelector("#doConstellationSlots");
  const count=root.querySelector("#doConstellationCount");
  const hint=root.querySelector("#doConstellationHint");
  const share=root.querySelector("#doConstellationShare");
  const clear=root.querySelector("#doConstellationClear");
  const selected=[];
  const clean=s=>String(s||"").replace(/\s+/g," ").trim();
  const products=()=>[...grid.querySelectorAll(".card")];
  function details(card){
    const code=clean(card.querySelector(".code")?.textContent);
    const name=clean(card.querySelector(".meta h3")?.textContent)||clean(card.getAttribute("aria-label"));
    const image=card.querySelector(".ph img");
    const price=clean(card.querySelector(".price")?.textContent);
    return {code,name,image:image?.currentSrc||image?.src||"",price};
  }
  function key(item){return item.code||item.name}
  function render(){
    slots.replaceChildren();
    for(let i=0;i<3;i++){
      const item=selected[i];
      if(!item){
        const empty=document.createElement("div");empty.className="do-constellation-empty";
        empty.innerHTML=String(i+1).padStart(2,"0")+'<br><span>CHOOSE A PIECE</span>';slots.append(empty);continue;
      }
      const card=document.createElement("div");card.className="do-constellation-piece";
      if(item.image){const img=document.createElement("img");img.src=item.image;img.alt=item.name;img.loading="lazy";card.append(img)}
      const label=document.createElement("div"),name=document.createElement("strong"),code=document.createElement("small");
      name.textContent=item.name;code.textContent=item.code||"DO / COLLECTION";label.append(name,code);card.append(label);slots.append(card);
    }
    count.textContent=String(selected.length).padStart(2,"0")+" / 03";
    hint.textContent=selected.length===3?"Your signal is ready. Share the board or clear it and create another.":(3-selected.length)+" more piece"+(3-selected.length===1?"":"s")+" to complete your signal.";
    share.disabled=selected.length===0;
    products().forEach(card=>{
      const item=details(card),button=card.querySelector(".do-signal-add");
      if(!button)return;
      const active=selected.some(x=>key(x)===key(item));
      button.setAttribute("aria-pressed",String(active));
      button.textContent=active?"✓ IN YOUR SIGNAL":"＋ ADD TO SIGNAL";
    });
  }
  function add(card){
    const item=details(card),id=key(item),at=selected.findIndex(x=>key(x)===id);
    if(at>=0)selected.splice(at,1);
    else if(selected.length<3)selected.push(item);
    else {hint.textContent="Your signal is full. Remove a piece before adding another.";return}
    render();
  }
  function decorate(){
    products().forEach(card=>{
      if(card.nextElementSibling?.classList.contains("do-signal-add"))return;
      const button=document.createElement("button");button.type="button";button.className="do-signal-add";button.textContent="＋ ADD TO SIGNAL";
      button.addEventListener("click",event=>{event.stopPropagation();add(card)});
      card.insertAdjacentElement("afterend",button);
    });
    render();
  }
  function restore(){
    const params=new URLSearchParams(location.search),codes=(params.get("do-signal")||"").split("|").filter(Boolean).slice(0,3);
    if(!codes.length)return;
    const found=codes.map(code=>products().find(card=>details(card).code===code)).filter(Boolean);
    found.forEach(card=>{const item=details(card);if(!selected.some(x=>key(x)===key(item)))selected.push(item)});
    render();
  }
  async function shareBoard(){
    const url=new URL(location.href);url.hash="do-constellation";
    url.searchParams.set("do-signal",selected.map(x=>x.code).filter(Boolean).join("|"));
    const message="My DO Constellation — "+selected.map(x=>x.name).join(" / ")+"\n"+url.toString();
    try{
      if(navigator.share)await navigator.share({title:"My DO Constellation",text:message,url:url.toString()});
      else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(message);hint.textContent="Your signal link has been copied. Share it anywhere."}
      else {const field=document.createElement("textarea");field.value=message;field.setAttribute("readonly","");field.style.position="fixed";field.style.opacity="0";document.body.append(field);field.select();const ok=document.execCommand("copy");field.remove();hint.textContent=ok?"Your signal link has been copied.":"Copy is unavailable in this browser."}
    }catch(error){if(error?.name!=="AbortError")hint.textContent="Sharing is unavailable right now. Your board is still here."}
  }
  clear.addEventListener("click",()=>{selected.splice(0);render()});
  share.addEventListener("click",shareBoard);
  decorate();
  restore();
  if("MutationObserver"in window)new MutationObserver(()=>{decorate();restore()}).observe(grid,{childList:true});
  document.addEventListener("do:products-updated",()=>{decorate();restore()});
})();
