(() => {
"use strict";
const $ = id => document.getElementById(id);
const auth = $("csAuth"), editor = $("csEditor"), login = $("csGoogle");
let currentUser = null;
let garmentColour = "#171917";
const storageKey = () => "do-custom-design-v1:" + String(currentUser?.customerId || "guest");
function paint() {
 const type=$("csType").value, shape=$("csGarmentShape"), mark=$("csChestMark"), text=$("csCustomText");
 const paths={
  tee:"M112 42 145 25 Q180 48 215 25 L248 42 320 92 284 155 250 136 250 354 Q180 374 110 354 L110 136 76 155 40 92Z",
  hoodie:"M112 55 145 25 Q180 48 215 25 L248 55 320 105 284 168 250 148 250 354 Q180 374 110 354 L110 148 76 168 40 105Z",
  crew:"M112 42 145 25 Q180 48 215 25 L248 42 320 92 284 155 250 136 250 354 Q180 374 110 354 L110 136 76 155 40 92Z"
 };
 shape.setAttribute("d",paths[type]);shape.setAttribute("fill",garmentColour);
 $("csGarmentLabel").textContent=type.toUpperCase()+" / FRONT";
 mark.setAttribute("class","cs-mark-position "+$("csPlacement").value);
 text.textContent=$("csText").value.trim();
 text.setAttribute("fill",$("csTextColour").value);
}
function snapshot(){return {garment:$("csType").value,colour:garmentColour,placement:$("csPlacement").value,text:$("csText").value.trim(),textColour:$("csTextColour").value,updatedAt:new Date().toISOString()};}
function restore(data){if(!data)return;$("csType").value=data.garment||"tee";garmentColour=data.colour||"#171917";$("csPlacement").value=data.placement||"chest";$("csText").value=data.text||"";$("csTextColour").value=data.textColour||"#b7ff36";document.querySelectorAll("#csColours button").forEach(b=>b.classList.toggle("is-selected",b.dataset.colour===garmentColour));paint();}
async function showEditor(user){currentUser=user;auth.hidden=true;editor.hidden=false;$("csUser").textContent=user.name||user.email||"DO member";try{restore(JSON.parse(localStorage.getItem(storageKey())));}catch{paint();}}
async function checkSession(){if(!window.DOStore)return null;try{return await DOStore.me();}catch{return null;}}
async function init(){const user=await checkSession();if(user){await showEditor(user);}else{auth.hidden=false;editor.hidden=true;}}
login.addEventListener("click",async()=>{login.disabled=true;login.textContent="Connecting to Google…";try{const user=await window.DOStore.signIn();if(user)await showEditor(user);else login.textContent="Try Google sign-in again";}catch{login.textContent="Sign-in unavailable · try again";}finally{login.disabled=false;}});
["csType","csPlacement","csText","csTextColour"].forEach(id=>$(id).addEventListener("input",paint));
$("csColours").addEventListener("click",event=>{const button=event.target.closest("button[data-colour]");if(!button)return;garmentColour=button.dataset.colour;document.querySelectorAll("#csColours button").forEach(b=>b.classList.toggle("is-selected",b===button));paint();});
$("csSave").addEventListener("click",()=>{try{localStorage.setItem(storageKey(),JSON.stringify(snapshot()));$("csStatus").textContent="Saved on this device for this DO account in this browser. It is not uploaded to DO."; }catch{$("csStatus").textContent="This browser could not save the design. Check available device storage."; }});
$("csReset").addEventListener("click",()=>{restore({garment:"tee",colour:"#171917",placement:"chest",text:"",textColour:"#b7ff36"});$("csStatus").textContent="Preview reset. Your previously saved local design has not been deleted.";});
window.addEventListener("storage",event=>{if(event.key=== "do-pb-user" && !event.newValue){location.reload();}});
init();
})();