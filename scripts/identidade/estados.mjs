/** O Otto escolhido (6C): dois olhos, monóculo, sorriso e gravata. */
import {l,m,o,a,g,cor} from "./base.mjs";
export const ESTADOS=["parada","pensando","desenhando","pronta","erro"];
const asa="M-7 0C-16 -13 -32 -20 -40 -15C-46 -10 -46 10 -40 15C-32 20 -16 13 -7 0Z",espelho=s=>s+`<g transform="scale(-1 1)">${s}</g>`;
export function ottoTracos(e,p=false){
 const W=p?12:9,r=p?13:11,T=(d,c="K",w=W)=>l(d,c,w),P=(x,y)=>o(x,y,r,r),aro=(x,y,c="B",k=23)=>a(x,y,k,k,"none",c,W);
 const laco=(c="B")=>g(espelho(m(asa,c))+o(0,0,9.5,9.5,c),100,156),arco=(x,y)=>T(`M${x-13} ${y+5}C${x-8} ${y-9} ${x+8} ${y-9} ${x+13} ${y+5}`);
 return{
  parada:()=>P(60,76)+aro(140,76)+P(140,76)+T("M87 102C93 114 107 114 113 102")+laco(),
  pensando:()=>P(65,72)+aro(140,78)+P(145,72)+T("M94 108H108")+laco()+[[74,38,5],[97,32,7],[123,30,9]].map(([x,y,q])=>o(x,y,q+(p?2:0),q+(p?2:0),"B")).join(""),
  desenhando:()=>P(64,76)+aro(140,72)+P(143,78)+T("M89 102C94 111 106 111 111 102")+T("M36 158C48 136 84 132 88 148C91 162 68 164 72 148C77 130 108 146 126 164","B")+
   g(m("M0 0L-9 -20V-62C-9 -69 9 -69 9 -62V-20Z")+(p?"":l("M-9 -52H9","G",4)),127,167,1,36),
  pronta:()=>arco(60,76)+aro(140,76)+arco(140,77)+m("M85 99H115C118 99 119 101 119 104C118 122 110 128 100 128C90 128 82 122 81 104C81 101 82 99 85 99Z")+laco().replace("156)","160)"),
  erro:()=>P(60,76)+P(136,76)+T("M88 112C94 101 106 101 112 112")+laco("R")+aro(162,116,"R",p?17:18),
 }[e]();
}
export const ottoSvg=(e,s,{p=s<=48}={})=>`<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 200 200"><circle cx="100" cy="100" r="100" fill="@G"/><g transform="translate(100 100) scale(${p?1.06:1}) translate(-100 -103)">${ottoTracos(e,p)}</g></svg>`;
