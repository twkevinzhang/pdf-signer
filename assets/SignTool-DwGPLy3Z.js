import{c as K,P as se,r as h,j as e,I as L,A as te,B as T,T as g,d as P,u as le,R as H,S as J,F as N}from"./index-F43L3Uys.js";import{u as ce,T as de,o as ue}from"./useDocument-DqHkCfnx.js";import{d as he,n as pe,i as U,I as ge,t as oe,a as xe,c as me}from"./drawImageUpright-D7bxGSKl.js";import{u as fe,T as ye,H as be}from"./useHistory-BjQWtQgJ.js";import{P as we,T as je}from"./Thumbnails-DqBl96mH.js";import{P as ve}from"./plus-B3uPh_vW.js";import"./pageGeometry-BKZTg8uM.js";/**
 * @license lucide-react v0.562.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const ke=[["path",{d:"M16 19h6",key:"xwg31i"}],["path",{d:"M16 2v4",key:"4m81vk"}],["path",{d:"M19 16v6",key:"tddt3s"}],["path",{d:"M21 12.598V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8.5",key:"1glfrc"}],["path",{d:"M3 10h18",key:"8toen8"}],["path",{d:"M8 2v4",key:"1cmpym"}]],Pe=K("calendar-plus",ke);/**
 * @license lucide-react v0.562.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const $e=[["path",{d:"M21 21H8a2 2 0 0 1-1.42-.587l-3.994-3.999a2 2 0 0 1 0-2.828l10-10a2 2 0 0 1 2.829 0l5.999 6a2 2 0 0 1 0 2.828L12.834 21",key:"g5wo59"}],["path",{d:"m5.082 11.09 8.828 8.828",key:"1wx5vj"}]],Se=K("eraser",$e);/**
 * @license lucide-react v0.562.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const Ce=[["path",{d:"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2",key:"1yyitq"}],["circle",{cx:"9",cy:"7",r:"4",key:"nufk8"}],["line",{x1:"19",x2:"19",y1:"8",y2:"14",key:"1bvyxn"}],["line",{x1:"22",x2:"16",y1:"11",y2:"11",key:"1shjgl"}]],De=K("user-plus",Ce);async function Me(t,d){const s=await se.load(t,{updateMetadata:!1}),p=new Map;for(const{page:a,rect:n,image:i}of d){let u=p.get(i);u||(u=await s.embedPng(i.bytes),p.set(i,u)),he(s.getPage(a-1),u,n)}return s.save({updateFieldAppearances:!1})}function O(t,d){const s=t.getFullYear(),p=t.getMonth()+1,a=t.getDate();if(d==="roc")return`民國${s-1911}年${p}月${a}日`;const n=i=>String(i).padStart(2,"0");return`${s}/${n(p)}/${n(a)}`}const _="BiauKai, 標楷體, DFKai-SB, serif",q=[{name:"Caveat",family:`Caveat, ${_}`,bold:!0},{name:"Dancing Script",family:`'Dancing Script', ${_}`,bold:!0},{name:"Great Vibes",family:`'Great Vibes', ${_}`,bold:!1}],ne="#14213d",Te=[["draw","手寫"],["type","打字"],["upload","上傳"]],Fe=P.dialog`
  width: min(560px, calc(100vw - 24px));
  box-sizing: border-box;
  padding: 20px;
  border: 0;
  border-radius: ${g.radius.large};
  color: ${g.colors.text};

  &::backdrop {
    background: rgba(0, 0, 0, 0.35);
  }
`,Ie=P.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  margin-bottom: 16px;
  border-bottom: 1px solid ${g.colors.border};

  button {
    min-height: 44px;
    border: 0;
    border-bottom: 3px solid transparent;
    background: none;
    color: ${g.colors.muted};
    font: inherit;
    font-weight: 650;
    cursor: pointer;
  }

  button[aria-selected='true'] {
    border-color: ${g.colors.primary};
    color: ${g.colors.text};
  }
`,ze=P.div`
  height: 240px;
  display: flex;
  flex-direction: column;
  gap: 12px;
`,Be=P.div`
  position: relative;
  flex: 1;
  border: 1px solid ${g.colors.border};
  border-radius: ${g.radius.medium};

  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    touch-action: none;
    cursor: crosshair;
  }

  button {
    position: absolute;
    top: 8px;
    right: 8px;
  }
`,Ue=P.label`
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 14px;
  border: 1px solid ${g.colors.border};
  border-radius: ${g.radius.medium};
  overflow: hidden;
  font-size: 30px;
  white-space: nowrap;
  cursor: pointer;

  &:has(input:checked) {
    border-color: ${g.colors.primary};
  }
`,Ae=P.label`
  flex: 1;
  min-height: 0;
  display: grid;
  place-items: center;
  border: 2px dashed ${g.colors.border};
  border-radius: ${g.radius.medium};
  color: ${g.colors.primary};
  cursor: pointer;

  input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  img {
    max-width: 90%;
    max-height: 200px;
  }
`,Ee=P.div`
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;
`;function He({canvasRef:t,onInk:d}){const s=h.useRef(null);h.useEffect(()=>{const n=t.current;n.width=n.clientWidth*3,n.height=n.clientHeight*3},[t]);const p=n=>{const i=t.current.getBoundingClientRect();return{x:(n.clientX-i.left)/i.width*t.current.width,y:(n.clientY-i.top)/i.height*t.current.height}},a=n=>{const i=t.current.getContext("2d"),u=s.current??n;i.strokeStyle=ne,i.lineWidth=8,i.lineCap="round",i.beginPath(),i.moveTo(u.x,u.y),i.lineTo(n.x,n.y),i.stroke(),s.current=n};return e.jsxs(Be,{children:[e.jsx("canvas",{ref:t,"data-testid":"signature-pad","aria-label":"簽名板",onPointerDown:n=>{n.currentTarget.setPointerCapture(n.pointerId),s.current=null,a(p(n)),d(!0)},onPointerMove:n=>{var u,c;if(!s.current)return;const i=((c=(u=n.nativeEvent).getCoalescedEvents)==null?void 0:c.call(u))??[];for(const D of i.length?i:[n])a(p(D))},onPointerUp:()=>{s.current=null},onPointerCancel:()=>{s.current=null}}),e.jsxs(T,{onClick:()=>{const n=t.current;n.getContext("2d").clearRect(0,0,n.width,n.height),d(!1)},children:[e.jsx(Se,{size:18,"aria-hidden":!0})," 清除"]})]})}function Ne({onClose:t,onUse:d}){const s=h.useRef(null),p=h.useRef(null),[a,n]=h.useState("draw"),[i,u]=h.useState(!1),[c,D]=h.useState(""),[$,F]=h.useState(q[0]),[r,b]=h.useState(null),[j,x]=h.useState(!1);h.useLayoutEffect(()=>{var l,k;(l=s.current)!=null&&l.open||(k=s.current)==null||k.showModal()},[]);const f={draw:i,type:!!c.trim(),upload:!!r}[a],S=async()=>{if(a==="upload"&&r&&d(r),a==="type"&&d(await oe(c.trim(),{family:$.family,bold:$.bold,sizePt:48,color:ne})),a==="draw"){const l=xe(p.current);l&&d(await me(l))}};return e.jsxs(Fe,{ref:s,"aria-label":"新增簽名",onClose:t,children:[e.jsx(Ie,{role:"tablist",children:Te.map(([l,k])=>e.jsx("button",{type:"button",role:"tab","aria-selected":a===l,onClick:()=>{n(l),u(!1)},children:k},l))}),e.jsxs(ze,{role:"tabpanel",children:[a==="draw"&&e.jsx(He,{canvasRef:p,onInk:u}),a==="type"&&e.jsxs(e.Fragment,{children:[e.jsx(L,{"aria-label":"簽名文字",autoFocus:!0,value:c,onChange:l=>D(l.target.value)}),q.map(l=>e.jsxs(Ue,{style:{fontFamily:l.family,fontWeight:l.bold?700:400},children:[e.jsx("input",{type:"radio",name:"signature-font","aria-label":l.name,checked:$===l,onChange:()=>F(l)}),c||l.name]},l.name))]}),a==="upload"&&e.jsxs(e.Fragment,{children:[e.jsxs(Ae,{children:[e.jsx("input",{type:"file",accept:"image/png,image/jpeg","data-testid":"signature-file",onChange:l=>{var B;const k=(B=l.target.files)==null?void 0:B[0];k&&(x(!1),pe(k).then(b,()=>x(!0)))}}),r?e.jsx("img",{src:U(r),alt:"簽名"}):e.jsx(ge,{size:48,strokeWidth:1.5,"aria-label":"選擇圖片"})]}),j&&e.jsx(te,{role:"alert",children:"無法讀取此圖片"})]})]}),e.jsxs(Ee,{children:[e.jsx(T,{onClick:t,children:"取消"}),e.jsx(T,{$primary:!0,disabled:!f,onClick:()=>void S(),children:"使用"})]})]})}const _e=P.div`
  position: absolute;
  cursor: move;
  touch-action: none;

  &[aria-selected='true'] {
    outline: 2px solid ${g.colors.primary};
  }

  img {
    display: block;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
`,Le=P.span`
  position: absolute;
  right: -11px;
  bottom: -11px;
  width: 22px;
  height: 22px;
  box-sizing: border-box;
  border: 3px solid white;
  border-radius: 50%;
  background: ${g.colors.primary};
  box-shadow: ${g.shadows.soft};
  cursor: nwse-resize;
  touch-action: none;
`,Q=(t,d)=>Math.min(Math.max(0,t),Math.max(0,d));function Z(t,d,s){return{...t,x:Q(t.x+d,1-t.width),y:Q(t.y+s,1-t.height)}}function Ke(t,d,s){const p=Math.max((t.width+d)/t.width,(t.height+s)/t.height),a=Math.min((1-t.x)/t.width,(1-t.y)/t.height),n=Math.min(Math.max(p,.02/t.width),a);return{...t,width:t.width*n,height:t.height*n}}function Re({stamps:t,size:d,selected:s,onSelect:p,onChange:a,onRemove:n}){const[i,u]=h.useState(null),c=h.useRef(null),D=(r,b,j)=>{r.stopPropagation(),r.currentTarget.setPointerCapture(r.pointerId),p(b.id),c.current={x:r.clientX,y:r.clientY,rect:b.rect,change:j}},$=(r,b)=>{if(!c.current)return;r.stopPropagation();const{x:j,y:x,rect:f,change:S}=c.current;u({id:b,rect:S(f,(r.clientX-j)/d.width,(r.clientY-x)/d.height)})},F=r=>{r.stopPropagation(),c.current&&i&&a(i.id,i.rect),c.current=null,u(null)};return e.jsx("div",{style:{position:"absolute",inset:0},onPointerDown:()=>p(null),children:t.map(r=>{const b=(i==null?void 0:i.id)===r.id?i.rect:r.rect,j=x=>({onPointerDown:f=>D(f,r,x),onPointerMove:f=>$(f,r.id),onPointerUp:F,onPointerCancel:F});return e.jsxs(_e,{"data-testid":"stamp",role:"option","aria-label":"簽名項目","aria-selected":s===r.id,tabIndex:0,style:{left:`${b.x*100}%`,top:`${b.y*100}%`,width:`${b.width*100}%`,height:`${b.height*100}%`},...j(Z),onFocus:()=>p(r.id),onKeyDown:x=>{const f=x.shiftKey?.02:.004,l={ArrowLeft:[-f,0],ArrowRight:[f,0],ArrowUp:[0,-f],ArrowDown:[0,f]}[x.key];if(l)a(r.id,Z(r.rect,...l));else if(x.key==="Delete"||x.key==="Backspace")n(r.id);else return;x.preventDefault()},children:[e.jsx("img",{src:U(r.image),alt:"",draggable:!1}),s===r.id&&e.jsx(Le,{"data-testid":"resize",...j(Ke)})]},r.id)})})}const Ye=P.button`
  height: 72px;
  padding: 8px;
  border: 1px solid ${g.colors.border};
  border-radius: ${g.radius.medium};
  background: ${g.colors.surface};
  cursor: pointer;

  &:hover {
    border-color: ${g.colors.primary};
  }

  img {
    max-width: 100%;
    height: 100%;
    object-fit: contain;
  }
`,ee=300,Ve=t=>[t.getFullYear(),t.getMonth()+1,t.getDate()].map(d=>String(d).padStart(2,"0")).join("-");function Ze(){const{files:t,finish:d,setDirty:s}=le(),[p]=t,a=ce(p.bytes),[n,i]=h.useState(1),u=fe([]),c=u.value,[D,$]=h.useState(null),[F,r]=h.useState([]),[b,j]=h.useState(!1),[x,f]=h.useState(""),[S,l]=h.useState(()=>Ve(new Date)),[k,B]=h.useState("iso"),[R,Y]=h.useState(!1),[ae,V]=h.useState(!1),w=c.find(o=>o.id===D);h.useEffect(()=>s(c.length>0),[c,s]);const A=async o=>(await a.getPage(o)).getViewport({scale:1}),E=async(o,m)=>{const y=await A(n),M=m??y.width*.3,v=Math.min(1,y.width*.9/M,y.height*.5/(M*o.height/o.width)),C=M*v/y.width,I=M*v*o.height/o.width/y.height,z={id:crypto.randomUUID(),page:n,image:o,rect:{x:(1-C)/2,y:(1-I)/2,width:C,height:I}};u.set([...c,z]),$(z.id)},W=async o=>{const m=await oe(o,{family:"'PingFang TC', 'Microsoft JhengHei', sans-serif",sizePt:14,color:g.colors.text},ee);await E(m,m.width*72/ee)},ie=async o=>{if(!w||!a)return;const m=o==="all"?Array.from({length:a.numPages},(v,C)=>C+1).filter(v=>v!==w.page):[Number(o)],y=await A(w.page),M=await Promise.all(m.map(async v=>{const C=await A(v),I=Math.min(1,C.width/(w.rect.width*y.width),C.height/(w.rect.height*y.height)),z=w.rect.width*y.width*I/C.width,G=w.rect.height*y.height*I/C.height;return{...w,id:crypto.randomUUID(),page:v,rect:{width:z,height:G,x:Math.min(w.rect.x,1-z),y:Math.min(w.rect.y,1-G)}}}));u.set([...c,...M])},X=o=>{u.set(c.filter(m=>m.id!==o)),$(null)},re=async()=>{Y(!0),V(!1);try{d({name:ue(p.name,"sign"),bytes:await Me(p.bytes,c),mime:"application/pdf"})}catch(o){console.error(o),V(!0),Y(!1)}};return e.jsxs(de,{title:"簽名",fileName:p.name,actions:e.jsx(be,{history:u,disabled:R}),thumbnails:a&&e.jsx(je,{doc:a,current:n}),canFinish:c.length>0,busy:R&&"處理中",onFinish:()=>void re(),options:e.jsxs(e.Fragment,{children:[w&&a&&e.jsxs(H,{children:[a.numPages>1&&e.jsxs(J,{"aria-label":"複製到",value:"",onChange:o=>void ie(o.target.value),children:[e.jsx("option",{value:"",disabled:!0,children:"複製到"}),e.jsx("option",{value:"all",children:"所有頁"}),Array.from({length:a.numPages},(o,m)=>m+1).filter(o=>o!==w.page).map(o=>e.jsxs("option",{value:o,children:["第 ",o," 頁"]},o))]}),e.jsxs(T,{onClick:()=>X(w.id),children:[e.jsx(ye,{size:18,"aria-hidden":!0})," 刪除"]})]}),e.jsxs(N,{children:[e.jsx("h2",{children:"簽名"}),F.map((o,m)=>e.jsx(Ye,{type:"button","aria-label":`放入簽名 ${m+1}`,onClick:()=>void E(o),children:e.jsx("img",{src:U(o),alt:""})},U(o))),e.jsxs(T,{disabled:!a,onClick:()=>j(!0),children:[e.jsx(ve,{size:18,"aria-hidden":!0})," 新增簽名"]})]}),e.jsxs(N,{children:[e.jsx("label",{htmlFor:"signer-name",children:"姓名"}),e.jsxs(H,{children:[e.jsx(L,{id:"signer-name",value:x,onChange:o=>f(o.target.value)}),e.jsx(T,{"aria-label":"放入姓名",disabled:!a||!x.trim(),onClick:()=>void W(x.trim()),children:e.jsx(De,{size:18,"aria-hidden":!0})})]})]}),e.jsxs(N,{children:[e.jsx("label",{htmlFor:"sign-date",children:"日期"}),e.jsx(L,{id:"sign-date",type:"date",value:S,onChange:o=>l(o.target.value)}),e.jsxs(H,{children:[e.jsx(J,{"aria-label":"日期格式",value:k,onChange:o=>B(o.target.value),children:["iso","roc"].map(o=>e.jsx("option",{value:o,children:O(new Date(`${S||"2026-01-01"}T00:00`),o)},o))}),e.jsx(T,{"aria-label":"放入日期",disabled:!a||!S,onClick:()=>void W(O(new Date(`${S}T00:00`),k)),children:e.jsx(Pe,{size:18,"aria-hidden":!0})})]})]}),ae&&e.jsx(te,{role:"alert",children:"無法完成，請再試一次"})]}),children:[a&&e.jsx(we,{doc:a,onCurrentPage:i,overlay:(o,m)=>e.jsx(Re,{stamps:c.filter(y=>y.page===o),size:m,selected:D,onSelect:$,onChange:(y,M)=>u.set(c.map(v=>v.id===y?{...v,rect:M}:v)),onRemove:X})}),b&&e.jsx(Ne,{onClose:()=>j(!1),onUse:o=>{j(!1),r(m=>[...m,o]),E(o)}})]})}export{Ze as default};
