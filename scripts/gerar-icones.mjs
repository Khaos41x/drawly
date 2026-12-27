// Gera src/lib/icons.json a partir de simple-icons (CC0) e lucide (ISC): node scripts/gerar-icones.mjs
import { writeFileSync } from "node:fs";
import * as marcas from "simple-icons";
import { icons as traços } from "lucide-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// slug do simple-icons, com apelidos separados por vírgula
const TECNOLOGIA = `react:reactjs;nextdotjs:next,nextjs;vuedotjs:vue,vuejs;nuxt;angular;svelte;astro;remix;solid;vite;typescript:ts;javascript:js;html5:html;css:css3;tailwindcss:tailwind;sass;bootstrap;redux;reactquery;nodedotjs:node,nodejs;deno;bun;express;nestjs:nest;fastify;python;django;flask;fastapi;go:golang;rust;ruby;rubyonrails:rails;php;laravel;symfony;openjdk:java;spring;springboot;kotlin;swift;dotnet:.net,csharp,c#;cplusplus:c++;c;elixir;phoenixframework:phoenix;scala;clojure;haskell;lua;r;julia;dart;flutter;android;ios;apple;expo;electron;tauri;unity;unrealengine:unreal;godotengine:godot;graphql;apollographql:apollo;trpc;socketdotio:socket.io,websocket;prisma;drizzle;typeorm;sequelize;postgresql:postgres,pg;mysql;mariadb;sqlite;mongodb:mongo;redis;elasticsearch:elastic;opensearch;neo4j;apachecassandra:cassandra;clickhouse;duckdb;cockroachlabs:cockroachdb;couchbase;influxdb;timescale;rabbitmq:rabbit;apachekafka:kafka;apachespark:spark;apacheairflow:airflow;nats.io;mqtt;celery;docker;kubernetes:k8s;helm;podman;nginx;apache;caddy;traefikproxy:traefik;linux;ubuntu;debian;redhat;alpinelinux:alpine;gnubash:bash;git;github;gitlab;bitbucket;githubactions:actions;jenkins;circleci;argo:argocd;terraform;ansible;pulumi;vagrant;prometheus;grafana;datadog;newrelic;sentry;kibana;logstash;opentelemetry;jest;vitest;cypress;testinglibrary;storybook;eslint;prettier;webpack;rollupdotjs:rollup;esbuild;babel;npm;pnpm;yarn;turborepo;nx;jupyter;pandas;numpy;scikitlearn:sklearn;tensorflow;pytorch;keras;huggingface;langchain;ollama;anthropic;claude;openai;googlegemini:gemini;raspberrypi;arduino;wordpress;shopify;strapi;sanity;contentful;ghost;magento;woocommerce;n8n;zapier`;
const SERVICOS = `vercel;netlify;cloudflare;cloudflareworkers:workers;googlecloud:gcp;firebase;supabase;railway;render;flydotio:fly;digitalocean;heroku;hetzner;akamai;fastly;planetscale;neon;upstash;turso;clerk;auth0;okta;keycloak;stripe;mercadopago:mercado pago;paypal;pix;picpay;nubank;visa;mastercard;applepay:apple pay;googlepay:google pay;twilio;sendgrid;resend;mailchimp;mailgun;algolia;meilisearch;discord;slack;telegram;whatsapp:zap;messenger;instagram;facebook;x:twitter;youtube;tiktok;linkedin;twitch;spotify;reddit;pinterest;signal;zoom;googlemeet:meet;microsoftteams:teams;gmail;googledrive:drive;googlesheets:planilha google;googlecalendar:google agenda;googlemaps:maps;googleanalytics:analytics;dropbox;notion;figma;miro;trello;jira;asana;linear;clickup;confluence;airtable;obsidian;hubspot;salesforce;zendesk;intercom;posthog;mixpanel;hotjar;segment;amazonwebservices:aws;amazons3:s3;awslambda:lambda;microsoftazure:azure;ifood;uber;googlechrome:chrome;firefoxbrowser:firefox;safari;brave`;
const GERAIS = `User:usuário,cliente,pessoa;Users:clientes,usuários,equipe,time;Server:servidor,backend;Database:banco,banco de dados,bd;HardDrive:disco,armazenamento;Cloud:nuvem;Globe:internet,web,navegador;Smartphone:celular,app,aplicativo;Monitor:computador,desktop,tela;Laptop:notebook;Tablet;Watch:relógio;Cpu:processador;MemoryStick:memória;Router:roteador;Wifi:wi-fi;Lock:segurança,senha;Key:chave,token;ShieldCheck:proteção,autenticação;Mail:email,e-mail;MessageCircle:mensagem,chat;Bell:aviso,notificação;Phone:telefone;Camera:câmera;Image:imagem,foto;Video:vídeo;Mic:microfone;Music:música;FileText:documento,arquivo;Folder:pasta;Table:tabela,planilha;ChartLine:gráfico;ChartPie:pizza;ListTodo:tarefas;Calendar:agenda,calendário;Clock:tempo,agendador;Timer:cronômetro;Search:busca;Settings:configuração;Wrench:ferramenta;Hammer:obra;Bug:erro;Code:código;Terminal;GitBranch:versão;Package:pacote,produto,estoque;Truck:entrega,frete;Store:loja;ShoppingCart:carrinho;CreditCard:pagamento,cartão;Wallet:carteira;Banknote:dinheiro;Receipt:nota fiscal,recibo;Tag:preço;Gift:presente;Percent:desconto;House:casa;Building2:prédio,empresa;MapPin:lugar,endereço;Car:carro;Plane:avião;Bike:bicicleta;Heart:favorito;Star:estrela;Flag:meta;Trophy:prêmio;Lightbulb:ideia;Brain:cérebro,inteligência;Sparkles:ia;Bot:robô;Zap:rápido,evento;Flame:quente;Leaf:planta;Sun:sol;Moon:lua;Coffee:café;Pizza;Book:livro;GraduationCap:aluno,escola;Stethoscope:médico;Pill:remédio;Dumbbell:academia;Gamepad2:jogo;Palette:arte;Printer:impressora;Layers:camadas,fila;Inbox:caixa de entrada;Send:enviar;Upload:subir;Download:baixar;Link:ligação;Workflow:fluxo;Network:rede;Rocket:lançamento;CircleCheck:pronto,ok;TriangleAlert:atenção,cuidado;CircleHelp:dúvida`;

