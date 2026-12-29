/** O Otto escolhido (6C). A base é fixa: olhos, monóculo e gravata não saem do lugar; cada estado muda só o olhar e a boca. */
import {l,m,o,a,g,cor} from "./base.mjs";
export const ESTADOS=["parada","pensando","desenhando","pronta","erro"];
const asa="M-7 0C-16 -13 -32 -20 -40 -15C-46 -10 -46 10 -40 15C-32 20 -16 13 -7 0Z",espelho=s=>s+`<g transform="scale(-1 1)">${s}</g>`;
export function ottoTracos(e,p=false){
 const W=p?11:8.500,r=p?12.500:11,Y=72,E=58,D=139,T=(d,c="K",w=W)=>l(d,c,w);
 const lente=(c="B")=>a(D,Y,27,27,"P",c,p?9.500:7.500),laco=(c="B")=>g(espelho(m(asa,c))+o(0,0,9.500,9.500,c),100,157);
 const olhar=(x=0,y=0,c)=>lente(c)+o(E+x,Y+y,r,r)+o(D+x,Y+y,r,r);
 const arco=x=>T(`M${x-11} ${Y+4}C${x-7} ${Y-8} ${x+7} ${Y-8} ${x+11} ${Y+4}`),sorriso=T("M87 109C92 121 108 121 113 109");
 const lapis=(x,y,rot,k=1)=>g(m("M-9 -22H9V-56C9 -64 -9 -64 -9 -56Z")+m("M-9 -21L0 0L9 -21Z","P")+m("M-4.300 -10L0 1L4.300 -10Z")+m("M-9 -50V-56C-9 -64 9 -64 9 -56V-50Z","B"),x,y,k,rot);
 return{
  parada:()=>olhar()+sorriso+laco(),
  pensando:()=>olhar(4,-5)+[80,100,120].map(x=>o(x,115,p?7:5.500,p?7:5.500)).join("")+laco(),
  desenhando:()=>olhar(1,5)+T("M87 105C92 116 108 116 113 105")+T("M40 158C53 143 68 145 81 156C92 165 106 170 120 167","B")+lapis(122,166,42,.920),
  pronta:()=>lente()+arco(E)+arco(D)+m("M84 104H116C119 104 120 106 120 109C119 123 110 129 100 129C90 129 81 123 80 109C80 106 81 104 84 104Z")+laco(),
  erro:()=>olhar(0,2,"R")+T("M87 119C92 107 108 107 113 119")+laco("R"),
 }[e]();
}
export const ottoSvg=(e,s,{p=s<=48}={})=>`<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 200 200"><circle cx="100" cy="100" r="100" fill="@G"/><g transform="translate(100 100) scale(${p?1.06:1}) translate(-100 -103)">${ottoTracos(e,p)}</g></svg>`;
