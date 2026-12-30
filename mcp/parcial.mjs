/** Lê um JSON que ainda está chegando: fecha o que ficou aberto e larga o que não dá para entender. */
export function parcial(json) {
  const abertos = [];
  let texto = false;
  let escape = -1;
  // O último ponto em que tudo até ali estava completo.
  let inteiro = { ate: 0, fecha: "" };
  const fechar = () => abertos.toReversed().join("");
  for (let i = 0; i < json.length; i++) {
    const letra = json[i];
    if (texto) {
      if (escape >= 0) escape = letra === "u" && i === escape + 1 ? escape : json[escape + 1] === "u" && i < escape + 5 ? escape : -1;
      else if (letra === "\\") escape = i;
      else if (letra === '"') texto = false;
    } else if (letra === '"') texto = true;
    else if (letra === "{" || letra === "[") {
      abertos.push(letra === "{" ? "}" : "]");
      inteiro = { ate: i + 1, fecha: fechar() };
    } else if (letra === "}" || letra === "]") {
      abertos.pop();
      inteiro = { ate: i + 1, fecha: fechar() };
    } else if (letra === ",") inteiro = { ate: i, fecha: fechar() };
  }
  const ler = (inicio, fim) => {
    try {
      return JSON.parse(inicio + fim);
    } catch {
      return undefined;
    }
  };
  return (
    (texto ? ler(json.slice(0, escape < 0 ? undefined : escape), `"${fechar()}`) : ler(json, fechar())) ??
    ler(json.slice(0, inteiro.ate), inteiro.fecha) ??
    {}
  );
}
