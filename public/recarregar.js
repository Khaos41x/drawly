// Servido no lugar de um /assets/*.js que não existe mais: a aba é de uma versão antiga e precisa recarregar.
const chave = "drawly-recarregou";
if (Date.now() - Number(sessionStorage.getItem(chave) || 0) < 15000) throw new Error("Arquivo do Drawly não encontrado.");
sessionStorage.setItem(chave, String(Date.now()));
location.reload();
await new Promise(() => {});
