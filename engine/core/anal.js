function massRaster(G,P){const res=0.2,tf=P.tf,o=-tf,W=P.W,n=Math.ceil((W+2*tf)/res)+1,grid=new Float32Array(n*n);
  for(const e of G.els){const[x1,y1]=G.nodes[e.i],[x2,y2]=G.nodes[e.j],r=(e.tg==='w'?P.t:tf)/2,dx=x2-x1,dy=y2-y1,L2=dx*dx+dy*dy;
    const i0=Math.max(0,Math.floor((Math.min(x1,x2)-r-o)/res)),i1=Math.min(n-1,Math.ceil((Math.max(x1,x2)+r-o)/res)),j0=Math.max(0,Math.floor((Math.min(y1,y2)-r-o)/res)),j1=Math.min(n-1,Math.ceil((Math.max(y1,y2)+r-o)/res));
    for(let j=j0;j<=j1;j++){const py=o+j*res;for(let i=i0;i<=i1;i++){const k=j*n+i;if(grid[k]>=1)continue;const px=o+i*res;let t=((px-x1)*dx+(py-y1)*dy)/L2;t=t<0?0:t>1?1:t;const ex=px-x1-t*dx,ey=py-y1-t*dy;const cv=(r-Math.sqrt(ex*ex+ey*ey))/res+0.5;if(cv>grid[k])grid[k]=cv>1?1:cv;}}}
  let c=0;for(let k=0;k<grid.length;k++)c+=grid[k]>0?grid[k]:0;return c*res*res*P.h*P.rho/1000;}
function sizeShape(shape,P,mode,target,aMan){
  let a=aMan,clamp=null;
  let t=P.t,G,m;
  if(mode==='cell'){let tg=target;for(let r=0;r<3;r++){const z=sizeFor(shape,P,tg);a=z.a;clamp=z.clamp||null;G=buildGeom(shape,a,P);m=massRaster(G,P);
      const est=massOf(shape,a,P);if(Math.abs(m-target)<0.01*target||clamp||!(m>0))break;tg=tg*target/m;}}
  else{G=buildGeom(shape,a,P);m=massRaster(G,P);}
  if(mode!=='off'){let t0=t,m0=m,t1=t*Math.min(1.6,Math.max(0.6,target/m));
    for(let it=0;it<12;it++){const G1=buildGeom(shape,a,{...P,t:t1}),m1=massRaster(G1,{...P,t:t1});G=G1;m=m1;t=t1;
      if(Math.abs(m1-target)<0.05)break;const sl=(m1-m0)/(t1-t0||1e-9);const sl2=sl>1e-6?sl:m1/t1;const tn=Math.max(0.6,Math.min(a*0.9,t1+(target-m1)/sl2));t0=t1;m0=m1;t1=tn;}}
  return{a,t,G,mass:m,clamp};}
// ---------- FE model ----------
function prep(G,P){
  const nodes=G.nodes.map(n=>[n[0],n[1]]),els=[],W=P.W;
  const inc=nodes.map(()=>[]);G.els.forEach((e,k)=>{inc[e.i].push(k);inc[e.j].push(k);});
  const dir=e=>{const[x1,y1]=G.nodes[e.i],[x2,y2]=G.nodes[e.j],L=Math.hypot(x2-x1,y2-y1);return[(x2-x1)/L,(y2-y1)/L,L];};
  const off=(k,n)=>{const[c,s]=dir(G.els[k]);let m=0;for(const q of inc[n]){if(q===k)continue;const[c2,s2]=dir(G.els[q]);if(Math.abs(c*s2-s*c2)<0.05)continue;m=Math.max(m,G.els[q].tg==='w'?P.t:P.tf);}return m/2;};
  G.els.forEach((e,k)=>{const[c,s,L]=dir(e),t=e.tg==='w'?P.t:P.tf;let e1=off(k,e.i),e2=off(k,e.j);const lim=0.35*L;e1=Math.min(e1,lim);e2=Math.min(e2,lim);
    const mid=nodes.length;nodes.push([(G.nodes[e.i][0]+G.nodes[e.j][0])/2,(G.nodes[e.i][1]+G.nodes[e.j][1])/2]);
    const base={tg:e.tg,t,A:t*P.h,I:P.h*t**3/12,c,s,par:k,Lm:L};
    els.push({...base,i:e.i,j:mid,L:L/2,e1,e2:0},{...base,i:mid,j:e.j,L:L/2,e1:0,e2});});
  // reorder nodes by y then x for bandwidth
  const ord=nodes.map((_,i)=>i).sort((a,b)=>(nodes[a][1]-nodes[b][1])||(nodes[a][0]-nodes[b][0]));const pos=new Int32Array(nodes.length);ord.forEach((o,i)=>pos[o]=i);
  const nn=ord.map(o=>nodes[o]);els.forEach(e=>{e.i=pos[e.i];e.j=pos[e.j];});
  for(const e of els){e.N=0;e.Mi=0;e.Mj=0;e.hi=false;e.hj=false;e.ax=false;}
  return{nodes:nn,els,W};}