const NOMES = { nextdotjs: "Next.js", openjdk: "Java", css: "CSS" };
const lista = (texto) => texto.split(";").map((t) => { const [id, a] = t.split(/:(.*)/s); return [id, a ? a.split(",") : []]; });
const faltam = [];
const saida = [];
for (const [grupo, texto] of [["tecnologia", TECNOLOGIA], ["servicos", SERVICOS]])
  for (const [slug, apelidos] of lista(texto)) {
    const marca = Object.values(marcas).find((m) => m.slug === slug.replace(".", "dot"));
    if (!marca) { faltam.push(slug); continue; }
    // Marcas quase pretas somem no tema escuro: o traço neutro do quadro inverte com o tema.
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(marca.hex.slice(i, i + 2), 16));
    const cor = r + g + b < 130 || r + g + b > 700 ? "#1e1e1e" : `#${marca.hex.toLowerCase()}`;
    saida.push({ id: slug, nome: NOMES[slug] ?? marca.title, grupo, cor, apelidos, d: marca.path });
  }
const PT = (nome, apelidos) => (apelidos[0] ? apelidos[0][0].toUpperCase() + apelidos[0].slice(1) : nome);
for (const [nome, apelidos] of lista(GERAIS)) {
  const Icone = traços[nome];
  if (!Icone) { faltam.push(nome); continue; }
  const svg = renderToStaticMarkup(createElement(Icone)).replace(/^<svg[^>]*>|<\/svg>$/g, "").replaceAll('"', "'");
  saida.push({ id: `l-${nome.toLowerCase()}`, nome: PT(nome, apelidos), grupo: "geral", apelidos, svg });
}
writeFileSync("src/lib/icons.json", JSON.stringify(saida));
console.log(`${saida.length} ícones. Fora do simple-icons atual: ${faltam.join(", ") || "nenhum"}`);
