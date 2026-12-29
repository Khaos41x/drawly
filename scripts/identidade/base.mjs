/** Cores por papel; o tema troca os valores, nunca o desenho. */
export const TEMAS={claro:{K:"#1d1d1f",L:"#1d1d1f",M:"#1d1d1f",P:"#ffffff",G:"#f0f0f2",S:"#dcdce1",C:"#a6a6b0",B:"#2b6cff",R:"#d13b32"},
 escuro:{K:"#1d1d1f",L:"#e8e8ec",M:"#66666f",P:"#f5f5f7",G:"#26262a",S:"#c9c9d0",C:"#a6a6b0",B:"#6c9bff",R:"#ff8078"}};
export const cor=(s,tema="claro")=>s.replace(/@([KLMPGSBRC])/g,(_,c)=>TEMAS[tema][c]);
let W=3.2;export const espessura=w=>{W=w;};
/** linha solta */
export const l=(d,c="K",w=W)=>`<path d="${d}" fill="none" stroke="@${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
/** forma cheia, sem linha */
export const m=(d,c="M")=>`<path d="${d}" fill="@${c}"/>`;
/** forma com linha */
export const f=(d,c="P",k="K",w=W)=>`<path d="${d}" fill="@${c}" stroke="@${k}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const o=(x,y,rx,ry=rx,c="K")=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="@${c}"/>`;
export const a=(x,y,rx,ry=rx,c="P",k="K",w=W)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c==="none"?c:"@"+c}" stroke="@${k}" stroke-width="${w}"/>`;
export const g=(s,x=0,y=0,e=1,r=0,ey=e)=>`<g transform="translate(${x} ${y}) rotate(${r}) scale(${e} ${ey})">${s}</g>`;
/** metade direita e o espelho dela */
export const par=(s,x,y,e=1,r=0)=>g(s+g(s,0,0,-1,0,1),x,y,e,r);
