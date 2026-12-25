import{c as H,P as R,u as J,r as g,j as t,R as $,B as b,F as Q,I as L,T as z,b as U,A as W,_ as Y,d as A}from"./index-F43L3Uys.js";import{o as N,u as Z,T as ee}from"./useDocument-DqHkCfnx.js";import{d as te,p as se,a as ae}from"./prepareForCopy-EANiDbY5.js";import{P as ne,T as oe}from"./Thumbnails-DqBl96mH.js";import{X as re}from"./x-zyxurA9O.js";import{P as ie}from"./plus-B3uPh_vW.js";/**
 * @license lucide-react v0.562.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const ce=[["circle",{cx:"12",cy:"12",r:"10",key:"1mglay"}],["path",{d:"m9 12 2 2 4-4",key:"dzmm74"}]],le=H("circle-check",ce);function pe(i,r){const a=/^(\d+)(?:[-‐‑‒–—−~](\d+))?$/.exec(i.normalize("NFKC").replace(/\s/g,""));if(!a)return null;const s=Number(a[1]),n=Number(a[2]??a[1]);return s>=1&&s<=n&&n<=r?{from:s,to:n}:null}function de(i,r){const a=[];for(let s=1;s<=i;s+=r)a.push({from:s,to:Math.min(s+r-1,i)});return a}const M=({from:i,to:r})=>Array.from({length:r-i+1},(a,s)=>i+s);function ue(i,r){const a=[],s=({from:d,to:p})=>d===p?`${d}`:`${d}-${p}`,n=new Set(r.map(s)),l=new Set;for(const d of r){const p=s(d);let h=p;for(let o=2;l.has(h)||h!==p&&n.has(h);o+=1)h=`${p}-${o}`;l.add(h),a.push(N(i,"split",h))}return a}async function me(i,r){const a=await R.load(i,{updateMetadata:!1});te(a);const s=[];for(const n of r){const l=await R.create();(await l.copyPages(a,n.map(p=>p-1))).forEach(p=>l.addPage(p)),s.push(await l.save())}return s}const he=[["ranges","範圍"],["every","每 N 頁"],["pick","挑選"]],fe=A.div`
  position: absolute;
  inset: 0;
  background: rgba(245, 245, 247, 0.78);
`,ge=A.button`
  position: absolute;
  inset: 0;
  width: 100%;
  padding: 0;
  border: 3px solid transparent;
  background: rgba(245, 245, 247, 0.55);
  color: ${z.colors.primary};
  cursor: pointer;

  &[aria-pressed='true'] {
    border-color: ${z.colors.primary};
    background: none;
  }

  svg {
    position: absolute;
    top: 12px;
    right: 12px;
    fill: white;
  }
`;function Se(){const{files:i,finish:r,setDirty:a,confirm:s}=J(),[n]=i,l=n.info.pageCount,d=Z(n.bytes),[p,h]=g.useState(1),[o,B]=g.useState("ranges"),[m,k]=g.useState([{id:0,text:""}]),[j,O]=g.useState("1"),[y,v]=g.useState(new Set),[K,S]=g.useState(!1),[V,_]=g.useState(!1),w=m.map(({text:e})=>pe(e,l)),E=/^\d+$/.test(j)?Number(j):0,F=o==="every"?E>0?de(l,E):[]:w,C=F.filter(e=>e!==null),P=o==="pick"?y.size?[[...y].sort((e,c)=>e-c)]:[]:C.map(M),X=P.length>0&&(o==="pick"||C.length===F.length),T=new Set(P.flat()),D=y.size>0||m.length>1||m[0].text!=="";g.useEffect(()=>a(D),[D,a]);const I=e=>v(c=>{const u=new Set(c);return u.delete(e)||u.add(e),u}),q=async()=>{S(!0),_(!1);try{const e=await se(n,f=>s(`${ae(f)}將轉為圖片`));if(!e){S(!1);return}const c=await me(e,P),u=o==="pick"?[N(n.name,"split")]:ue(n.name,C);if(c.length===1){r({name:u[0],bytes:c[0],mime:"application/pdf"});return}const{zipSync:x}=await Y(async()=>{const{zipSync:f}=await import("./browser-ZoH44zxW.js");return{zipSync:f}},[]);r({name:N(n.name,"split").replace(/\.pdf$/,".zip"),bytes:x(Object.fromEntries(c.map((f,G)=>[u[G],f])),{level:0}),mime:"application/zip"})}catch(e){console.error(e),_(!0),S(!1)}};return t.jsx(ee,{title:"分割",fileName:n.name,thumbnails:d&&t.jsx(oe,{doc:d,current:o==="pick"?void 0:p,selected:o==="pick"?e=>y.has(e):void 0,onSelect:o==="pick"?I:void 0}),canFinish:X,busy:K&&"處理中",onFinish:()=>void q(),options:t.jsxs(t.Fragment,{children:[t.jsx($,{role:"radiogroup","aria-label":"分割方式",children:he.map(([e,c])=>t.jsx(b,{role:"radio","aria-checked":o===e,style:{flex:1,padding:"0 8px"},onClick:()=>B(e),children:c},e))}),o==="ranges"&&t.jsxs(Q,{children:[m.map(({id:e,text:c},u)=>t.jsxs($,{children:[t.jsx(L,{"aria-label":`範圍 ${u+1}`,"aria-invalid":c!==""&&!w[u],placeholder:`1-${l}`,value:c,style:c!==""&&!w[u]?{borderColor:z.colors.danger}:void 0,onChange:x=>k(m.map(f=>f.id===e?{id:e,text:x.target.value}:f))}),m.length>1&&t.jsx(U,{"aria-label":`移除第 ${u+1} 個範圍`,onClick:()=>k(m.filter(x=>x.id!==e)),children:t.jsx(re,{size:18})})]},e)),t.jsxs(b,{onClick:()=>k([...m,{id:Math.max(...m.map(e=>e.id))+1,text:""}]),children:[t.jsx(ie,{size:18,"aria-hidden":!0})," 新增範圍"]})]}),o==="every"&&t.jsx(L,{"aria-label":"頁數",type:"number",min:1,max:l,value:j,onChange:e=>O(e.target.value)}),o==="pick"&&t.jsxs($,{children:[t.jsx(b,{style:{flex:1},onClick:()=>v(new Set(M({from:1,to:l}))),children:"全選"}),t.jsx(b,{style:{flex:1},disabled:!y.size,onClick:()=>v(new Set),children:"清除"})]}),V&&t.jsx(W,{role:"alert",children:"無法完成，請再試一次"})]}),children:d&&t.jsx(ne,{doc:d,onCurrentPage:h,overlay:e=>o==="pick"?t.jsx(ge,{type:"button","aria-label":`挑選第 ${e} 頁`,"aria-pressed":y.has(e),onClick:()=>I(e),children:y.has(e)&&t.jsx(le,{size:36,"aria-hidden":!0})}):T.size>0&&!T.has(e)&&t.jsx(fe,{})})})}export{Se as default};
