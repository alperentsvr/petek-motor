const SHAPES=[{k:'tri',n:'Üçgen'},{k:'sq',n:'Kare (45°)'},{k:'pen',n:'Beşgen'},{k:'hex',n:'Altıgen'}];
function latticeSegs(shape,a,W,rot90){
  const c=W/2,out=[],seen=new Set(),Rg=W*0.75+2*a;
  const r3=v=>Math.round(v*1000);
  const add=(x1,y1,x2,y2)=>{
    if(rot90){const t1=x1;x1=c-(y1-c);y1=c+(t1-c);const t2=x2;x2=c-(y2-c);y2=c+(t2-c);}
    let k1=r3(x1)+','+r3(y1),k2=r3(x2)+','+r3(y2);const k=k1<k2?k1+'|'+k2:k2+'|'+k1;
    if(seen.has(k))return;seen.add(k);out.push([x1,y1,x2,y2]);};
  const inR=(x,y)=>Math.abs(x-c)<=Rg&&Math.abs(y-c)<=Rg;
  if(shape==='tri'){const h=a*Math.sqrt(3)/2,n=Math.ceil(2*Rg/a)+2;
    for(let j=-n;j<=n;j++)for(let i=-n;i<=n;i++){const x=c+i*a+j*a/2,y=c+j*h;if(!inR(x,y))continue;
      add(x,y,x+a,y);add(x,y,x+a/2,y+h);add(x,y,x-a/2,y+h);}}
  else if(shape==='sq'){const d=a/Math.SQRT2,n=Math.ceil(2*Rg/d)+2;
    for(let j=-n;j<=n;j++)for(let i=-n;i<=n;i++){const x=c+(i+j)*d,y=c+(i-j)*d;if(!inR(x,y))continue;
      add(x,y,x+d,y+d);add(x,y,x+d,y-d);}}
  else if(shape==='hex'){const n=Math.ceil(Rg/a)+2,s3=Math.sqrt(3);
    for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++){const cx=c+1.5*a*i,cy=c+s3*a*(j+(i&1?0.5:0));if(!inR(cx,cy))continue;
      for(let k=0;k<6;k++){const a1=k*Math.PI/3,a2=(k+1)*Math.PI/3;add(cx+a*Math.cos(a1),cy+a*Math.sin(a1),cx+a*Math.cos(a2),cy+a*Math.sin(a2));}}}
  else if(shape==='pen'){
    const R=a/(2*Math.sin(Math.PI/5)),lim=W/2+2*R;
    const p0=[];for(let k=0;k<5;k++){const t=Math.PI/2+k*2*Math.PI/5;p0.push([c+R*Math.cos(t),c+R*Math.sin(t)]);}
    const polys=[p0],cen=[[c,c]],q=[0];
    const proj=(p,nx,ny)=>{let mn=1e18,mx=-1e18;for(const v of p){const d=v[0]*nx+v[1]*ny;if(d<mn)mn=d;if(d>mx)mx=d;}return[mn,mx];};
    const overlap=(A,B)=>{for(const P of[A,B])for(let i=0;i<P.length;i++){const u=P[i],v=P[(i+1)%P.length];const nx=-(v[1]-u[1]),ny=v[0]-u[0],L=Math.hypot(nx,ny);
        const a1=proj(A,nx/L,ny/L),b1=proj(B,nx/L,ny/L);if(a1[1]<=b1[0]+a*0.01||b1[1]<=a1[0]+a*0.01)return false;}return true;};
    while(q.length){const pi=q.shift(),p=polys[pi],pc=cen[pi];
      for(let e=0;e<5;e++){const u=p[e],v=p[(e+1)%5],mx=(u[0]+v[0])/2,my=(u[1]+v[1])/2;
        const cc=[2*mx-pc[0],2*my-pc[1]];if(Math.abs(cc[0]-c)>lim||Math.abs(cc[1]-c)>lim)continue;
        let ok=true;for(let j=0;j<cen.length&&ok;j++){const d=Math.hypot(cen[j][0]-cc[0],cen[j][1]-cc[1]);if(d<0.01*a)ok=false;else if(d<2.2*R&&overlap(polys[j],p.map(w=>[2*mx-w[0],2*my-w[1]])))ok=false;}
        if(!ok)continue;polys.push(p.map(w=>[2*mx-w[0],2*my-w[1]]));cen.push(cc);q.push(polys.length-1);}}
    for(const p of polys)for(let e=0;e<5;e++){const u=p[e],v=p[(e+1)%5];add(u[0],u[1],v[0],v[1]);}
  }
  return out;
}
function clip(s,W){let[x1,y1,x2,y2]=s;const dx=x2-x1,dy=y2-y1;let t0=0,t1=1;
  const P=[-dx,dx,-dy,dy],Q=[x1,W-x1,y1,W-y1];
  for(let i=0;i<4;i++){if(Math.abs(P[i])<1e-12){if(Q[i]<-1e-9)return null;}else{const r=Q[i]/P[i];if(P[i]<0){if(r>t1)return null;if(r>t0)t0=r;}else{if(r<t0)return null;if(r<t1)t1=r;}}}
  if(t1-t0<1e-9)return null;return[x1+t0*dx,y1+t0*dy,x1+t1*dx,y1+t1*dy];}
