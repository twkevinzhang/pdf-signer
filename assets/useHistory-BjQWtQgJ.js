import{c as l,j as s,b as d,r as u}from"./index-F43L3Uys.js";/**
 * @license lucide-react v0.562.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const i=[["path",{d:"m15 14 5-5-5-5",key:"12vg1m"}],["path",{d:"M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13",key:"6uklza"}]],h=l("redo-2",i);/**
 * @license lucide-react v0.562.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const k=[["path",{d:"M10 11v6",key:"nco0om"}],["path",{d:"M14 11v6",key:"outv1u"}],["path",{d:"M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6",key:"miytrc"}],["path",{d:"M3 6h18",key:"d0wm0j"}],["path",{d:"M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2",key:"e791ji"}]],m=l("trash-2",k);/**
 * @license lucide-react v0.562.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const f=[["path",{d:"M9 14 4 9l5-5",key:"102s5s"}],["path",{d:"M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11",key:"f3b9sd"}]],v=l("undo-2",f);function x({history:t,disabled:a=!1}){return s.jsxs(s.Fragment,{children:[s.jsx(d,{"aria-label":"復原",disabled:a||!t.canUndo,onClick:t.undo,children:s.jsx(v,{size:20})}),s.jsx(d,{"aria-label":"重做",disabled:a||!t.canRedo,onClick:t.redo,children:s.jsx(h,{size:20})})]})}function y(t){const[a,c]=u.useState({past:[],value:t,future:[]}),r=u.useCallback(e=>c(n=>({past:[...n.past,n.value],value:e,future:[]})),[]),o=u.useCallback(()=>c(e=>e.past.length?{past:e.past.slice(0,-1),value:e.past[e.past.length-1],future:[e.value,...e.future]}:e),[]),p=u.useCallback(()=>c(e=>e.future.length?{past:[...e.past,e.value],value:e.future[0],future:e.future.slice(1)}:e),[]);return{value:a.value,set:r,undo:o,redo:p,canUndo:a.past.length>0,canRedo:a.future.length>0}}export{x as H,m as T,y as u};
