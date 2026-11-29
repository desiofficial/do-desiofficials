/* DESI OFFICIALS — small storefront quality-of-life enhancements */
(() => {
  "use strict";
  const header=document.querySelector("header");
  const dock=document.querySelector(".mobile-dock");
  const account=document.getElementById("dockAccount");
  const cart=document.getElementById("dockCart");
  const mainAccount=document.getElementById("acctBtn");
  const mainCart=document.getElementById("cartBtn");

  account?.addEventListener("click",()=>mainAccount?.click());
  cart?.addEventListener("click",()=>mainCart?.click());

  let ticking=false;
  const updateScroll=()=>{
    const y=window.scrollY||0;
    header?.classList.toggle("is-scrolled",y>18);
    const max=document.documentElement.scrollHeight-window.innerHeight;
    document.documentElement.style.setProperty("--page-progress",max>0?Math.min(100,y/max*100)+"%":"0%");
    ticking=false;
  };
  window.addEventListener("scroll",()=>{
    if(!ticking){ticking=true;requestAnimationFrame(updateScroll);}
  },{passive:true});
  updateScroll();

  document.querySelectorAll(".mobile-dock a").forEach(link=>{
    link.addEventListener("click",()=>{
      document.querySelectorAll(".mobile-dock a").forEach(item=>item.removeAttribute("aria-current"));
      link.setAttribute("aria-current","location");
    });
  });

  document.querySelectorAll('a[href^="#"]').forEach(link=>{
    link.addEventListener("click",()=>{
      const menu=document.getElementById("menu");
      if(menu?.classList.contains("open") && link.closest(".mobile-dock")) {
        document.getElementById("menuClose")?.click();
      }
    });
  });
})();
