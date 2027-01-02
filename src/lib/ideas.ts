/** What Otto does well, said the way a person asks. */
export interface Idea {
  icon:
    | "imagem"
    | "sistema"
    | "circuito"
    | "planta"
    | "tabela"
    | "web"
    | "olho"
    | "texto"
    | "tarefas"
    | "codigo"
    | "falhas";
  /** What is shown; the request is `ask`, or this. */
  label: string;
  /** Where there is less room. */
  short: string;
  ask?: string;
  /** It starts by choosing a picture. */
  photo?: boolean;
}
const clone: Idea = {
  icon: "imagem",
  label: "Copiar uma imagem para o quadro",
  short: "Copiar uma imagem",
  photo: true,
};
const drawings: Idea[] = [
  {
    icon: "sistema",
    label: "Desenhar a arquitetura de um app de entregas",
    short: "Arquitetura de sistema",
    ask: "Desenhe a arquitetura de um app de entregas",
  },
  {
    icon: "circuito",
    label: "Fazer o esquema elétrico de um LED com botão",
    short: "Esquema elétrico",
    ask: "Faça o esquema elétrico de um LED com botão, resistor e bateria de 9 V",
  },
  {
    icon: "planta",
    label: "Montar a planta de um escritório pequeno",
    short: "Planta de escritório",
    ask: "Monte a planta de um escritório de 5 por 4 metros, com duas mesas, estante e sofá",
  },
  {
    icon: "tabela",
    label: "Comparar três bancos de dados numa tabela",
    short: "Tabela comparativa",
    ask: "Compare PostgreSQL, MongoDB e Redis numa tabela no quadro",
  },
];
export function ideasFor({
  document,
  repo,
}: {
  document: boolean;
  repo: boolean;
}): Idea[] {
  const code: Idea[] = repo
    ? [
        {
          icon: "codigo",
          label: "Desenhar a arquitetura deste repositório",
          short: "Arquitetura do código",
          ask: "Desenhe a arquitetura deste repositório",
        },
        {
          icon: "falhas",
          label: "Procurar vulnerabilidades no código",
          short: "Vulnerabilidades",
          ask: "Procure vulnerabilidades no código e diga como corrigir",
        },
      ]
    : [];
  if (document)
    return [
      ...code,
      {
        icon: "web",
        label: "Escrever um relatório com as notícias de hoje",
        short: "Relatório de notícias",
        ask: "Pesquise as notícias de tecnologia das últimas 48 horas e escreva um relatório no documento",
      },
      {
        icon: "texto",
        label: "Resumir este documento em cinco linhas",
        short: "Resumo",
        ask: "Resuma este documento em cinco linhas",
      },
      {
        icon: "tarefas",
        label: "Transformar este documento em tarefas",
        short: "Tarefas",
        ask: "Transforme este documento em tarefas",
      },
    ];
  return [...code, clone, ...drawings].slice(0, 5);
}