function elK(e,P,geomN){// returns {K (global 6x6), kc (local flexible), R, T, kg(global)}
  const E=P.E,Gs=E/(2*(1+P.nu)),Lf=Math.max(e.L-e.e1-e.e2,0.3*e.L),EI=E*e.I,phi=12*EI/(5/6*Gs*e.A*Lf*Lf);
  const a=(e.ax?1e-6:1)*E*e.A/Lf,b=12*EI/(Lf**3*(1+phi)),d=6*EI/(Lf**2*(1+phi)),f4=(4+phi)*EI/(Lf*(1+phi)),g=(2-phi)*EI/(Lf*(1+phi));
  let k=[[a,0,0,-a,0,0],[0,b,d,0,-b,d],[0,d,f4,0,-d,g],[-a,0,0,a,0,0],[0,-b,-d,0,b,-d],[0,d,g,0,-d,f4]];
  const rel=[];if(e.hi)rel.push(2);if(e.hj)rel.push(5);
  for(const r of rel){const p=k[r][r];if(p<=0)continue;const nk=k.map(row=>row.slice());for(let i=0;i<6;i++)for(let j=0;j<6;j++)nk[i][j]=k[i][j]-k[i][r]*k[r][j]/p;for(let i=0;i<6;i++){nk[r][i]=0;nk[i][r]=0;}k=nk;}
  const R=[[1,0,0,0,0,0],[0,1,e.e1,0,0,0],[0,0,1,0,0,0],[0,0,0,1,0,0],[0,0,0,0,1,-e.e2],[0,0,0,0,0,1]];
  const c=e.c,s=e.s,T=[[c,s,0,0,0,0],[-s,c,0,0,0,0],[0,0,1,0,0,0],[0,0,0,c,s,0],[0,0,0,-s,c,0],[0,0,0,0,0,1]];
  const RT=R.map(r=>T[0].map((_,j)=>r.reduce((z,v,q)=>z+v*T[q][j],0)));
  const tr=m=>{const MR=m.map(r=>RT[0].map((_,j)=>r.reduce((z,v,q)=>z+v*RT[q][j],0)));return RT[0].map((_,i)=>RT[0].map((_,j)=>RT.reduce((z,r,q)=>z+r[i]*MR[q][j],0)));};
  const out={K:tr(k),kc:k,RT};
  if(geomN!==undefined){const L=Lf,N=geomN/L;const kg=[[0,0,0,0,0,0],[0,6/5,L/10,0,-6/5,L/10],[0,L/10,2*L*L/15,0,-L/10,-L*L/30],[0,0,0,0,0,0],[0,-6/5,-L/10,0,6/5,-L/10],[0,L/10,-L*L/30,0,-L/10,2*L*L/15]].map(r=>r.map(v=>v*N));
    for(const r of rel)for(let i=0;i<6;i++){kg[r][i]=0;kg[i][r]=0;}out.kg=tr(kg);}
  return out;}
