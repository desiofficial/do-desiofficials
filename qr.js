/* QR generator copied unchanged from the classic DO site (index.html). Exposes window.DOQR.svg(text, px). */
(function(){
/* ============ QR code generator (no external library) ============ */
/* Minimal QR Code generator: byte mode, error correction M, versions 1-10 (up to ~213 bytes). */
function qrMatrix(text){
  const bytes=[...new TextEncoder().encode(text)];
  const ECC=[10,16,26,18,24,16,18,22,22,26], BLK=[1,1,1,2,2,4,4,4,5,5]; // index = version-1 (level M)
  const rawCw=v=>{let r=(16*v+128)*v+64;if(v>=2){const a=Math.floor(v/7)+2;r-=(25*a-10)*a-55;if(v>=7)r-=36}return r>>3};
  let ver=0,dataCw=0;
  for(let v=1;v<=10;v++){
    const cap=rawCw(v)-ECC[v-1]*BLK[v-1];
    if(4+(v<=9?8:16)+bytes.length*8<=cap*8){ver=v;dataCw=cap;break}
  }
  if(!ver)throw new Error("QR: text too long");
  // --- data bits
  const bits=[];const put=(val,n)=>{for(let i=n-1;i>=0;i--)bits.push((val>>>i)&1)};
  put(4,4);put(bytes.length,ver<=9?8:16);bytes.forEach(b=>put(b,8));
  put(0,Math.min(4,dataCw*8-bits.length));
  while(bits.length%8)bits.push(0);
  const data=[];for(let i=0;i<bits.length;i+=8){let b=0;for(let j=0;j<8;j++)b=(b<<1)|bits[i+j];data.push(b)}
  for(let pad=0xEC;data.length<dataCw;pad^=0xEC^0x11)data.push(pad);
  // --- Reed-Solomon
  const mul=(x,y)=>{let z=0;for(let i=7;i>=0;i--){z=(z<<1)^((z>>>7)*0x11D);z^=((y>>>i)&1)*x}return z};
  const divisor=n=>{const r=new Array(n-1).fill(0);r.push(1);let root=1;for(let i=0;i<n;i++){for(let j=0;j<r.length;j++){r[j]=mul(r[j],root);if(j+1<r.length)r[j]^=r[j+1]}root=mul(root,2)}return r};
  const remainder=(d,div)=>{const r=new Array(div.length).fill(0);for(const b of d){const f=b^r.shift();r.push(0);div.forEach((c,i)=>{r[i]^=mul(c,f)})}return r};
  const nb=BLK[ver-1],elc=ECC[ver-1],raw=rawCw(ver),nShort=nb-raw%nb,shortLen=Math.floor(raw/nb);
  const rs=divisor(elc),blocks=[];
  for(let i=0,k=0;i<nb;i++){
    const dat=data.slice(k,k+shortLen-elc+(i<nShort?0:1));k+=dat.length;
    const ecc=remainder(dat,rs);if(i<nShort)dat.push(0);blocks.push(dat.concat(ecc));
  }
  const all=[];
  for(let i=0;i<blocks[0].length;i++)blocks.forEach((b,j)=>{if(i!==shortLen-elc||j>=nShort)all.push(b[i])});
  // --- matrix
  const size=ver*4+17;
  const mod=Array.from({length:size},()=>new Array(size).fill(false));
  const fn=Array.from({length:size},()=>new Array(size).fill(false));
  const setF=(x,y,d)=>{mod[y][x]=d;fn[y][x]=true};
  for(let i=0;i<size;i++){setF(6,i,i%2===0);setF(i,6,i%2===0)}
  const finder=(cx,cy)=>{for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const d=Math.max(Math.abs(dx),Math.abs(dy)),x=cx+dx,y=cy+dy;if(x>=0&&x<size&&y>=0&&y<size)setF(x,y,d!==2&&d!==4)}};
  finder(3,3);finder(size-4,3);finder(3,size-4);
  const na=ver===1?0:Math.floor(ver/7)+2;
  const pos=[];if(na){const step=Math.floor((ver*8+na*3+5)/(na*4-4))*2;pos.push(6);for(let p=size-7;pos.length<na;p-=step)pos.splice(1,0,p)}
  pos.forEach((px,i)=>pos.forEach((py,j)=>{
    if((i===0&&j===0)||(i===0&&j===na-1)||(i===na-1&&j===0))return;
    for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)setF(px+dx,py+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);
  }));
  const fmt=mask=>{
    const d=(0<<3)|mask;let r=d;for(let i=0;i<10;i++)r=(r<<1)^((r>>>9)*0x537);
    const b=((d<<10)|r)^0x5412,g=i=>((b>>>i)&1)!==0;
    for(let i=0;i<=5;i++)setF(8,i,g(i));setF(8,7,g(6));setF(8,8,g(7));setF(7,8,g(8));
    for(let i=9;i<15;i++)setF(14-i,8,g(i));
    for(let i=0;i<8;i++)setF(size-1-i,8,g(i));
    for(let i=8;i<15;i++)setF(8,size-15+i,g(i));
    setF(8,size-8,true);
  };
  fmt(0);
  if(ver>=7){let r=ver;for(let i=0;i<12;i++)r=(r<<1)^((r>>>11)*0x1F25);const b=(ver<<12)|r;
    for(let i=0;i<18;i++){const c=((b>>>i)&1)!==0,a=size-11+i%3,bb=Math.floor(i/3);setF(a,bb,c);setF(bb,a,c)}}
  // --- place data
  let bi=0;
  for(let right=size-1;right>=1;right-=2){
    if(right===6)right=5;
    for(let vert=0;vert<size;vert++)for(let j=0;j<2;j++){
      const x=right-j,up=((right+1)&2)===0,y=up?size-1-vert:vert;
      if(!fn[y][x]&&bi<all.length*8){mod[y][x]=((all[bi>>>3]>>>(7-(bi&7)))&1)!==0;bi++}
    }
  }
  // --- mask (choose lowest penalty)
  const inv=(m,x,y)=>{switch(m){case 0:return(x+y)%2===0;case 1:return y%2===0;case 2:return x%3===0;case 3:return(x+y)%3===0;
    case 4:return(Math.floor(x/3)+Math.floor(y/2))%2===0;case 5:return x*y%2+x*y%3===0;case 6:return(x*y%2+x*y%3)%2===0;default:return((x+y)%2+x*y%3)%2===0}};
  const penalty=g=>{
    let p=0;
    for(let t=0;t<2;t++){for(let a=0;a<size;a++){let run=1;for(let b=1;b<size;b++){const c=t?g[b][a]:g[a][b],q=t?g[b-1][a]:g[a][b-1];
      if(c===q){run++;if(run===5)p+=3;else if(run>5)p++}else run=1}}}
    for(let y=0;y<size-1;y++)for(let x=0;x<size-1;x++){const c=g[y][x];if(c===g[y][x+1]&&c===g[y+1][x]&&c===g[y+1][x+1])p+=3}
    const pat=[true,false,true,true,true,false,true,false,false,false,false];
    for(let t=0;t<2;t++)for(let a=0;a<size;a++)for(let b=0;b<=size-11;b++){
      let m1=true,m2=true;for(let k=0;k<11;k++){const c=t?g[b+k][a]:g[a][b+k];if(c!==pat[k])m1=false;if(c!==pat[10-k])m2=false}
      if(m1||m2)p+=40}
    let dark=0;for(const r of g)for(const c of r)if(c)dark++;
    p+=Math.floor(Math.abs(dark*20-size*size*10)/(size*size))*10;
    return p;
  };
  let best=0,bestP=Infinity,bestG=null;
  for(let m=0;m<8;m++){
    const g=mod.map((row,y)=>row.map((c,x)=>fn[y][x]?c:c!==inv(m,x,y)));
    const saved=mod.map(r=>r.slice());fmt(m);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(fn[y][x])g[y][x]=mod[y][x];
    for(let y=0;y<size;y++)mod[y]=saved[y];
    const p=penalty(g);if(p<bestP){bestP=p;best=m;bestG=g}
  }
  return bestG;
}
/* Returns an SVG string (black modules on white, with 4-module quiet zone). */
function qrSvg(text,px){
  const g=qrMatrix(text),n=g.length,q=4;let d="";
  g.forEach((row,y)=>row.forEach((c,x)=>{if(c)d+=`M${x+q} ${y+q}h1v1h-1z`}));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n+q*2} ${n+q*2}" width="${px||240}" height="${px||240}" shape-rendering="crispEdges" role="img" aria-label="UPI payment QR code"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
window.DOQR={svg:qrSvg};})();
