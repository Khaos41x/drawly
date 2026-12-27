import { useCallback, useState } from "react";
import { PaperCamera } from "./PaperCamera";
import { Listening, PhoneBar, PhoneWriter } from "./PhoneBar";
import { useSpeech } from "./lib/speech";

export interface Place {
  id: string;
  label: string;
  note?: string;
}
/** The same three buttons outside a board: paper, voice and places. */
export function PhoneHome({
  places,
  current,
  hint,
  onGo,
  onSay,
  onPhoto,
}: {
  places: { title?: string; items: Place[] }[];
  current: string;
  hint: string;
  onGo: (id: string) => void;
  onSay: (text: string) => void;
  onPhoto: (jpeg: string) => Promise<void>;
}) {
  const [map, setMap] = useState(false);
  const [camera, setCamera] = useState(false);
  const [writing, setWriting] = useState(false);
  const { heard, start, stop } = useSpeech(
    useCallback(() => setWriting(true), []),
  );
  const finish = async () => {
    const text = await stop();
    if (text) onSay(text);
  };
  return (
    <>
      {heard ? (
        <div className="phone-over">
          <Listening heard={heard} hint={hint} onStop={() => void finish()} />
        </div>
      ) : null}
      <div className={heard ? "phone-dock quiet" : "phone-dock"}>
        <PhoneBar
          onCamera={() => setCamera(true)}
          onTalk={() => void start()}
          onRelease={(held) => {
            if (held) void finish();
          }}
          onMap={() => setMap(!map)}
          mapOpen={map}
          mapLabel="Lugares"
        />
      </div>
      {map && (
        <>
          <button
            className="phone-shade"
            aria-label="Fechar"
            onClick={() => setMap(false)}
          />
          <nav className="phone-card phone-places" aria-label="Lugares">
            {places.map(({ title, items }, index) => (
              <div key={index}>
                {title && <h2>{title}</h2>}
                {items.map((place) => (
                  <button
                    key={place.id}
                    aria-current={place.id === current ? "page" : undefined}
                    onClick={() => {
                      setMap(false);
                      onGo(place.id);
                    }}
                  >
                    <span className="truncate">{place.label}</span>
                    {place.note && <small>{place.note}</small>}
                  </button>
                ))}
              </div>
            ))}
          </nav>
        </>
      )}
      {writing && (
        <PhoneWriter
          placeholder={hint}
          onClose={() => setWriting(false)}
          onSend={(text) => {
            setWriting(false);
            onSay(text);
          }}
        />
      )}
      {camera && (
        <PaperCamera onClose={() => setCamera(false)} onPhoto={onPhoto} />
      )}
    </>
  );
}