function clippedLattice(shape,a,W,rot){
  const e=0.01,on=(s)=>(Math.abs(s[0])<e&&Math.abs(s[2])<e)||(Math.abs(s[0]-W)<e&&Math.abs(s[2]-W)<e)||(Math.abs(s[1])<e&&Math.abs(s[3])<e)||(Math.abs(s[1]-W)<e&&Math.abs(s[3]-W)<e);
  return latticeSegs(shape,a,W,rot).map(s=>clip(s,W)).filter(s=>s&&Math.hypot(s[2]-s[0],s[3]-s[1])>0.2&&!on(s));}
function massOf(shape,a,P){let L=0;for(const s of clippedLattice(shape,a,P.W,P.rot))L+=Math.hypot(s[2]-s[0],s[3]-s[1]);
  return (L*P.t+4*P.W*P.tf)*P.h*P.rho/1000;}
function sizeFor(shape,P,target){let lo=3,hi=90;const mlo=massOf(shape,lo,P),mhi=massOf(shape,hi,P);
  if(target>=mlo)return{a:lo,clamp:'lo'};if(target<=mhi)return{a:hi,clamp:'hi'};
  for(let i=0;i<34;i++){const m=(lo+hi)/2;if(massOf(shape,m,P)>target)lo=m;else hi=m;}
  // pick closer of lo/hi
  const a1=massOf(shape,lo,P),a2=massOf(shape,hi,P);return{a:Math.abs(a1-target)<Math.abs(a2-target)?lo:hi};}
