function analyzeForce(M,P,sup,loads){
  const{nodes,els,W}=M,nn=nodes.length,nd=3*nn;
  for(const e of els){e.N=0;e.Mi=0;e.Mj=0;e.hi=false;e.hj=false;e.ax=false;}
  const pres=new Map(),e0=0.01;
  nodes.forEach(([x,y],i)=>{const b=y<e0,t=y>W-e0,l=x<e0,r=x>W-e0;if(b||(sup!=='alt'&&t)||(sup==='dort'&&(l||r))){pres.set(3*i,0);pres.set(3*i+1,0);}});
  const Fx=new Float64Array(nd),applied=[];
  for(const L of loads){let bi=-1,bd=1e18;nodes.forEach(([x,y],i)=>{if(pres.has(3*i))return;const d=(x-L.x)**2+(y-L.y)**2;if(d<bd){bd=d;bi=i;}});if(bi<0)continue;
    const a=L.ang*Math.PI/180;Fx[3*bi]+=L.F*Math.cos(a);Fx[3*bi+1]+=L.F*Math.sin(a);applied.push({node:bi,x:nodes[bi][0],y:nodes[bi][1],F:L.F,ang:L.ang,id:L.id});}
  const ridx=new Int32Array(nd).fill(-1);let nf=0;for(let d=0;d<nd;d++)if(!pres.has(d))ridx[d]=nf++;
  let bw=0;for(const e of els){e.dofs=[3*e.i,3*e.i+1,3*e.i+2,3*e.j,3*e.j+1,3*e.j+2];const r=e.dofs.map(d=>ridx[d]).filter(v=>v>=0);if(r.length)bw=Math.max(bw,Math.max(...r)-Math.min(...r));}
  const w=bw+1,u=new Float64Array(nd),kr=1e-6*P.E*P.h*P.t**3/12,F=new Float64Array(nf);for(let d=0;d<nd;d++)if(ridx[d]>=0)F[ridx[d]]=Fx[d];
  const Npt=e=>P.st*e.A,Npc=e=>P.sc*e.A,Mp=e=>(P.st+P.sc)/2*P.h*e.t*e.t/4;
  const zero=()=>({lam:0,N:els.map(()=>0),Mi:els.map(()=>0),Mj:els.map(()=>0),u:new Float64Array(nd),h:els.map(()=>0),R:new Float64Array(nd)});
  const snaps=[zero()],events=[];let lam=0,c0=0,Ly1=Infinity,Lb0=Infinity,mode='Sınır',vPrev=null;const Racc=new Float64Array(nd);
  if(!applied.length||!nf)return{snaps,events,mode:'Yük yok',Ly1,Lb0,lamU:0,applied};
  for(let step=0;step<120;step++){
    const B=new Float64Array(nf*w),Gb=new Float64Array(nf*w),E6=[];
    for(const e of els){const k=elK(e,P,e.N);k.Kt=k.K.map((r,i)=>r.map((v,j)=>v+k.kg[i][j]));E6.push(k);
      for(let p=0;p<6;p++){const ri=ridx[e.dofs[p]];if(ri<0)continue;for(let q=0;q<6;q++){const rj=ridx[e.dofs[q]];if(rj>=0&&rj<=ri)B[ri*w+(ri-rj)]+=k.Kt[p][q];}}}
    for(let n=0;n<nn;n++){const r=ridx[3*n+2];if(r>=0)B[r*w]+=kr;}
    const bad=bandFactor(B,nf,bw);
    if(bad>=0&&step>0){mode=events.length&&events.at(-1).type==='Burkulma'?'Burkulma':'Çökme';break;}
    const x=bandSolve(B,nf,bw,F);let fu=0;for(let i=0;i<nf;i++)fu+=F[i]*x[i];
    if(step===0)c0=fu;else if(fu>250*c0){mode='Çökme';break;}
    const du=new Float64Array(nd);for(let d=0;d<nd;d++)if(ridx[d]>=0)du[d]=x[ridx[d]];
    const inc=[],dR=new Float64Array(nd);
    els.forEach((e,q)=>{const k=E6[q],ue=e.dofs.map(d=>du[d]);const fg=k.Kt.map(r=>r.reduce((z,v,m)=>z+v*ue[m],0));e.dofs.forEach((d,m)=>{if(ridx[d]<0)dR[d]+=fg[m];});
      const ul=k.RT.map(r=>r.reduce((z,v,m)=>z+v*ue[m],0));const fl=k.kc.map(r=>r.reduce((z,v,m)=>z+v*ul[m],0));inc.push({n:fl[3],mi:fl[2],mj:-fl[5]});});
    if(step===0){let dy=Infinity;els.forEach((e,q)=>{const o=inc[q],c=e.t/2;for(const m of[o.mi,o.mj]){const sN=o.n/e.A,sM=Math.abs(m)*c/e.I;const tf=sN+sM,cf=sN-sM;if(tf>0)dy=Math.min(dy,P.st/tf);if(cf<0)dy=Math.min(dy,P.sc/-cf);}});Ly1=dy;}
    let db=Infinity;{els.forEach((e,q)=>{const kg=elK(e,P,inc[q].n).kg;for(let p=0;p<6;p++){const ri=ridx[e.dofs[p]];if(ri<0)continue;for(let qq=0;qq<6;qq++){const rj=ridx[e.dofs[qq]];if(rj>=0&&rj<=ri)Gb[ri*w+(ri-rj)]-=kg[p][qq];}}});
      let v=vPrev&&vPrev.length===nf?Float64Array.from(vPrev):new Float64Array(nf);if(!vPrev)for(let i=0;i<nf;i++)v[i]=Math.sin(i*1.7+0.3)+0.5*Math.cos(i*0.37);const NIT=step===0?60:18;
      const ray=vv=>{const gx=bandMul(Gb,nf,bw,vv),y=bandSolve(B,nf,bw,gx),gy=bandMul(Gb,nf,bw,y);let a1=0,a2=0;for(let i=0;i<nf;i++){a1+=y[i]*gy[i];a2+=y[i]*gx[i];}return{y,mu:a2!==0?a1/a2:0};};
      let mu=0,sh=0;for(let pass=0;pass<2;pass++){for(let it=0;it<NIT;it++){const r=ray(v);mu=r.mu;const y=r.y;if(sh)for(let i=0;i<nf;i++)y[i]+=sh*v[i];let nr=0;for(let i=0;i<nf;i++)nr+=y[i]*y[i];nr=Math.sqrt(nr)||1;for(let i=0;i<nf;i++)v[i]=y[i]/nr;}
        mu=ray(v).mu;if(mu>0||pass===1)break;sh=-mu*1.1;}vPrev=v;if(mu>1e-14)db=1/mu;if(step===0)Lb0=db;}
    let dmin=Infinity,ev=null;
    els.forEach((e,q)=>{const o=inc[q],mp=Mp(e);
      const hingeD=(Mv,m)=>{let best=Infinity;for(const s of[1,-1])for(const ten of[true,false]){const Np=ten?Npt(e):Npc(e);const A2=o.n*o.n/(Np*Np),B2=s*m/mp+2*e.N*o.n/(Np*Np),C2=s*Mv/mp+e.N*e.N/(Np*Np)-1;const roots=[];
          if(Math.abs(A2)<1e-18){if(Math.abs(B2)>1e-18)roots.push(-C2/B2);}else{const D=B2*B2-4*A2*C2;if(D>=0){const sq=Math.sqrt(D);roots.push((-B2-sq)/(2*A2),(-B2+sq)/(2*A2));}}
          for(const r of roots)if(r>1e-12&&s*(Mv+r*m)>=0&&((e.N+r*o.n)>=0)===ten&&r<best)best=r;}return best;};
      if(!e.hi){const d=hingeD(e.Mi,o.mi);if(d<dmin){dmin=d;ev={q,type:'Plastik mafsal',end:'i'};}}
      if(!e.hj){const d=hingeD(e.Mj,o.mj);if(d<dmin){dmin=d;ev={q,type:'Plastik mafsal',end:'j'};}}
      if(!e.ax){let d=Infinity,ty='';if(o.n<0&&e.N>-Npc(e)){d=(-Npc(e)-e.N)/o.n;ty='Ezilme';}else if(o.n>0){d=Math.max(0,(Npt(e)-e.N)/o.n);ty='Kopma';}if(ty==='Kopma'?d<=dmin*(1+1e-6):d>1e-12&&d<dmin){dmin=d;ev={q,type:ty};}}});
    // stop at lam=1 as a snapshot, then continue to capacity
    const toOne=lam<1-1e-12?1-lam:Infinity;
    let dd=Math.min(dmin,db,toOne,80-lam),kind=dd===db?'b':dd===toOne?'one':dd===dmin?'p':'lim';if(!(dd>0))dd=0;
    els.forEach((e,q)=>{e.N+=dd*inc[q].n;e.Mi+=dd*inc[q].mi;e.Mj+=dd*inc[q].mj;});for(let d=0;d<nd;d++){u[d]+=dd*du[d];Racc[d]+=dd*dR[d];}lam+=dd;
    let label=null;
    if(kind==='p'&&ev){const e=els[ev.q];if(ev.type==='Plastik mafsal'){if(ev.end==='i')e.hi=true;else e.hj=true;}else{e.ax=true;e.hi=true;e.hj=true;}label={type:ev.type,el:ev.q,lam};events.push(label);}
    else if(kind==='b'){label={type:'Burkulma',el:-1,lam};events.push(label);}
    snaps.push({lam,N:els.map(e=>e.N),Mi:els.map(e=>e.Mi),Mj:els.map(e=>e.Mj),u:Float64Array.from(u),h:els.map(e=>(e.hi?1:0)|(e.hj?2:0)|(e.ax?4:0)),R:Float64Array.from(Racc),ev:label});
    if(kind==='b'){mode='Burkulma';break;}if(label&&label.type==='Kopma'){mode='Kopma';break;}if(kind==='lim'){mode='Sınır';break;}
  }
  return{snaps,events,mode,Ly1,Lb0,lamU:lam,applied,sup:[...pres.keys()].filter(d=>d%3===1).map(d=>(d-1)/3)};}
// Rijit plakayla üst kenardan pres (sign 1) ya da çekme (sign -1): alt kenar sabit, üst kenar plakaya bağlı.
// Deplasman kontrollü analyze() sonucunu kuvvet laboratuvarının biçimine çevirir: lam = F / Ft.
function analyzePlaten(M,P,sign,Ft){const T=analyze(M,P,sign,{R:true}),f=Ft>0?Ft:1;
  return{snaps:T.snaps.map(s=>({...s,lam:s.F/f})),events:T.events.map(e=>({...e,type:e.type==='Akma (çekme)'?'Kopma':e.type,lam:e.F/f})),mode:T.mode,Ly1:T.Fy1/f,Lb0:T.Fb0/f,lamU:T.Fpk/f,applied:[],
    platen:{sign,F:Ft,k0:T.k0,Fy1:T.Fy1,Fpk:T.Fpk,Fb0:T.Fb0,dEnd:T.snaps.at(-1).d}};}
