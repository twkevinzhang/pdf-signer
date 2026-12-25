import{r as c,j as e,d as u,T as l}from"./index-B76YYV3a.js";import{P as m}from"./useDocument-D4CLEvI6.js";const p=u.div`
  width: min(100%, 860px);
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
`;function x(i){var o;(o=document.getElementById(`page-${i}`))==null||o.scrollIntoView({block:"start",behavior:"instant"})}function j({doc:i,overlay:o,onCurrentPage:s}){const a=c.useRef(null);return c.useEffect(()=>{const n=new IntersectionObserver(t=>{const r=t.filter(d=>d.isIntersecting).pop();r&&s(Number(r.target.id.slice(5)))},{rootMargin:"-45% 0px -45% 0px"});for(const t of a.current.children)n.observe(t);return()=>n.disconnect()},[i,s]),e.jsx(p,{ref:a,children:Array.from({length:i.numPages},(n,t)=>t+1).map(n=>e.jsx("div",{id:`page-${n}`,"data-testid":"page",children:e.jsx(m,{doc:i,page:n,overlay:o&&(t=>o(n,t))})},n))})}const f=u.button`
  position: relative;
  flex: none;
  width: 104px;
  padding: 6px;
  border: 2px solid transparent;
  border-radius: ${l.radius.small};
  background: none;
  color: ${l.colors.muted};
  font: inherit;
  font-size: 13px;
  cursor: pointer;

  &[aria-current='true'],
  &[aria-pressed='true'] {
    border-color: ${l.colors.primary};
    color: ${l.colors.primary};
  }

  @media (max-width: 760px) {
    width: 64px;
    padding: 4px;
  }
`,h=u.span`
  display: block;
  margin-top: 4px;
`;function y({doc:i,current:o,badge:s,selected:a,onSelect:n=x}){const t=c.useRef(null);return c.useEffect(()=>{var r;(r=t.current)==null||r.scrollIntoView({block:"nearest",inline:"nearest"})},[o]),e.jsx(e.Fragment,{children:Array.from({length:i.numPages},(r,d)=>d+1).map(r=>e.jsxs(f,{type:"button",ref:r===o?t:void 0,"aria-label":`第 ${r} 頁`,"aria-current":r===o||void 0,"aria-pressed":a==null?void 0:a(r),onClick:()=>n(r),children:[e.jsx(m,{doc:i,page:r}),e.jsx(h,{children:r}),s==null?void 0:s(r)]},r))})}export{j as P,y as T,x as s};