function buildGeom(shape,a,P){
  const W=P.W;const S=clippedLattice(shape,a,W,P.rot).map(s=>[...s,'w']);
  S.push([0,0,W,0,'B'],[0,W,W,W,'T'],[0,0,0,W,'L'],[W,0,W,W,'R']);
  const n=S.length,ts=S.map(()=>[0,1]),tol=0.02;
  const bb=S.map(s=>[Math.min(s[0],s[2])-tol,Math.max(s[0],s[2])+tol,Math.min(s[1],s[3])-tol,Math.max(s[1],s[3])+tol]);
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){const A=bb[i],B=bb[j];if(A[1]<B[0]||B[1]<A[0]||A[3]<B[2]||B[3]<A[2])continue;
    const[x1,y1,x2,y2]=S[i],[x3,y3,x4,y4]=S[j];const rx=x2-x1,ry=y2-y1,sx=x4-x3,sy=y4-y3,Li=Math.hypot(rx,ry),Lj=Math.hypot(sx,sy);
    const den=rx*sy-ry*sx,qx=x3-x1,qy=y3-y1;
    if(Math.abs(den)>1e-7*Li*Lj){const t=(qx*sy-qy*sx)/den,u=(qx*ry-qy*rx)/den,e1=tol/Li,e2=tol/Lj;
      if(t>-e1&&t<1+e1&&u>-e2&&u<1+e2){ts[i].push(Math.min(1,Math.max(0,t)));ts[j].push(Math.min(1,Math.max(0,u)));}}
    else if(Math.abs(qx*ry-qy*rx)/Li<tol){
      for(const[px,py]of[[x3,y3],[x4,y4]]){const t=((px-x1)*rx+(py-y1)*ry)/(Li*Li);if(t>0&&t<1)ts[i].push(t);}
      for(const[px,py]of[[x1,y1],[x2,y2]]){const u=((px-x3)*sx+(py-y3)*sy)/(Lj*Lj);if(u>0&&u<1)ts[j].push(u);}}}
  const X=[],Y=[],grid=new Map(),cs=0.1;
  const nid=(x,y)=>{const gx=Math.floor(x/cs),gy=Math.floor(y/cs);for(let a1=-1;a1<=1;a1++)for(let b1=-1;b1<=1;b1++){const l=grid.get((gx+a1)+','+(gy+b1));if(l)for(const id of l)if(Math.hypot(X[id]-x,Y[id]-y)<0.05)return id;}
    const id=X.length;X.push(x);Y.push(y);const k=gx+','+gy;(grid.get(k)||grid.set(k,[]).get(k)).push(id);return id;};
  let E=[];
  S.forEach((s,i)=>{const t=[...new Set(ts[i].map(v=>Math.round(v*1e7)/1e7))].sort((p,q)=>p-q);
    let prev=nid(s[0],s[1]);for(let k=1;k<t.length;k++){const x=s[0]+t[k]*(s[2]-s[0]),y=s[1]+t[k]*(s[3]-s[1]);const id=nid(x,y);if(id!==prev)E.push([prev,id,s[4]]);prev=id;}});
  // snap near-boundary nodes onto the frame (a lattice vertex within the merge tolerance would lift the frame node off it)
  const sn=v=>{const d=Math.abs(v),e=Math.abs(W-v);return d>1e-9&&d<0.06?0:e>1e-9&&e<0.06?W:v;};for(let i=0;i<X.length;i++){X[i]=sn(X[i]);Y[i]=sn(Y[i]);}
  // collapse short edges
  const par=X.map((_,i)=>i),f=i=>par[i]===i?i:(par[i]=f(par[i]));
  const onB=i=>X[i]<0.01||Y[i]<0.01||X[i]>W-0.01||Y[i]>W-0.01;
  for(const[a1,b1]of E){if(Math.hypot(X[a1]-X[b1],Y[a1]-Y[b1])<0.8){let r1=f(a1),r2=f(b1);if(r1===r2)continue;if(onB(r2)&&!onB(r1))[r1,r2]=[r2,r1];par[r2]=r1;}}
  const seen=new Map();const E2=[];
  for(const[a1,b1,tg]of E){const p=f(a1),q=f(b1);if(p===q)continue;const k=p<q?p+'_'+q:q+'_'+p;if(seen.has(k)){if(tg!=='w')E2[seen.get(k)][2]=tg;continue;}seen.set(k,E2.length);E2.push([p,q,tg]);}
  // connectivity from bottom
  const adj=new Map();for(const[p,q]of E2){(adj.get(p)||adj.set(p,[]).get(p)).push(q);(adj.get(q)||adj.set(q,[]).get(q)).push(p);}
  const vis=new Set(),st=[];for(const k of adj.keys())if(Y[k]<0.01){vis.add(k);st.push(k);}
  while(st.length){const u=st.pop();for(const v of adj.get(u)||[])if(!vis.has(v)){vis.add(v);st.push(v);}}
  const used=[...vis].sort((p,q)=>(Y[p]-Y[q])||(X[p]-X[q]));const map=new Map(used.map((o,i)=>[o,i]));
  const nodes=used.map(o=>[X[o],Y[o]]);
  const els=E2.filter(e=>vis.has(e[0])&&vis.has(e[1])).map(([p,q,tg])=>({i:map.get(p),j:map.get(q),tg}));
  return{nodes,els};
}