function bandFactor(B,nf,bw){const w=bw+1;let bad=-1;let dmax=0;for(let j=0;j<nf;j++)dmax=Math.max(dmax,B[j*w]);
  for(let j=0;j<nf;j++){let s=B[j*w];const k0=Math.max(0,j-bw);for(let k=k0;k<j;k++){const l=B[j*w+(j-k)];s-=l*l;}
    if(!(s>1e-10*dmax)){if(bad<0)bad=j;s=1e-10*dmax;}const dd=Math.sqrt(s);B[j*w]=dd;const im=Math.min(nf-1,j+bw);
    for(let i=j+1;i<=im;i++){let s2=B[i*w+(i-j)];const k1=Math.max(0,i-bw);for(let k=k1;k<j;k++)s2-=B[i*w+(i-k)]*B[j*w+(j-k)];B[i*w+(i-j)]=s2/dd;}}
  return bad;}
function bandSolve(B,nf,bw,F){const w=bw+1,x=Float64Array.from(F);
  for(let i=0;i<nf;i++){let s=x[i];for(let k=Math.max(0,i-bw);k<i;k++)s-=B[i*w+(i-k)]*x[k];x[i]=s/B[i*w];}
  for(let i=nf-1;i>=0;i--){let s=x[i];const km=Math.min(nf-1,i+bw);for(let k=i+1;k<=km;k++)s-=B[k*w+(k-i)]*x[k];x[i]=s/B[i*w];}return x;}
