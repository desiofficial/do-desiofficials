/* DO DISCOVERY LAYER
   Client-side product discovery only. Uses the live product cards already rendered by the storefront.
   Wishlist is stored locally on the shopper's device. No checkout or payment behavior is changed. */
(() => {
  "use strict";
  const grid=document.getElementById("productGrid");
  const collection=document.getElementById("collection");
  if(!grid||!collection)return;

  const KEY="do-wishlist-v1";
  let wishlist=readWishlist();
  let activeCategory="ALL";
  let activeStyle="everyday";
  let searchTerm="";
  let sortMode="featured";
  let observer=null;

  const make=(tag,attrs={},...children)=>{
    const node=document.createElement(tag);
    Object.entries(attrs).forEach(([k,v])=>{
      if(k==="class")node.className=v;
      else if(k==="text")node.textContent=v;
      else node.setAttribute(k,String(v));
    });
    children.flat().forEach(child=>{if(child)node.append(child)});
    return node;
  };
  function readWishlist(){try{const v=JSON.parse(localStorage.getItem(KEY)||"[]");return Array.isArray(v)?v.filter(x=>x&&typeof x.key==="string"):[]}catch{return[]}}
  function saveWishlist(){try{localStorage.setItem(KEY,JSON.stringify(wishlist));return true}catch{return false}}
  function identity(card){return card.dataset.doKey||""}
  function titleOf(card){return card.querySelector(".meta h3")?.textContent?.trim()||"DO piece"}
  function codeOf(card){return card.querySelector(".meta .code")?.textContent?.trim()||""}
  function imageOf(card){return card.querySelector(".ph img")?.getAttribute("src")||""}
  function priceOf(card){const raw=card.querySelector(".price")?.textContent||"";const n=Number(raw.replace(/[^0-9.]/g,""));return Number.isFinite(n)?n:0}
  function cards(){return [...grid.querySelectorAll(".do-product-shell")]}
  function syncCount(){const n=document.getElementById("doWishlistCount");if(n)n.textContent=wishlist.length}
  function toast(message){const t=document.getElementById("toast");if(!t)return;t.textContent=message;t.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.classList.remove("show"),2200)}
  function itemFrom(card){return {key:identity(card),name:titleOf(card),code:codeOf(card),image:imageOf(card),price:card.querySelector(".price")?.textContent||""}}
  function toggleSave(card,button){
    const item=itemFrom(card),index=wishlist.findIndex(x=>x.key===item.key);
    if(index>=0){wishlist.splice(index,1);button.setAttribute("aria-pressed","false");button.textContent="♡";button.setAttribute("aria-label","Save "+item.name);toast("Removed from your saved pieces")}
    else{wishlist.unshift(item);button.setAttribute("aria-pressed","true");button.textContent="♥";button.setAttribute("aria-label","Remove "+item.name+" from saved pieces");toast("Saved to your DO wishlist")}
    saveWishlist();syncCount();
  }
  const MIX_KEY="do-mix-v1";
  let mix=readMix();
  function readMix(){try{const v=JSON.parse(localStorage.getItem(MIX_KEY)||"[]");return Array.isArray(v)?v.filter(x=>x&&typeof x.key==="string").slice(0,4):[]}catch{return[]}}
  function saveMix(){try{localStorage.setItem(MIX_KEY,JSON.stringify(mix))}catch{}}
  function renderMix(){
    const list=document.getElementById("doMixItems"),total=document.getElementById("doMixTotal"),status=document.getElementById("doMixStatus");
    if(!list)return;
    list.replaceChildren();
    if(!mix.length)list.append(make("p",{class:"do-mix-empty",text:"Your mix starts here. Add up to four pieces from the collection."}));
    mix.forEach(item=>{
      const row=make("div",{class:"do-mix-item"});
      if(item.image)row.append(make("img",{src:item.image,alt:item.name,loading:"lazy"}));
      row.append(make("span",{text:item.name}),make("button",{type:"button","aria-label":"Remove "+item.name,text:"×"}));
      row.querySelector("button").addEventListener("click",()=>{mix=mix.filter(x=>x.key!==item.key);saveMix();renderMix();refreshMixButtons()});
      list.append(row);
    });
    const sum=mix.reduce((n,x)=>n+(Number(x.amount)||0),0);
    if(total)total.textContent=mix.length?("Indicative total · ₹"+sum.toLocaleString("en-IN")):"No pieces selected";
    if(status)status.textContent=mix.length+" of 4 pieces selected";
  }
  function refreshMixButtons(){
    cards().forEach(shell=>{
      const card=shell.querySelector(".card"),button=shell.querySelector(".do-mix-add");
      if(!button)return;
      const selected=mix.some(x=>x.key===identity(card));
      button.setAttribute("aria-pressed",String(selected));button.textContent=selected?"ADDED TO MIX":"＋ ADD TO MIX";
    });
  }
  function toggleMix(card,button){
    const item=itemFrom(card),key=item.key;
    if(mix.some(x=>x.key===key)){mix=mix.filter(x=>x.key!==key);toast("Removed from your DO mix")}
    else if(mix.length>=4){toast("Your DO mix is full — remove a piece first");return}
    else{mix.push({...item,amount:priceOf(card)});toast("Added to your DO mix")}
    saveMix();renderMix();refreshMixButtons();
  }
  function decorate(card){
    if(card.closest(".do-product-shell"))return;
    const name=titleOf(card),code=codeOf(card);
    const key=(code+"|"+name).toLowerCase().replace(/[^a-z0-9|]+/g,"-");
    card.dataset.doKey=key;
    const shell=make("article",{class:"do-product-shell"});
    card.parentNode.insertBefore(shell,card);
    shell.append(card);
    const saved=wishlist.some(x=>x.key===key);
    const button=make("button",{type:"button",class:"do-save-piece","aria-pressed":String(saved),"aria-label":(saved?"Remove ":"Save ")+name+(saved?" from saved pieces":"")},saved?"♥":"♡");
    button.addEventListener("click",()=>toggleSave(card,button));
    shell.append(button);
    const mixButton=make("button",{type:"button",class:"do-mix-add","aria-pressed":String(mix.some(x=>x.key===key))},mix.some(x=>x.key===key)?"ADDED TO MIX":"＋ ADD TO MIX");
    mixButton.addEventListener("click",()=>toggleMix(card,mixButton));
    shell.append(mixButton);
  }
  function categories(){
    const found=new Set();
    cards().forEach(shell=>{
      const label=shell.querySelector(".badge")?.textContent?.trim();
      if(label&&label.toLowerCase()!=="sold out")found.add(label.toUpperCase());
    });
    return ["ALL",...found];
  }
  function renderCategoryButtons(){
    const box=document.getElementById("doCategoryFilters");if(!box)return;
    const values=categories();box.replaceChildren();
    values.forEach(value=>{
      const b=make("button",{type:"button",class:"do-category","aria-pressed":String(activeCategory===value)},value);
      b.addEventListener("click",()=>{activeCategory=value;renderCategoryButtons();applyFilters()});
      box.append(b);
    });
  }
  function applyFilters(){
    const shells=cards();
    shells.forEach(shell=>{
      const card=shell.querySelector(".card");
      const category=(card.querySelector(".badge")?.textContent||"").trim().toUpperCase();
      const text=card.textContent.toLowerCase();
      const matchText=!searchTerm||text.includes(searchTerm);
      const matchCategory=activeCategory==="ALL"||category===activeCategory;
      shell.hidden=!(matchText&&matchCategory);
    });
    const visible=shells.filter(s=>!s.hidden);
    if(sortMode!=="featured"){
      visible.sort((a,b)=>sortMode==="price-low"?priceOf(a.querySelector(".card"))-priceOf(b.querySelector(".card")):priceOf(b.querySelector(".card"))-priceOf(a.querySelector(".card")));
      visible.forEach(x=>grid.append(x));
    }
    const count=document.getElementById("doShopResult");
    if(count)count.textContent=visible.length+" piece"+(visible.length===1?"":"s")+" shown";
    let empty=document.getElementById("doShopEmpty");
    if(!visible.length){
      if(!empty){empty=make("p",{id:"doShopEmpty",class:"do-shop-empty",text:"No pieces match that search yet. Try another word or category."});grid.append(empty)}
      empty.hidden=false;
    }else empty?.remove();
  }
  function makeWishlistDialog(){
    const d=make("dialog",{class:"do-wishlist-dialog","aria-label":"Saved DO pieces"});
    const head=make("div",{class:"dhead"},make("h3",{text:"YOUR SAVED PIECES"}),make("button",{class:"ibtn","aria-label":"Close wishlist",type:"button",text:"×"}));
    const body=make("div",{class:"dbody"});
    const list=make("div",{class:"do-wishlist-list"});
    body.append(list);d.append(head,body);document.body.append(d);
    head.querySelector("button").addEventListener("click",()=>d.close());
    d.addEventListener("click",e=>{if(e.target===d)d.close()});
    function render(){
      list.replaceChildren();
      if(!wishlist.length){list.append(make("p",{class:"do-wishlist-empty",text:"Your saved list is waiting for its first DO piece."}));return}
      wishlist.forEach(item=>{
        const row=make("div",{class:"do-wishlist-item"});
        if(item.image){const img=make("img",{src:item.image,alt:item.name,loading:"lazy"});row.append(img)}
        else row.append(make("div"));
        const info=make("div",{},make("strong",{text:item.name}),make("small",{text:[item.code,item.price].filter(Boolean).join(" · ")}));
        const actions=make("div",{});
        const view=make("button",{type:"button",text:"VIEW"});
        view.addEventListener("click",()=>{
          const shell=cards().find(s=>identity(s.querySelector(".card"))===item.key);
          if(shell){d.close();shell.querySelector(".card")?.click();shell.scrollIntoView({behavior:"smooth",block:"center"})}
          else toast("This piece is not currently in the live collection");
        });
        const remove=make("button",{type:"button",text:"REMOVE"});
        remove.addEventListener("click",()=>{wishlist=wishlist.filter(x=>x.key!==item.key);saveWishlist();syncCount();render();refreshSaveButtons()});
        actions.append(view,remove);row.append(info,actions);list.append(row);
      });
    }
    return {dialog:d,render};
  }
  const savedUI=makeWishlistDialog();
  function refreshSaveButtons(){
    cards().forEach(shell=>{
      const card=shell.querySelector(".card"),button=shell.querySelector(".do-save-piece");
      const saved=wishlist.some(x=>x.key===identity(card));
      if(button){button.setAttribute("aria-pressed",String(saved));button.textContent=saved?"♥":"♡";button.setAttribute("aria-label",(saved?"Remove ":"Save ")+titleOf(card)+(saved?" from saved pieces":""))}
    });
  }
  function buildControls(){
    const tools=make("div",{class:"do-shop-tools"});
    const searchWrap=make("div",{class:"do-shop-search"});
    searchWrap.append(make("label",{for:"doShopSearch",text:"Find your piece"}),make("input",{id:"doShopSearch",type:"search",placeholder:"Search names, drops or details…",autocomplete:"off"}));
    const sortWrap=make("div");
    sortWrap.append(make("label",{for:"doShopSort",text:"Sort collection"}));
    const select=make("select",{id:"doShopSort"});
    [["featured","Featured order"],["price-low","Price: low to high"],["price-high","Price: high to low"]].forEach(([v,l])=>select.append(make("option",{value:v,text:l})));
    sortWrap.append(select);tools.append(searchWrap,sortWrap);
    const row=make("div",{class:"do-shop-row"});
    const cats=make("div",{class:"do-categories",id:"doCategoryFilters","aria-label":"Product categories"});
    const saved=make("button",{type:"button",class:"do-wishlist-open"},"SAVED PIECES ");
    saved.append(make("span",{id:"doWishlistCount",text:String(wishlist.length)}));
    saved.addEventListener("click",()=>{savedUI.render();savedUI.dialog.showModal()});
    row.append(cats,saved);
    const result=make("p",{class:"do-shop-result",id:"doShopResult","aria-live":"polite",text:"Finding the latest DO pieces…"});
    const style=make("section",{class:"do-style-lab","aria-label":"DO style finder"});
    const heading=make("div",{class:"do-style-head"},make("div",{},make("p",{class:"eyebrow",text:"DO / PERSONAL DISCOVERY"}),make("h3",{text:"FIND YOUR FREQUENCY."})),make("p",{text:"A quick, on-device style finder that explores the products currently in the DO collection. No account or personal details needed."}));
    const options=make("div",{class:"do-style-options","role":"group","aria-label":"Choose a style direction"});
    [["everyday","EVERYDAY / EASY"],["statement","STATEMENT / BOLD"],["limited","LIMITED / EXCLUSIVE"]].forEach(([v,l])=>{
      const b=make("button",{type:"button",class:"do-style-choice","aria-pressed":String(activeStyle===v),text:l});
      b.addEventListener("click",()=>{activeStyle=v;options.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",String(x===b)))});
      options.append(b);
    });
    const actions=make("div",{class:"do-style-actions"});
    const go=make("button",{type:"button",class:"btn solid",text:"CURATE MY COLLECTION ↗"});
    const clear=make("button",{type:"button",class:"btn",text:"RESET"});
    const note=make("span",{class:"do-style-note","aria-live":"polite"});
    go.addEventListener("click",()=>{
      const terms={everyday:["basic","everyday","classic","essential","regular","daily"],statement:["unique","bold","graphic","statement","oversized","limited"],limited:["unique","exclusive","limited","drop","archive"]}[activeStyle];
      const matches=cards().filter(shell=>terms.some(term=>shell.textContent.toLowerCase().includes(term)));
      if(matches.length){
        search.value="";searchTerm="";activeCategory="ALL";sort.value="featured";sortMode="featured";renderCategoryButtons();
        cards().forEach(shell=>shell.hidden=!matches.includes(shell));
        note.textContent=matches.length+" matching piece"+(matches.length===1?"":"s")+" found in the live catalogue.";
        document.getElementById("doShopResult").textContent=note.textContent;
      }else{
        note.textContent="No exact tag match yet — showing the full collection so you can explore.";
        search.value="";searchTerm="";activeCategory="ALL";sort.value="featured";sortMode="featured";renderCategoryButtons();applyFilters();
      }
      grid.scrollIntoView({behavior:"smooth",block:"start"});
    });
    clear.addEventListener("click",()=>{activeStyle="everyday";search.value="";searchTerm="";activeCategory="ALL";sort.value="featured";sortMode="featured";note.textContent="Discovery reset.";renderCategoryButtons();applyFilters();options.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.textContent.startsWith("EVERYDAY"))))});
    actions.append(go,clear,note);style.append(heading,options,actions);
    const empty=make("p",{id:"doShopEmpty",class:"do-shop-empty",hidden:"",text:"No pieces match that search yet. Try another word or category."});
    const anchor=grid.parentNode;
    anchor.insertBefore(tools,grid);anchor.insertBefore(row,grid);anchor.insertBefore(result,grid);anchor.insertBefore(style,grid);
    const mixPanel=make("section",{class:"do-mix-lab","aria-label":"Build your DO mix"});
    const mixHead=make("div",{class:"do-mix-head"},make("div",{},make("p",{class:"eyebrow",text:"DO / YOUR PERSONAL LINEUP"}),make("h3",{text:"BUILD YOUR DO MIX."}),make("p",{text:"Bring up to four pieces together. Your mix stays on this device and never changes your cart."})),make("span",{class:"do-mix-status",id:"doMixStatus","aria-live":"polite"}));
    const mixItems=make("div",{class:"do-mix-items",id:"doMixItems"});
    const mixFoot=make("div",{class:"do-mix-foot"},make("strong",{id:"doMixTotal",text:"No pieces selected"}),make("span",{text:"Planning estimate only · checkout remains separate"}));
    mixPanel.append(mixHead,mixItems,mixFoot);
    anchor.insertBefore(mixPanel,grid);grid.append(empty);renderMix();
    const search=searchWrap.querySelector("input");
    search.addEventListener("input",()=>{searchTerm=search.value.trim().toLowerCase();applyFilters()});
    select.addEventListener("change",()=>{sortMode=select.value;applyFilters()});
    return {search,select};
  }
  const controls=buildControls();
  function enhance(){
    [...grid.querySelectorAll(":scope > .card")].forEach(decorate);
    renderCategoryButtons();refreshSaveButtons();refreshMixButtons();renderMix();syncCount();applyFilters();
  }
  if("MutationObserver"in window){
    observer=new MutationObserver(()=>{enhance()});
    observer.observe(grid,{childList:true,subtree:false});
  }
  enhance();
  window.addEventListener("storage",e=>{if(e.key===KEY){wishlist=readWishlist();syncCount();refreshSaveButtons()}});
  document.addEventListener("do:products-updated",enhance);
})();
