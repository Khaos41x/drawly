import { expect, it } from "vitest";
import { composeParts, missing, partsOf, repoOf } from "./github";

const compose = {
  path: "docker-compose.yml",
  text: `version: "3"
services:
  api:
    build: ./api
    depends_on:
      - cache
      - db
    ports: ["3000:3000"]
  db:
    image: postgres:16 # principal
    environment:
      POSTGRES_DB: loja
  cache:
    image: "redis:7-alpine"
  fila:
    image: docker.io/library/rabbitmq:3-management
    depends_on:
      api:
        condition: service_healthy
volumes:
  dados:
`,
};

it("lê serviços e dependências do compose", () => {
  expect(composeParts(compose)).toEqual([
    { name: "api", file: "docker-compose.yml", users: ["RabbitMQ"] },
    { name: "PostgreSQL", file: "docker-compose.yml", users: ["api"] },
    { name: "Redis", file: "docker-compose.yml", users: ["api"] },
    { name: "RabbitMQ", file: "docker-compose.yml", users: [] },
  ]);
});

it("mostra só o que falta no desenho e ninguém dispensou", () => {
  const parts = partsOf([
    compose,
    {
      path: "api/package.json",
      text: JSON.stringify({
        name: "loja-api",
        dependencies: { ioredis: "5", stripe: "1", express: "5" },
      }),
    },
    { path: "outra/package.json", text: "{quebrado" },
  ]);
  const found = missing(parts, ["API da loja", "Banco Postgres"], ["rabbitmq"]);
  expect(found.map((item) => item.name)).toEqual(["Redis", "Stripe"]);
  expect(found[0].users).toEqual(["api", "loja-api"]);
});

it("aceita nome e endereço do repositório", () => {
  expect(repoOf("https://github.com/Loja/api.git")).toBe("Loja/api");
  expect(repoOf("loja/api/tree/main")).toBe("loja/api");
  expect(repoOf("loja")).toBeNull();
  expect(repoOf("https://exemplo.com/a/b")).toBeNull();
});
