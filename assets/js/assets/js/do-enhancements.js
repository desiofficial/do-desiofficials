
/* DESI OFFICIALS — DO GALAXY + MEMBERSHIP */
(() => {
  "use strict";

  const EMAILS = [
    "desioficials@gmail.com",
    "desiofficials26@gmail.com"
  ];

  const $ = (s, root = document) => root.querySelector(s);

  let currentMember = null;
  let currentUser = null;
  let membershipLoaded = false;

  const css = document.createElement("style");
  css.textContent = `
    #home .bg { overflow:hidden; }
    #doStarsCanvas {
      position:absolute; inset:0; width:100%; height:100%;
      z-index:1; pointer-events:none; opacity:.82;
    }
    .do-member-card {
      position:relative; isolation:isolate; overflow:hidden;
      border:1px solid rgba(215,255,58,.58);
      background:radial-gradient(ellipse at 50% 0%,rgba(215,255,58,.13),transparent 55%),#050805;
      padding:26px;
      box-shadow:0 0 35px rgba(180,255,0,.08),inset 0 0 35px rgba(180,255,0,.035);
    }
    .do-member-card:before {
      content:""; position:absolute; inset:0; z-index:-1;
      background:radial-gradient(circle at 85% 15%,rgba(215,255,58,.045),transparent 35%);
    }
    .do-card-kicker {
      font-size:10px; letter-spacing:.28em; color:#d7ff3a;
      text-transform:uppercase;
    }
    .do-card-id {
      font-size:clamp(25px,6vw,42px); font-weight:900;
      letter-spacing:.08em; color:#eaff9b; margin:14px 0;
      text-shadow:0 0 18px rgba(215,255,58,.35);
      overflow-wrap:anywhere;
    }
    .do-card-name { font-size:20px; font-weight:800; text-transform:uppercase; }
    .do-card-meta { font-size:12px; color:#b7c39b; margin-top:7px; overflow-wrap:anywhere; }
    .do-card-rule {
      height:1px; background:linear-gradient(90deg,transparent,rgba(215,255,58,.65),transparent);
      margin:20px 0;
    }
    .do-card-foot {
      display:flex; justify-content:space-between; gap:14px;
      flex-wrap:wrap; font-size:10px; letter-spacing:.13em;
      color:#d7ff3a; text-transform:uppercase;
    }
    .do-card-email {
      display:block; color:#d7ff3a; font-size:12px;
      margin-top:8px; overflow-wrap:anywhere;
    }
    .do-card-actions { display:flex; gap:10px; flex-wrap:wrap; margin-top:20px; }
    .do-auth-note { margin-top:12px; color:var(--mute); font-size:12px; }
    @media(prefers-reduced-motion:reduce) {
      #doStarsCanvas { opacity:.45; }
    }
    @media print {
      body * { visibility:hidden!important; }
      #aDlg,#aDlg * { visibility:visible!important; }
      #aDlg {
        position:absolute!important; inset:0!important;
        width:100%!important; max-width:none!important;
        max-height:none!important; border:0!important;
        background:#050505!important;
      }
      #aDlg .dhead,[data-no-print] { display:none!important; }
      #aBody { padding:0!important; }
      .do-member-card { print-color-adjust:exact; -webkit-print-color-adjust:exact; }
    }
  `;
  document.head.append(css);

  /* Twelve tiny coloured stars: alternating groups of six glow every two seconds. */
  function startStars() {
    const bg = $("#home .bg");
    if (!bg || $("#doStarsCanvas")) return;

    const canvas = document.createElement("canvas");
    canvas.id = "doStarsCanvas";
    canvas.setAttribute("aria-hidden", "true");
    bg.append(canvas);

    const ctx = canvas.getContext("2d", { alpha:true });
    if (!ctx) return;

    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const palette = ["#fff4cf","#b9eaff","#ffd1e8","#d9c7ff","#d7ff8a","#ffe0a6"];
    let width = 0, height = 0, dpr = 1, frame = 0;
    const stars = Array.from({length:12}, (_,i) => ({
      x: Math.random(), y: .08 + Math.random()*.82,
      r: .65 + Math.random()*.65,
      color: palette[i%palette.length],
      group: i < 6 ? 0 : 1,
      phase: Math.random() * Math.PI * 2
    }));

    function resize() {
      const rect = bg.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(width*dpr);
      canvas.height = Math.round(height*dpr);
      canvas.style.width = width+"px";
      canvas.style.height = height+"px";
      ctx.setTransform(dpr,0,0,dpr,0,0);
      draw(performance.now());
    }

    function draw(now) {
      ctx.clearRect(0,0,width,height);
      const phase = (now % 4000) / 2000;
      const activeGroup = phase < 1 ? 0 : 1;
      const fade = phase < 1 ? phase : phase - 1;
      const blend = Math.min(1, Math.max(0, Math.min(fade, 1-fade) / .16));
      for (const star of stars) {
        const active = star.group === activeGroup;
        const alpha = reduced ? .58 : (active ? .22 + .72*blend : .16 - .10*blend);
        const twinkle = reduced ? 1 : .82 + .18*Math.sin(now/260 + star.phase);
        ctx.globalAlpha = alpha * twinkle;
        ctx.fillStyle = star.color;
        ctx.beginPath();
        ctx.arc(star.x*width, star.y*height, star.r*(active && blend>.75 ? 1.12 : 1), 0, Math.PI*2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function animate(now) {
      draw(now);
      if (!reduced) frame = requestAnimationFrame(animate);
    }

    resize();
    if (!reduced) frame = requestAnimationFrame(animate);
    addEventListener("resize", resize, {passive:true});
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) cancelAnimationFrame(frame);
      else if (!reduced) frame = requestAnimationFrame(animate);
    });
  }

  function escapeHTML(value) {
    return String(value??"").replace(/[&<>"']/g,c=>({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    })[c]);
  }

  async function api(url,options={}) {
    const response=await fetch(url,{
      credentials:"same-origin",
      cache:"no-store",
      ...options,
      headers:{
        ...(options.body?{"Content-Type":"application/json"}:{}),
        ...(options.headers||{})
      }
    });
    let data={};
    try { data=await response.json(); } catch {}
    if (!response.ok) throw new Error(data.error||`Request failed (${response.status})`);
    return data;
  }

  function updateMember(value) {
    currentMember=value;
    membershipLoaded=true;
    window.member=()=>currentMember;
    if (typeof window.renderBid==="function") window.renderBid();
  }

  async function loadMembership() {
    try {
      const me=await api("/api/me");
      currentUser=me.user||null;

      const data=await api("/api/membership");

      if (data.success && data.customer && data.customer.member_id && data.membership) {
        updateMember({
          id:data.customer.member_id,
          name:data.customer.name||currentUser?.name||"DO MEMBER",
          email:data.customer.email||currentUser?.email||"",
          phone:data.customer.phone||"",
          since:data.membership.joined_at||data.customer.created_at||"",
          level:data.membership.level||"BASIC",
          status:data.membership.status||"ACTIVE",
          expires:data.membership.expires_at||""
        });
      } else {
        updateMember(null);
      }
      renderMembership();
    } catch(error) {
      currentUser=null;
      updateMember(null);
      renderMembership(error.message||"Unable to load your account.");
    }
  }

  function cardHTML(m) {
    const since=m.since
      ? new Date(m.since).toLocaleDateString("en-IN",{day:"numeric",month:"long",year:"numeric"})
      : "Membership active";

    return `
      <article class="do-member-card">
        <p class="do-card-kicker">DO — DESI OFFICIALS · OFFICIAL MEMBER</p>
        <p class="do-card-id">${escapeHTML(m.id)}</p>
        <p class="do-card-name">${escapeHTML(m.name)}</p>
        <p class="do-card-meta">${escapeHTML(m.email)}</p>
        <p class="do-card-meta">${escapeHTML(m.phone||"Phone not added")}</p>
        <div class="do-card-rule"></div>
        <div class="do-card-foot">
          <span>${escapeHTML(m.level||"BASIC")} MEMBERSHIP</span>
          <span>${escapeHTML(m.status||"ACTIVE")}</span>
        </div>
        <p class="do-card-meta">MEMBER SINCE · ${escapeHTML(since)}</p>
        ${m.expires?`<p class="do-card-meta">VALID UNTIL · ${escapeHTML(new Date(m.expires).toLocaleDateString("en-IN"))}</p>`:""}
        <div class="do-card-rule"></div>
        <p class="do-card-kicker">OFFICIAL DO CONTACT</p>
        ${EMAILS.map(email=>`<a class="do-card-email" href="mailto:${email}">${email}</a>`).join("")}
        <div class="do-card-rule"></div>
        <div class="do-card-foot">
          <span>DESIOFFICIALS.COM</span>
          <span>BEYOND FASHION.</span>
        </div>
      </article>
      <div class="do-card-actions" data-no-print>
        <button class="btn solid" type="button" id="doPrintCard">SAVE / PRINT MEMBER CARD</button>
        <button class="btn" type="button" id="doRefreshCard">REFRESH DETAILS</button>
      </div>`;
  }

  function renderMembership(message="") {
    const box=$("#joinBox");
    if (!box) return;

    if (currentMember) {
      box.innerHTML=`
        <p class="eyebrow">You're in · Membership verified</p>
        <h3 style="font-size:34px;margin:10px 0">WELCOME, ${escapeHTML((currentMember.name||"MEMBER").split(" ")[0])}</h3>
        <p class="lead" style="margin-bottom:20px">Your permanent DO Member ID is active in the DO database.</p>
        ${cardHTML(currentMember)}`;

      $("#doPrintCard")?.addEventListener("click",()=>window.print());
      $("#doRefreshCard")?.addEventListener("click",loadMembership);
      return;
    }

    if (currentUser) {
      box.innerHTML=`
        <p class="eyebrow">Google account connected</p>
        <h3 style="font-size:28px;margin:10px 0">ACTIVATE YOUR DO MEMBERSHIP.</h3>
        <p class="lead">${escapeHTML(currentUser.name||currentUser.email||"Your account")} — activate your membership to receive your permanent DO Member ID.</p>
        <div style="margin-top:22px">
          <button class="btn solid" type="button" id="doJoinNow">ACTIVATE DO MEMBERSHIP ↗</button>
        </div>
        <p class="do-auth-note">${escapeHTML(message)}</p>`;
      $("#doJoinNow")?.addEventListener("click",joinMembership);
      return;
    }

    box.innerHTML=`
      <p class="eyebrow">Official DO account</p>
      <h3 style="font-size:28px;margin:10px 0">SIGN IN TO JOIN DO.</h3>
      <p class="lead">Use your Google account to create your DO account. Your permanent Member ID and membership details are stored in the DO database.</p>
      <div style="margin-top:22px">
        <a class="btn solid" href="/auth/google">CONTINUE WITH GOOGLE ↗</a>
      </div>
      <p class="do-auth-note">${escapeHTML(message||"Your membership is linked to your signed-in account.")}</p>`;
  }

  async function joinMembership() {
    const button=$("#doJoinNow");
    if (button) {
      button.disabled=true;
      button.textContent="ACTIVATING…";
    }

    try {
      if(!confirm("By joining DO you accept the DO Terms & Conditions (desiofficials.com/terms.html). All rights in the DO name, logo, designs and site data belong to Desi Officials and its owner Rakesh Kumar. Continue?"))throw new Error("Please accept the DO Terms & Conditions to join.");
      const result=await api("/api/membership/join",{
        method:"POST",
        body:JSON.stringify({accept_terms:true})
      });
      if (!result.success) throw new Error(result.error||"Membership activation failed.");
      await loadMembership();
    } catch(error) {
      renderMembership(error.message);
    }
  }

  function openDOAccount() {
    const dialog=$("#aDlg");
    const body=$("#aBody");
    if (!dialog||!body) return;

    if (!membershipLoaded) {
      body.innerHTML='<p class="lead">Loading your secure DO account…</p>';
      dialog.showModal();
      loadMembership();
      return;
    }

    if (currentMember) {
      body.innerHTML=cardHTML(currentMember);
      $("#doPrintCard")?.addEventListener("click",()=>window.print());
      $("#doRefreshCard")?.addEventListener("click",loadMembership);
    } else {
      body.innerHTML=`
        <p class="lead">${currentUser
          ?"Your Google account is connected. Activate your membership below."
          :"Sign in with Google to access your DO account and membership."}</p>
        <div style="margin-top:20px">
          ${currentUser
            ?'<button class="btn solid" type="button" id="doJoinAccount">ACTIVATE MEMBERSHIP ↗</button>'
            :'<a class="btn solid" href="/auth/google">CONTINUE WITH GOOGLE ↗</a>'}
        </div>`;
      $("#doJoinAccount")?.addEventListener("click",joinMembership);
    }
    dialog.showModal();
  }

  /* Connect to the existing storefront account controls */
  window.member=()=>currentMember;
  window.renderJoin=renderMembership;
  window.openAccount=openDOAccount;

  const accountButton=$("#acctBtn");
  if (accountButton) accountButton.onclick=openDOAccount;

  startStars();
  loadMembership();
})();
