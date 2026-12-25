import{r as a,q as $,j as r,T as x,d as c,u as P,H as z,B as v,s as k}from"./index-F43L3Uys.js";const y=new Map(Object.entries({"⺠":"民","⻑":"長","⻄":"西","⻘":"青","⻝":"食","⻞":"食","⻁":"虎","⻤":"鬼","⻣":"骨","⺼":"肉","⺟":"母","⺝":"月","⺜":"日","⺩":"王","⺬":"示","⺧":"牛","⺶":"羊","⺽":"臼","⺎":"兀","⺒":"巳","⺓":"幺","⺐":"尢","⺌":"小","⻗":"雨","⺫":"目","⻩":"黄","⻫":"斉","⻭":"歯","⻯":"竜","⻅":"见","⻆":"角","⻋":"车","⻓":"长","⻔":"门","⻙":"韦","⻚":"页","⻛":"风","⻜":"飞","⻢":"马","⻥":"鱼","⻦":"鸟","⻨":"麦","⻬":"齐","⻮":"齿","⻰":"龙","⻳":"龟"}));function j(e){return[...e].map(n=>y.get(n)??n).join("").normalize("NFKC").toLowerCase()}const T={sign:"已簽名",watermark:"浮水印",merge:"已合併",split:"分割",redact:"馬賽克"},S=e=>e.replace(/\.pdf$/i,"");function C(e,n,o){return`${S(e)}-${o??T[n]}.pdf`}const E=new RegExp("\\p{Script=Han}","u");function N(e,n){return n.split(/[^\p{L}\p{N}]+/u).some(t=>{if(t.length>1&&e.includes(t))return!0;for(let s=0;s<t.length;s+=1){const d=E.test(t.slice(s,s+2))?2:5,h=t.slice(s,s+d);if(h.length===d&&e.includes(h))return!0}return!1})}function V(e,n){const o=j(S(e));return n.some(t=>N(o,j(t)))?"已馬賽克.pdf":C(e,"redact")}const R=c.div`
  position: relative;
  width: 100%;
  background: white;
  box-shadow: ${x.shadows.soft};

  canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
`,F=c.div`
  position: absolute;
  inset: 0;
`;function K({doc:e,page:n,overlay:o,quality:t=1}){const s=a.useRef(null),d=a.useRef(null),[h,g]=a.useState({widthPt:595,heightPt:842}),[f,w]=a.useState({width:0,height:0}),[m,b]=a.useState(!1);return a.useEffect(()=>{let i=!1;return e.getPage(n).then(p=>{if(i)return;const{width:l,height:u}=p.getViewport({scale:1});g({widthPt:l,heightPt:u})},()=>{}),()=>{i=!0}},[e,n]),a.useEffect(()=>{const i=s.current,p=new IntersectionObserver(([u])=>b(u.isIntersecting),{rootMargin:"400px"}),l=new ResizeObserver(()=>w({width:i.clientWidth,height:i.clientHeight}));return p.observe(i),l.observe(i),()=>{p.disconnect(),l.disconnect()}},[]),a.useEffect(()=>{if(!m||!f.width)return;const i=new AbortController,p=Math.min(window.devicePixelRatio||1,2)*t;return $(e,n,{width:f.width*p},i.signal).then(l=>{var u;i.signal.aborted||(u=d.current)==null||u.replaceChildren(l)},l=>{i.signal.aborted||console.error(l)}),()=>i.abort()},[e,n,m,f.width,t]),a.useEffect(()=>{var i;m||(i=d.current)==null||i.replaceChildren()},[m]),r.jsxs(R,{ref:s,style:{aspectRatio:`${h.widthPt} / ${h.heightPt}`},children:[r.jsx("div",{ref:d,style:{height:"100%"}}),o&&f.width>0&&r.jsx(F,{children:o({...f,...h})})]})}const H=c.div`
  height: 100dvh;
  display: flex;
  flex-direction: column;
`,O=c.div`
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) 320px;

  @media (max-width: 760px) {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr) auto;
  }
`,A=c.aside`
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px 12px;
  border-right: 1px solid ${x.colors.border};
  background: ${x.colors.surface};

  @media (max-width: 760px) {
    flex-direction: row;
    padding: 8px;
    border-right: 0;
    border-bottom: 1px solid ${x.colors.border};
  }
`,B=c.main`
  overflow: auto;
  padding: 24px;

  @media (max-width: 760px) {
    grid-row: 2;
    padding: 12px;
  }
`,I=c.section`
  min-height: 0;
  display: flex;
  flex-direction: column;
  border-left: 1px solid ${x.colors.border};
  background: ${x.colors.surface};

  @media (max-width: 760px) {
    grid-row: 3;
    max-height: 44dvh;
    border-left: 0;
    border-top: 1px solid ${x.colors.border};
  }
`,L=c.div`
  flex: 1;
  min-height: 0;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 20px;

  @media (max-width: 760px) {
    gap: 14px;
    padding: 14px;
  }
`,D=c.div`
  flex: none;
  display: flex;
  gap: 8px;
  padding: 14px 20px;
  border-top: 1px solid ${x.colors.border};

  button {
    flex: 1;
    min-height: 48px;
    font-size: 17px;
  }

  @media (max-width: 760px) {
    padding: 10px 14px;
  }
`;function U({title:e,fileName:n,actions:o,thumbnails:t,options:s,children:d,canFinish:h,busy:g,onFinish:f,onCancel:w}){const{files:m,confirm:b}=P(),i=g?{inert:""}:{},p=async()=>{m.some(u=>u.info.hasSignature)&&!await b("原有的數位簽章將失效")||f()};return r.jsxs(H,{children:[r.jsx(z,{title:e,fileName:n,children:o}),r.jsxs(O,{children:[t?r.jsx(A,{"data-testid":"thumbnails","aria-label":"頁面",children:t}):r.jsx("div",{}),r.jsx(B,{...i,children:d}),r.jsxs(I,{"data-testid":"options","aria-label":"選項",children:[r.jsx(L,{...i,children:s}),r.jsxs(D,{"data-testid":"finish",children:[g&&w&&r.jsx(v,{onClick:w,children:"取消"}),r.jsx(v,{$primary:!0,disabled:!h||!!g,onClick:()=>void p(),children:g||"完成"})]})]})]})]})}function W(e){const[n,o]=a.useState(null);return a.useEffect(()=>{if(!e)return;let t=null,s=!1;return k(e).then(d=>{if(s){d.loadingTask.destroy();return}t=d,o(d)}),()=>{s=!0,o(null),t==null||t.loadingTask.destroy()}},[e]),n}export{K as P,U as T,j as n,C as o,V as r,W as u};
