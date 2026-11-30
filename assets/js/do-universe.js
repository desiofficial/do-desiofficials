/* DO UNIVERSE — human-first destination selector; no external dependencies or false AI claims. */
(() => {
  "use strict";
  const root=document.querySelector(".do-universe");
  if(!root)return;
  const description=root.querySelector("#doUniverseDescription");
  const cta=root.querySelector("#doUniverseCta");
  const options=[...root.querySelectorAll(".do-universe-option")];
  const destinations=[
    {title:"THE COLLECTION",label:"EXPLORE THE COLLECTION",copy:"Discover the current DO pieces, compare details and find the design that speaks to you.",href:"#collection"},
    {title:"CREATE YOUR DO MIX",label:"BUILD YOUR DO MIX",copy:"Choose pieces and bring your own four-piece lineup together in the on-device DO Mix Lab. Your mix stays separate from checkout.",href:"#collection"},
    {title:"YOUR DO IDENTITY",label:"FIND YOUR DO ID",copy:"Discover membership, your DO identity and the ways to become part of the movement.",href:"#membership"},
    {title:"THE ARCHIVE",label:"ENTER THE ARCHIVE",copy:"Explore the ideas, campaigns and moments that become part of the DO story.",href:"#archive"}
  ];
  function activate(option,index,moveFocus=false){
    const destination=destinations[index];
    options.forEach((item,i)=>{
      const active=i===index;
      item.classList.toggle("is-active",active);
      item.setAttribute("aria-pressed",String(active));
      const labelNode=[...item.childNodes].find(node=>node.nodeType===3&&node.textContent.trim());
      if(labelNode)labelNode.nodeValue=" "+destinations[i].title+" ";
    });
    description.textContent=destination.copy;
    cta.href=destination.href;
    cta.innerHTML=destination.label+" <span aria-hidden=\"true\">↗</span>";
    if(moveFocus)option.focus();
  }
  options.forEach((option,index)=>{
    option.addEventListener("click",()=>activate(option,index));
    option.addEventListener("keydown",event=>{
      let next=index;
      if(event.key==="ArrowDown"||event.key==="ArrowRight")next=(index+1)%options.length;
      else if(event.key==="ArrowUp"||event.key==="ArrowLeft")next=(index-1+options.length)%options.length;
      else if(event.key==="Home")next=0;
      else if(event.key==="End")next=options.length-1;
      else return;
      event.preventDefault();
      activate(options[next],next,true);
    });
  });
  const activeIndex=Math.max(0,options.findIndex(option=>option.classList.contains("is-active")));
  if(options.length)activate(options[activeIndex],activeIndex);
})();