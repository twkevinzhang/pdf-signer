import{c as B,P as ge,a as ye,u as fe,r as a,j as t,R as L,B as V,F as q,I as z,S as be,b as je,G as ke,A as ve,d as D,T as p}from"./index-F43L3Uys.js";import{u as we,T as Se,o as Me}from"./useDocument-DqHkCfnx.js";import{d as Ce,t as Pe,I as ee,n as Ne,i as ne}from"./drawImageUpright-D7bxGSKl.js";import{P as Te,T as $e}from"./Thumbnails-DqBl96mH.js";import{v as ze}from"./pageGeometry-BKZTg8uM.js";/**
 * @license lucide-react v0.562.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const Ie=[["path",{d:"M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8",key:"mg9rjx"}]],_e=B("bold",Ie);/**
 * @license lucide-react v0.562.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const Ae=[["line",{x1:"19",x2:"10",y1:"4",y2:"4",key:"15jd3p"}],["line",{x1:"14",x2:"5",y1:"20",y2:"20",key:"bu0au3"}],["line",{x1:"15",x2:"9",y1:"4",y2:"20",key:"uljnxc"}]],Fe=B("italic",Ae);/**
 * @license lucide-react v0.562.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const Le=[["path",{d:"M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z",key:"zw3jo"}],["path",{d:"M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12",key:"1wduqc"}],["path",{d:"M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17",key:"kqbvx6"}]],Be=B("layers",Le);/**
 * @license lucide-react v0.562.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const De=[["path",{d:"M12 4v16",key:"1654pz"}],["path",{d:"M4 7V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2",key:"e0r10z"}],["path",{d:"M9 20h6",key:"s66wpe"}]],Ee=B("type",De);/**
 * @license lucide-react v0.562.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const Re=[["path",{d:"M6 4v6a6 6 0 0 0 12 0V4",key:"9kb039"}],["line",{x1:"4",x2:"20",y1:"20",y2:"20",key:"nun2al"}]],Ue=B("underline",Re),$=24,Ge=48,He=600;function re(o,{image:n,widthPt:i,anchor:l,tile:x,angle:b}){const C=b*Math.PI/180,[P,r]=[Math.abs(Math.cos(C)),Math.abs(Math.sin(C))],f=i*n.height/n.width,g=i*P+f*r,k=i*r+f*P,s=Math.min(1,Math.max(1,o.width-$*2)/g,Math.max(1,o.height-$*2)/k),c={x:g*s/2,y:k*s/2},v=(y,m)=>({x:(y-i*s/2)/o.width,y:(m-f*s/2)/o.height,width:i*s/o.width,height:f*s/o.height}),u={x:o.width/2,y:o.height/2};if(!x){const[y,m]=l,w={l:$+c.x,r:o.width-$-c.x},j={t:$+c.y,b:o.height-$-c.y};return[v(w[m]??u.x,j[y]??u.y)]}let h=Ge;for(;;){const y={x:c.x*2+h,y:c.y*2+h},m=Math.floor((u.x+c.x)/y.x),w=Math.floor((u.y+c.y)/y.y);if((m*2+1)*(w*2+1)<=He){const j=[];for(let I=-w;I<=w;I+=1)for(let S=-m;S<=m;S+=1)j.push(v(u.x+S*y.x,u.y+I*y.y));return j}h*=1.5}}async function Oe(o,n){const{image:i,angle:l,opacity:x,layer:b,from:C,to:P}=n,r=await ge.load(o,{updateMetadata:!1}),f=await r.embedPng(i.bytes);for(const g of r.getPages().slice(C-1,P)){const{width:k,height:s,rotation:c}=ze(g),v=c%180?{width:s,height:k}:{width:k,height:s};for(const h of re(v,n))Ce(g,f,h,{angle:l,opacity:x});if(b==="over")continue;const u=g.node.Contents().asArray();g.node.set(ye.of("Contents"),r.context.obj([u[u.length-1],...u.slice(0,-1)]))}return r.save({updateFieldAppearances:!1})}const te=300,ae={黑體:"'PingFang TC', 'Microsoft JhengHei', sans-serif",明體:"'Songti TC', PMingLiU, serif"},We=[["tl","左上"],["tc","正上"],["tr","右上"],["ml","正左"],["mc","正中"],["mr","正右"],["bl","左下"],["bc","正下"],["br","右下"]],Ve=D.div`
  display: grid;
  grid-template-columns: repeat(3, 40px) 1fr;
  gap: 4px;

  button {
    width: 40px;
    height: 32px;
    min-height: 0;
    padding: 0;
    border: 1px solid ${p.colors.border};
    border-radius: 6px;
    background: ${p.colors.surface};
    cursor: pointer;
  }

  button[aria-checked='true'] {
    border-color: ${p.colors.primary};
    background: ${p.colors.primary};
  }

  > button:last-child {
    grid-column: 4;
    grid-row: 1 / 4;
    width: auto;
    height: auto;
    margin-left: 8px;
    font: inherit;
    font-size: 15px;
    font-weight: 600;
    color: inherit;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }

  > button:last-child[aria-checked='true'] {
    background: none;
    color: ${p.colors.primary};
  }
`,qe=D(z)`
  flex: 0 0 52px !important;
  padding: 4px;
`,Je=D.label`
  position: relative;
  display: grid;
  place-items: center;
  height: 112px;
  border: 2px dashed ${p.colors.border};
  border-radius: ${p.radius.medium};
  color: ${p.colors.primary};
  cursor: pointer;

  &:focus-within,
  &:hover {
    border-color: ${p.colors.primary};
  }

  input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }

  img {
    max-width: 90%;
    max-height: 92px;
  }
`,oe=D.div`
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 4px 8px;
  font-size: 15px;
  font-weight: 650;

  span {
    color: ${p.colors.muted};
    font-weight: 400;
  }

  input {
    grid-column: 1 / 3;
    width: 100%;
    margin: 0;
    accent-color: ${p.colors.primary};
  }
`,Xe=D.div`
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;

  img {
    position: absolute;
  }
`;function Ke({size:o,options:n}){const i={width:o.widthPt,height:o.heightPt};return t.jsx(Xe,{"data-testid":"watermark",style:{mixBlendMode:n.layer==="under"?"multiply":void 0},children:re(i,n).map((l,x)=>t.jsx("img",{src:ne(n.image),alt:"",style:{left:`${l.x*100}%`,top:`${l.y*100}%`,width:`${l.width*100}%`,height:`${l.height*100}%`,opacity:n.opacity,transform:`rotate(${-n.angle}deg)`}},x))})}const se=(o,n,i)=>Math.min(Math.max(o||n,n),i);function at(){const{files:o,finish:n,setDirty:i}=fe(),[l]=o,x=we(l.bytes),b=l.info.pageCount,[C,P]=a.useState(1),[r,f]=a.useState("text"),[g,k]=a.useState(""),[s,c]=a.useState({font:"黑體",bold:!1,italic:!1,underline:!1,color:"#6e6e73"}),[v,u]=a.useState("48"),[h,y]=a.useState(null),[m,w]=a.useState(null),[j,I]=a.useState("200"),[S,ie]=a.useState("mc"),[E,J]=a.useState(!1),[R,le]=a.useState(50),[U,ce]=a.useState(45),[_,de]=a.useState("1"),[A,ue]=a.useState(String(b)),[H,he]=a.useState("over"),[me,X]=a.useState(!1),[K,F]=a.useState(null),G=g.trim(),Q=se(Number(v),6,200),O=JSON.stringify([G,Q,s]);a.useEffect(()=>{if(!G)return;let e=!1;const{font:d,...T}=s;return Pe(G,{family:ae[d],sizePt:Q,...T},te).then(W=>{e||y({key:O,image:W})},W=>{console.error(W),e||F("無法產生文字")}),()=>{e=!0}},[O]);const N=r==="image"?m:G?h==null?void 0:h.image:null,pe=r==="image"||(h==null?void 0:h.key)===O,Y=e=>/^\d+$/.test(e)&&Number(e)>=1&&Number(e)<=b,Z=Y(_)&&Y(A)&&Number(_)<=Number(A),M=a.useMemo(()=>N&&Z?{image:N,widthPt:r==="image"?se(Number(j),10,2e3):N.width*72/te,anchor:S,tile:E,opacity:1-R/100,angle:U,from:Number(_),to:Number(A),layer:H}:null,[N,Z,r,j,S,E,R,U,_,A,H]);a.useEffect(()=>i(!!N),[N,i]);const xe=async()=>{if(M){X(!0),F(null);try{n({name:Me(l.name,"watermark"),bytes:await Oe(l.bytes,M),mime:"application/pdf"})}catch(e){console.error(e),F("無法完成，請再試一次"),X(!1)}}};return t.jsx(Se,{title:"浮水印",fileName:l.name,thumbnails:x&&t.jsx($e,{doc:x,current:C}),canFinish:!!M&&pe,busy:me&&"處理中",onFinish:()=>void xe(),options:t.jsxs(t.Fragment,{children:[t.jsxs(L,{role:"radiogroup","aria-label":"種類",children:[t.jsxs(V,{role:"radio","aria-checked":r==="text",style:{flex:1},onClick:()=>f("text"),children:[t.jsx(Ee,{size:18,"aria-hidden":!0})," 文字"]}),t.jsxs(V,{role:"radio","aria-checked":r==="image",style:{flex:1},onClick:()=>f("image"),children:[t.jsx(ee,{size:18,"aria-hidden":!0})," 圖片"]})]}),r==="text"?t.jsxs(q,{children:[t.jsx(z,{"aria-label":"文字內容",placeholder:"文字",maxLength:100,value:g,onChange:e=>k(e.target.value)}),t.jsxs(L,{children:[t.jsx(be,{"aria-label":"字型",value:s.font,onChange:e=>c({...s,font:e.target.value}),children:Object.keys(ae).map(e=>t.jsx("option",{children:e},e))}),t.jsx(z,{"aria-label":"大小",type:"number",min:6,max:200,value:v,onChange:e=>u(e.target.value)})]}),t.jsxs(L,{children:[[["bold","粗體",_e],["italic","斜體",Fe],["underline","底線",Ue]].map(([e,d,T])=>t.jsx(je,{"aria-label":d,"aria-pressed":s[e],onClick:()=>c({...s,[e]:!s[e]}),children:t.jsx(T,{size:20})},e)),t.jsx(qe,{"aria-label":"顏色",type:"color",value:s.color,onChange:e=>c({...s,color:e.target.value})})]})]}):t.jsxs(q,{children:[t.jsxs(Je,{children:[t.jsx("input",{type:"file",accept:"image/png,image/jpeg","aria-label":"選擇圖片","data-testid":"watermark-image",onChange:e=>{var T;const d=(T=e.target.files)==null?void 0:T[0];d&&(F(null),Ne(d).then(w,()=>F("無法讀取圖片")))}}),m?t.jsx("img",{src:ne(m),alt:""}):t.jsx(ee,{size:40,strokeWidth:1.5,"aria-hidden":!0})]}),t.jsx(z,{"aria-label":"大小",type:"number",min:10,max:2e3,value:j,onChange:e=>I(e.target.value)})]}),t.jsxs(Ve,{role:"radiogroup","aria-label":"位置",children:[We.map(([e,d])=>t.jsx("button",{type:"button",role:"radio","aria-label":d,title:d,"aria-checked":!E&&S===e,onClick:()=>{J(!1),ie(e)}},e)),t.jsxs("button",{type:"button",role:"radio","aria-checked":E,onClick:()=>J(!0),children:[t.jsx(ke,{size:18,"aria-hidden":!0})," 滿版"]})]}),t.jsxs(oe,{children:["透明度 ",t.jsxs("span",{children:[R,"%"]}),t.jsx("input",{type:"range","aria-label":"透明度",min:0,max:95,step:5,value:R,onChange:e=>le(Number(e.target.value))})]}),t.jsxs(oe,{children:["角度 ",t.jsxs("span",{children:[U,"°"]}),t.jsx("input",{type:"range","aria-label":"角度",min:-90,max:90,step:5,value:U,onChange:e=>ce(Number(e.target.value))})]}),t.jsxs(q,{children:[t.jsx("h2",{children:"頁碼"}),t.jsxs(L,{style:{alignItems:"center"},children:[t.jsx(z,{"aria-label":"起始頁",type:"number",min:1,max:b,value:_,onChange:e=>de(e.target.value)}),"–",t.jsx(z,{"aria-label":"結束頁",type:"number",min:1,max:b,value:A,onChange:e=>ue(e.target.value)})]})]}),t.jsx(L,{role:"radiogroup","aria-label":"圖層",children:[["over","上方"],["under","下方"]].map(([e,d])=>t.jsxs(V,{role:"radio","aria-checked":H===e,style:{flex:1},onClick:()=>he(e),children:[t.jsx(Be,{size:18,"aria-hidden":!0})," ",d]},e))}),K&&t.jsx(ve,{role:"alert",children:K})]}),children:x&&t.jsx(Te,{doc:x,onCurrentPage:P,overlay:(e,d)=>M&&e>=M.from&&e<=M.to&&t.jsx(Ke,{size:d,options:M})})})}export{at as default};
