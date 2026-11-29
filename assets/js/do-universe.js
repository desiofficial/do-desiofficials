/* DO UNIVERSE — small, accessible destination selector; no external dependencies. */
(() => {
  "use strict";
  const root=document.querySelector(".do-universe");
  if(!root)return;
  const description=root.querySelector("#doUniverseDescription");
  const cta=root.querySelector("#doUniverseCta");
  const options=[...root.querySelectorAll(".do-universe-option")];
  options.forEach((option,index)=>{
    option.addEventListener("click",()=>{
      options.forEach(item=>{
        const active=item===option;
        item.classList.toggle("is-active",active);
        item.setAttribute("aria-pressed",String(active));
      });
      description.textContent=option.dataset.copy||"Explore the DO universe.";
      cta.href=option.dataset.href||"#collection";
      cta.innerHTML=(option.dataset.title||"EXPLORE DO")+" <span aria-hidden=\"true\">↗</span>";
    });
    option.addEventListener("keydown",event=>{
      if(event.key!=="ArrowDown"&&event.key!=="ArrowUp")return;
      event.preventDefault();
      const delta=event.key==="ArrowDown"?1:-1;
      options[(index+delta+options.length)%options.length].focus();
    });
  });
})();
