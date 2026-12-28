import { expect, it } from "vitest";
import {
  addCard,
  addColumn,
  moveCard,
  moveColumn,
  putAway,
  removeCard,
  type State,
} from "./kanban";

const card = (id: string) => ({ id, titulo: id });
const state: State = {
  titulo: "Loja",
  colunas: [
    { id: "a", nome: "A fazer", cartoes: [card("1"), card("2")] },
    { id: "b", nome: "Fazendo", cartoes: [] },
    { id: "c", nome: "Pronto", cartoes: [card("3")] },
  ],
};
const order = (value: State) =>
  value.colunas
    .map((column) => column.id + column.cartoes.map((item) => item.id).join(""))
    .join(" ");

it("moves columns and cards", () => {
  expect(order(moveColumn("a", 2)(state))).toBe("b c3 a12");
  expect(order(moveColumn("c", 0)(state))).toBe("c3 a12 b");
  expect(order(moveCard("1", "c", "3")(state))).toBe("a2 b c13");
  expect(order(moveCard("1", "a", null)(state))).toBe("a21 b c3");
});
it("undoes what was removed, in the same place", () => {
  expect(order(addCard("a", card("1"), 0)(removeCard("1")(state)))).toBe(
    order(state),
  );
  const [first, ...rest] = state.colunas;
  expect(order(addColumn(first, 0)({ ...state, colunas: rest }))).toBe(
    order(state),
  );
});
it("keeps an archived Kanban archived through other changes", () => {
  const away = putAway(true)(state);
  expect(removeCard("1")(away).arquivado).toBe(true);
  expect(putAway(false)(away).arquivado).toBeUndefined();
});
