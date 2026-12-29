import { Fragment, useSyncExternalStore } from "react";
import {
  isGesture,
  isMac,
  keyNames,
  spokenKeys,
  type ShortcutGroup,
} from "./lib/help";

type Layout = ReadonlyMap<string, string>;
let layout: Layout | undefined;
let asked = false;
/** Some shortcuts answer by the place of the key, and "[" is somewhere else
 *  on a Brazilian keyboard. Browsers that do not tell keep the usual names. */
function subscribe(changed: () => void) {
  const { keyboard } = navigator as Navigator & {
    keyboard?: { getLayoutMap?: () => Promise<Layout> };
  };
  if (!asked) {
    asked = true;
    keyboard
      ?.getLayoutMap?.()
      .then((found) => {
        layout = found;
        changed();
      })
      .catch(() => undefined);
  }
  return () => {};
}

export function Keys({ combo }: { combo: string }) {
  const places = useSyncExternalStore(subscribe, () => layout);
  const names = keyNames(combo, isMac(), places);
  return (
    <span className="keys">
      <span className="sr-only">{spokenKeys(names)}</span>
      {names.map((name, index) =>
        isGesture(name) ? (
          <span key={index} aria-hidden="true">
            {name}
          </span>
        ) : (
          <kbd key={index} aria-hidden="true">
            {name}
          </kbd>
        ),
      )}
    </span>
  );
}

export function ShortcutList({
  groups,
  level: Title = "h3",
}: {
  groups: ShortcutGroup[];
  level?: "h3" | "h4";
}) {
  const mac = isMac();
  return groups.map((group) => (
    <section key={group.id} className="shortcut-group">
      <Title>{group.title}</Title>
      <ul>
        {group.items.map((item) => (
          <li key={item.label}>
            <span>{item.label}</span>
            <span>
              {((mac && item.mac) || item.keys).map((combo, index) => (
                <Fragment key={combo}>
                  {index > 0 && <small> ou </small>}
                  <Keys combo={combo} />
                </Fragment>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </section>
  ));
}
