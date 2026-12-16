import { useCallback, useEffect, useRef, useState } from "react";
import { client, friendlyError } from "./supabase";
import { useStudying } from "./timerStore";

export type Period = "hoje" | "semana" | "tudo";
export type Person = { id: string; nome: string };
export type Ranked = Person & { segundos: number; estudando: boolean };
export interface Friends {
  ranking: Ranked[];
  pedidos: Person[];
  colegas: (Person & { pedido: boolean })[];
  /** When these totals were read, so the running ones can keep counting. */
  at: number;
}

async function call<T>(name: string, args: Record<string, unknown> = {}) {
  const { data, error } = await client().rpc(name, args);
  if (error) throw error;
  return data as T;
}
export const friendLink = async (renew = false) =>
  `${location.origin}/a/${await call<string>("drawly_amizade_link", { p_novo: renew })}`;
/** Asks, or accepts when the other person has already asked. */
export const askFriend = (id: string) =>
  call<void>("drawly_amizade_pedir", { p_perfil: id });
export const removeFriend = (id: string) =>
  call<void>("drawly_amizade_remover", { p_perfil: id });

/** `version` changes when a friend starts, stops, asks or accepts. */
export function useFriends(version: number) {
  const [period, setPeriod] = useState<Period>("hoje");
  const [friends, setFriends] = useState<Friends | null>(null);
  const [error, setError] = useState("");
  const latest = useRef(0);
  const reload = useCallback(async () => {
    const request = ++latest.current;
    try {
      const data = await call<Omit<Friends, "at">>("drawly_amigos", {
        p_periodo: period,
      });
      if (request !== latest.current) return;
      setFriends({ ...data, at: Date.now() });
      setError("");
    } catch (cause) {
      if (request === latest.current) setError(friendlyError(cause));
    }
  }, [period]);
  useEffect(() => {
    void Promise.resolve().then(reload);
    const refresh = () => {
      if (!document.hidden) void reload();
    };
    const interval = setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [reload, version]);
  return { period, setPeriod, friends, error, reload };
}

/** Tells the server, every minute, that the study clock is running. */
export function useStudyRecorder() {
  const active = useStudying();
  useEffect(() => {
    if (!active) return;
    // A lost signal is made up for by the next one, up to five minutes later.
    const mark = (on: boolean) =>
      void call("drawly_estudo_marcar", { p_ativo: on }).catch(() => undefined);
    mark(true);
    const interval = setInterval(mark, 60_000, true);
    return () => {
      clearInterval(interval);
      mark(false);
    };
  }, [active]);
}
