import { Scene } from "./Art";
import { useEffect, useState } from "react";
import { MoreHorizontal, UserMinus, UserPlus } from "lucide-react";
import { ActionMenu } from "./ActionMenu";
import { Avatar } from "./Avatar";
import { Dialog } from "./Dialog";
import { InviteLink } from "./InviteLink";
import { askFriend, friendLink, removeFriend } from "./lib/friends";
import type { Period, Person, useFriends } from "./lib/friends";
import { friendlyError } from "./lib/supabase";

const PERIODS: [Period, string][] = [
  ["hoje", "Hoje"],
  ["semana", "Semana"],
  ["tudo", "Total"],
];
function studied(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}

export function Friends({
  userId,
  data,
  themeButton,
}: {
  userId: string;
  data: ReturnType<typeof useFriends>;
  themeButton: React.ReactNode;
}) {
  const { friends, period, setPeriod, reload } = data;
  const [now, setNow] = useState(Date.now);
  const [inviting, setInviting] = useState(false);
  const [removing, setRemoving] = useState<Person | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(interval);
  }, []);
  const run = async (change: Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await change;
      await reload();
    } catch (cause) {
      setError(friendlyError(cause));
    } finally {
      setBusy(false);
      setRemoving(null);
    }
  };
  // Who is studying keeps counting between one reading and the next.
  const ranking = (friends?.ranking ?? [])
    .map((person) => ({
      ...person,
      segundos:
        person.segundos +
        (person.estudando ? Math.max(0, now - friends!.at) / 1000 : 0),
    }))
    .sort((a, b) => b.segundos - a.segundos);
  const best = ranking[0]?.segundos || 1;
  const failure = error || data.error;

  return (
    <div className="friends-page">
      <header className="page-heading">
        <div className="page-title">
          <h1>Amigos</h1>
        </div>
        <div className="page-actions">
          <span className="desktop-theme">{themeButton}</span>
          <button onClick={() => setInviting(true)}>
            <UserPlus size={17} aria-hidden="true" />
            Convidar
          </button>
        </div>
      </header>
      {failure && (
        <div className="notice error" role="alert">
          <span>{failure}</span>
          <button className="text-button" onClick={() => void reload()}>
            Tentar de novo
          </button>
        </div>
      )}

      {!!friends?.pedidos.length && (
        <section>
          <h2>Pedidos de amizade</h2>
          <ul className="people-list">
            {friends.pedidos.map((person) => (
              <li key={person.id}>
                <Avatar id={person.id} name={person.nome} />
                <span className="people-name truncate">{person.nome}</span>
                <button
                  className="text-button"
                  disabled={busy}
                  aria-label={`Recusar ${person.nome}`}
                  onClick={() => void run(removeFriend(person.id))}
                >
                  Recusar
                </button>
                <button
                  disabled={busy}
                  aria-label={`Aceitar ${person.nome}`}
                  onClick={() => void run(askFriend(person.id))}
                >
                  Aceitar
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <div className="ranking-heading">
          <h2>Tempo de estudo</h2>
          <div className="segments" role="group" aria-label="Período">
            {PERIODS.map(([key, label]) => (
              <button
                key={key}
                aria-pressed={period === key}
                onClick={() => setPeriod(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {ranking.length === 1 && (
          <Scene small art="estudar" title="Estudar junto rende mais">
            <p>Convide alguém e vejam aqui quem estudou mais.</p>
          </Scene>
        )}
        <ol className="ranking" aria-busy={!friends}>
          {ranking.map((person, index) => (
            <li key={person.id}>
              <span className="ranking-place">{index + 1}</span>
              <Avatar
                id={person.id}
                name={person.nome}
                offline={!person.estudando}
              />
              <div className="ranking-person">
                <div>
                  <span className="truncate">
                    {person.nome}
                    {person.id === userId && " (você)"}
                  </span>
                  <span className="ranking-time">
                    {studied(person.segundos)}
                  </span>
                </div>
                <i
                  className="ranking-bar"
                  aria-hidden="true"
                  style={{ "--share": person.segundos / best } as never}
                />
                {person.estudando && <small>Estudando agora</small>}
              </div>
              {person.id === userId ? (
                <span className="ranking-gap" />
              ) : (
                <ActionMenu
                  className="icon-button"
                  label={`Ações de ${person.nome}`}
                  items={[
                    {
                      icon: UserMinus,
                      label: "Desfazer amizade",
                      danger: true,
                      onSelect: () => setRemoving(person),
                    },
                  ]}
                >
                  <MoreHorizontal size={17} aria-hidden="true" />
                </ActionMenu>
              )}
            </li>
          ))}
        </ol>
        {ranking.length > 0 && (
          <p className="friends-hint">
            O tempo vem do timer dos quadros. Pausas não contam.
          </p>
        )}
      </section>

      {!!friends?.colegas.length && (
        <section>
          <h2>Dos seus Spaces</h2>
          <ul className="people-list">
            {friends.colegas.map((person) => (
              <li key={person.id}>
                <Avatar id={person.id} name={person.nome} offline />
                <span className="people-name truncate">{person.nome}</span>
                <button
                  className={person.pedido ? "text-button" : "secondary"}
                  disabled={busy}
                  aria-label={`${person.pedido ? "Cancelar pedido a" : "Adicionar"} ${person.nome}`}
                  onClick={() =>
                    void run(
                      person.pedido
                        ? removeFriend(person.id)
                        : askFriend(person.id),
                    )
                  }
                >
                  {person.pedido ? "Cancelar pedido" : "Adicionar"}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {inviting && (
        <Dialog title="Convidar amigos" onClose={() => setInviting(false)}>
          <p>
            Quem abrir o link e aceitar vira seu amigo. Cada pessoa vê o tempo
            de estudo da outra.
          </p>
          <InviteLink label="Link de amizade" load={friendLink} />
        </Dialog>
      )}
      {removing && (
        <Dialog
          title="Desfazer amizade?"
          busy={busy}
          onClose={() => setRemoving(null)}
        >
          <p>
            Você e {removing.nome} deixam de ver o tempo de estudo um do outro.
            Os Spaces continuam iguais.
          </p>
          <div className="dialog-actions">
            <button
              className="secondary"
              disabled={busy}
              onClick={() => setRemoving(null)}
            >
              Cancelar
            </button>
            <button
              className="danger"
              disabled={busy}
              onClick={() => void run(removeFriend(removing.id))}
            >
              Desfazer
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
