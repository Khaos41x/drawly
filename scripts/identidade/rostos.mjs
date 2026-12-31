import {l,m,f,o,a,g,espessura} from "./base.mjs";import {cabeca} from "./gente.mjs";
const OMBRO="M-58 110C-60 52 -38 28 0 26C38 28 60 52 58 110Z",claro=(c="P")=>f(OMBRO,c),cheio=m(OMBRO);
/** roupas, na mesma grade da cabeça (centro em 0,0) */
const ROUPA={preta:()=>cheio,branca:()=>claro(),cinza:()=>claro("S"),
 gola:()=>cheio+f("M-14 24H14V36C7 41 -7 41 -14 36Z","P"),careca:()=>claro()+l("M-17 30C-11 42 11 42 17 30"),
 vneck:()=>cheio+m("M-16 26L0 50L16 26Z","P"),camisa:()=>claro()+l("M-17 29L-8 44L0 34L8 44L17 29M0 34V70"),
 listra:()=>claro()+l("M-47 45C-22 51 22 51 47 45"),capuz:()=>cheio+l("M-26 31C-16 45 16 45 26 31","P",2)+l("M-7 43V56M7 43V56","P",2),
 rolê:()=>claro("S")+f("M-15 22H15V37C8 42 -8 42 -15 37Z","S"),alca:()=>cheio+m("M-27 26H27L18 43H-18Z","P")};
export const ROSTOS={
 lia:["listra",{cabelo:"cachos",orelha:false,boca:"sorri",fx:2,extra:o(-32,16,3.600,3.600,"B")}],
 bento:["branca",{cabelo:"bone",boca:"aberta",fx:3,extra:o(-15,12,1.100)+o(-18,9,1.100)+o(-12,9,1.100)+o(20,12,1.100)+o(23,9,1.100)+o(17,9,1.100)}],
 maya:["alca",{cabelo:"trancas",olhos:"feliz",boca:"aberta",fx:1}],
 ravi:["preta",{cabelo:"topete",c:"C",sobr:"alta",fx:3,extra:o(-27,44,3.400,3.400,"B")}],
 zuri:["vneck",{cabelo:"afro",orelha:false,fx:2,extra:a(-32,19,4.500,5.500,"none","B")}],
 teo:["preta",{cabelo:"topete",boca:"lado",fx:4}],
 mei:["listra",{cabelo:"coques",olhos:"feliz",boca:"aberta"}],
 otto:["camisa",{cabelo:"curto",c:"C",oculos:"K",boca:"sorri",fx:-3}],
 clara:["cinza",{cabelo:"curtinho",orelha:false,boca:"lado",fx:3,extra:l("M-29 6C-35 2 -36 12 -30 14","B")}],
 kofi:["branca",{cabelo:"dreads",barba:"cavanhaque",olhos:"feliz",fx:1}],
 nina:["preta",{cabelo:"rabo",boca:"o",fx:4}],
 samir:["camisa",{cabelo:"turbante",c:"B",barba:"cheia",orelha:false}],
 duda:["vneck",{cabelo:"lado",c:"M",orelha:false,boca:"lado",fx:-3}],
 yuki:["careca",{cabelo:"chanel",orelha:false,boca:"pequena",fx:-2}],
 andre:["capuz",{cabelo:"raspado",olhos:"fechado",tras:l("M-37 2C-40 -52 40 -52 37 2","M",5),extra:m("M-43 -7C-43 -12 -31 -12 -31 -7V13C-31 18 -43 18 -43 13ZM43 -7C43 -12 31 -12 31 -7V13C31 18 43 18 43 13Z","B")}],
 rosa:["branca",{cabelo:"ondas",orelha:false,olhos:"feliz",fx:1}],
 enzo:["listra",{cabelo:"espetado",boca:"aberta",fx:-3,extra:g(`<rect x="-6" y="-2.600" width="12" height="5.200" rx="2.600" fill="@B"/>`,20,14,1,-24)}],
 amina:["cinza",{cabelo:"veu",orelha:false,fx:1}],
 leo:["preta",{cabelo:"cortina",barba:"bigode",boca:"pequena",orelha:false,fx:2,fy:-1}],
 noemi:["rolê",{cabelo:"coque",oculos:"K",boca:"sorri",fy:1}],
 caio:["capuz",{cabelo:"crespo",olhos:"feliz",boca:"aberta",orelha:false}],
 iara:["preta",{cabelo:"longo",c:"C",orelha:false,boca:"pequena",fx:-2}],
 tom:["branca",{cabelo:"curto",oculos:"B",fx:3}],
 june:["vneck",{cabelo:"chanel",c:"C",orelha:false,fx:4,extra:l("M14 -21L23 -17","B",4)}],
 heitor:["cinza",{cabelo:"curto",barba:"cheia",olhos:"feliz"}],
 val:["camisa",{cabelo:"mullet",orelha:false,boca:"lado",fx:2}],
 bia:["gola",{cabelo:"nada",sobr:"alta",fx:3,extra:a(-32,18,4.500,5.500,"none","B")}],
 gil:["capuz",{cabelo:"gorro",barba:"rala",fx:2}],
 davi:["camisa",{cabelo:"curto",boca:"lado",sobr:"alta",fx:4}],
 ivo:["careca",{cabelo:"tufos",oculos:"K",olhos:"feliz",sobr:"alta",boca:"aberta"}],
};
/** fundo: no quadro, o disco azul-claro separa o rosto branco da tela e deixa ver gente mesmo de longe */
export function rosto(n,s,{p=s<=48,fundo="@G"}={}){
 const[r,op]=ROSTOS[n],e=p?1.980:1.680,w=(p?7.500:4.400)/e,i="r"+n+s;espessura(w);
 return`<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 200 200"><clipPath id="${i}"><circle cx="100" cy="100" r="100"/></clipPath><g clip-path="url(#${i})"><rect width="200" height="200" fill="${fundo}"/>${g(ROUPA[r]()+cabeca({...op,w,p}),100,p?102:98,e)}</g></svg>`;
}