function bandMul(B,nf,bw,x){const w=bw+1,y=new Float64Array(nf);for(let i=0;i<nf;i++){y[i]+=B[i*w]*x[i];for(let k=Math.max(0,i-bw);k<i;k++){const v=B[i*w+(i-k)];y[i]+=v*x[k];y[k]+=v*x[i];}}return y;}
function analyze(M,P,sign,opt){// sign 1 compression, -1 tension; opt.R: keep support reactions per snapshot
  const{nodes,els,W}=M,nn=nodes.length,nd=3*nn,dTop=sign===1?-1:1;
  for(const e of els){e.N=0;e.Mi=0;e.Mj=0;e.hi=false;e.hj=false;e.ax=false;}
  const pres=new Map();nodes.forEach(([x,y],i)=>{if(y<0.01){pres.set(3*i,0);pres.set(3*i+1,0);}else if(y>W-0.01){pres.set(3*i,0);pres.set(3*i+1,dTop);}});
  const ridx=new Int32Array(nd).fill(-1);let nf=0;for(let d=0;d<nd;d++)if(!pres.has(d))ridx[d]=nf++;
  let bw=0;for(const e of els){e.dofs=[3*e.i,3*e.i+1,3*e.i+2,3*e.j,3*e.j+1,3*e.j+2];const r=e.dofs.map(d=>ridx[d]).filter(v=>v>=0);bw=Math.max(bw,Math.max(...r)-Math.min(...r));}
  const w=bw+1,u=new Float64Array(nd),kr=1e-6*P.E*P.h*P.t**3/12;
  const Npt=e=>P.st*e.A,Npc=e=>P.sc*e.A,Mp=e=>(P.st+P.sc)/2*P.h*e.t*e.t/4;
  const wR=!!(opt&&opt.R),Racc=wR?new Float64Array(nd):null;
  const snaps=[{d:0,F:0,N:els.map(()=>0),Mi:els.map(()=>0),Mj:els.map(()=>0),u:new Float64Array(nd),h:els.map(()=>0)}];if(wR)snaps[0].R=new Float64Array(nd);
  let dTot=0,FTot=0,k0=0,Fy1=Infinity,Fb0=Infinity,mode='Sınır',U0=null;const events=[];const dmax=0.06*W;let vPrev=null;
  for(let step=0;step<80;step++){
    const B=new Float64Array(nf*w),Gb=new Float64Array(nf*w),F=new Float64Array(nf),E6=[];
    for(const e of els){const k=elK(e,P,e.N);E6.push(k);const K=k.K.map((r,i)=>r.map((v,j)=>v+k.kg[i][j]));k.Kt=K;
      for(let p=0;p<6;p++){const ri=ridx[e.dofs[p]];if(ri<0)continue;for(let q=0;q<6;q++){const dq=e.dofs[q],rj=ridx[dq];if(rj<0){const v=pres.get(dq);if(v)F[ri]-=K[p][q]*v;}else if(rj<=ri)B[ri*w+(ri-rj)]+=K[p][q];}}}
    for(let n=0;n<nn;n++){const r=ridx[3*n+2];if(r>=0)B[r*w]+=kr;}
    const bad=bandFactor(B,nf,bw);
    if(bad>=0&&step>0){mode=events.length&&events[events.length-1].type==='Burkulma'?'Burkulma':'Plastik çökme';break;}
    const x=bandSolve(B,nf,bw,F);const du=new Float64Array(nd);for(let d=0;d<nd;d++)du[d]=ridx[d]>=0?x[ridx[d]]:pres.get(d);
    let kF=0;const inc=[],dR=wR?new Float64Array(nd):null;
    els.forEach((e,q)=>{const k=E6[q],ue=e.dofs.map(d=>du[d]);const fg=k.Kt.map(r=>r.reduce((z,v,m)=>z+v*ue[m],0));
      [e.i,e.j].forEach((n,m)=>{if(nodes[n][1]>W-0.01)kF+=fg[3*m+1];});if(wR)e.dofs.forEach((d,m)=>{if(ridx[d]<0)dR[d]+=fg[m];});
      const ul=k.RT.map(r=>r.reduce((z,v,m)=>z+v*ue[m],0));const fl=k.kc.map(r=>r.reduce((z,v,m)=>z+v*ul[m],0));
      inc.push({n:fl[3],mi:fl[2],mj:-fl[5],U:0.5*ue.reduce((z,v,m)=>z+v*fg[m],0)});});
    kF=kF*dTop;// positive load in test direction
    if(step===0){k0=kF;U0=inc.map(o=>o.U);}
    if(!(kF>0.004*k0)){mode='Plastik çökme';break;}
    if(step===0){let dy=Infinity;els.forEach((e,q)=>{const o=inc[q],c=e.t/2;for(const m of[o.mi,o.mj]){const sN=o.n/e.A,sM=Math.abs(m)*c/e.I;const tf=sN+sM,cf=sN-sM;if(tf>0)dy=Math.min(dy,P.st/tf);if(cf<0)dy=Math.min(dy,P.sc/-cf);}});Fy1=dy*kF;}
    // global buckling
    let db=Infinity;{for(const e of els){}
      els.forEach((e,q)=>{const kg=elK(e,P,inc[q].n).kg;for(let p=0;p<6;p++){const ri=ridx[e.dofs[p]];if(ri<0)continue;for(let qq=0;qq<6;qq++){const rj=ridx[e.dofs[qq]];if(rj>=0&&rj<=ri)Gb[ri*w+(ri-rj)]-=kg[p][qq];}}});
      let v=vPrev&&vPrev.length===nf?Float64Array.from(vPrev):new Float64Array(nf);if(!vPrev)for(let i=0;i<nf;i++)v[i]=Math.sin(i*1.7+0.3)+0.5*Math.cos(i*0.37);const NIT=step===0?60:18;
      const ray=(vv)=>{const y=bandSolve(B,nf,bw,bandMul(Gb,nf,bw,vv));const gy=bandMul(Gb,nf,bw,y);let a1=0,a2=0;const gx=bandMul(Gb,nf,bw,vv);for(let i=0;i<nf;i++){a1+=y[i]*gy[i];a2+=y[i]*gx[i];}return{y,mu:a2!==0?a1/a2:0};};
      let mu=0,sh=0;for(let pass=0;pass<2;pass++){for(let it=0;it<NIT;it++){const r=ray(v);mu=r.mu;let y=r.y;if(sh)for(let i=0;i<nf;i++)y[i]+=sh*v[i];let nrm=0;for(let i=0;i<nf;i++)nrm+=y[i]*y[i];nrm=Math.sqrt(nrm)||1;for(let i=0;i<nf;i++)v[i]=y[i]/nrm;}
        mu=ray(v).mu;if(mu>0||pass===1)break;sh=-mu*1.1;}vPrev=v;
      if(mu>1e-14)db=1/mu;if(step===0)Fb0=db*kF;}
    // plastic events
    let dmin=Infinity,ev=null;
    els.forEach((e,q)=>{const o=inc[q],mp=Mp(e);
      const hingeD=(M,m)=>{let best=Infinity;for(const s of[1,-1])for(const ten of[true,false]){const Np=ten?Npt(e):Npc(e);const A2=o.n*o.n/(Np*Np),B2=s*m/mp+2*e.N*o.n/(Np*Np),C2=s*M/mp+e.N*e.N/(Np*Np)-1;
          const roots=[];if(Math.abs(A2)<1e-18){if(Math.abs(B2)>1e-18)roots.push(-C2/B2);}else{const D=B2*B2-4*A2*C2;if(D>=0){const sq=Math.sqrt(D);roots.push((-B2-sq)/(2*A2),(-B2+sq)/(2*A2));}}
          for(const r of roots)if(r>1e-12&&s*(M+r*m)>=0&&((e.N+r*o.n)>=0)===ten&&r<best)best=r;}return best;};
      if(!e.hi){const d=hingeD(e.Mi,o.mi);if(d<dmin){dmin=d;ev={q,type:'Plastik mafsal',end:'i'};}}
      if(!e.hj){const d=hingeD(e.Mj,o.mj);if(d<dmin){dmin=d;ev={q,type:'Plastik mafsal',end:'j'};}}
      if(!e.ax){let d=Infinity,ty='';if(o.n<0&&e.N>-Npc(e)){d=(-Npc(e)-e.N)/o.n;ty='Ezilme';}else if(o.n>0){d=Math.max(0,(Npt(e)-e.N)/o.n);ty='Akma (çekme)';}if(ty==='Akma (çekme)'?d<=dmin*(1+1e-6):d>1e-12&&d<dmin){dmin=d;ev={q,type:ty};}}});
    let dd=Math.min(dmin,db,dmax-dTot),kind=dd===db?'b':dd===dmin?'p':'lim';if(!(dd>0))dd=0;
    els.forEach((e,q)=>{e.N+=dd*inc[q].n;e.Mi+=dd*inc[q].mi;e.Mj+=dd*inc[q].mj;});for(let d=0;d<nd;d++)u[d]+=dd*du[d];if(wR)for(let d=0;d<nd;d++)Racc[d]+=dd*dR[d];dTot+=dd;FTot+=dd*kF;
    let label=null;
    if(kind==='p'&&ev){const e=els[ev.q];if(ev.type==='Plastik mafsal'){if(ev.end==='i')e.hi=true;else e.hj=true;}else{e.ax=true;e.hi=true;e.hj=true;}label={type:ev.type,el:ev.q,F:FTot,d:dTot};events.push(label);}
    else if(kind==='b'){label={type:'Burkulma',el:-1,F:FTot,d:dTot};events.push(label);}
    snaps.push({d:dTot,F:FTot,N:els.map(e=>e.N),Mi:els.map(e=>e.Mi),Mj:els.map(e=>e.Mj),u:Float64Array.from(u),h:els.map(e=>(e.hi?1:0)|(e.hj?2:0)|(e.ax?4:0)),ev:label});if(wR)snaps.at(-1).R=Float64Array.from(Racc);
    if(kind==='b'){mode='Burkulma';break;}if(label&&label.type==='Akma (çekme)'){mode='Kopma';break;}if(kind==='lim'){mode='Sınır';break;}
  }
  let Fpk=0;for(const s of snaps)Fpk=Math.max(Fpk,s.F);
  return{k0,Fy1,Fb0,Fpk,mode,snaps,events,U0};}
