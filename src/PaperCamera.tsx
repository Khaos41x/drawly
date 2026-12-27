import { useEffect, useRef, useState } from "react";
import { ImageUp, LoaderCircle, X } from "lucide-react";

/** At most 1600 px on the long side: enough to read, light enough to travel. */
async function shrink(
  source: HTMLVideoElement | ImageBitmap,
  width: number,
  height: number,
) {
  const scale = Math.min(1, 1600 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.82, 0.6, 0.4]) {
    const data = canvas.toDataURL("image/jpeg", quality).split(",")[1];
    if (data.length < 1_400_000) return data;
  }
  throw new Error("A foto ficou grande demais. Tente de novo mais de perto.");
}

export function PaperCamera({
  onPhoto,
  onClose,
}: {
  onPhoto: (jpeg: string) => Promise<void>;
  onClose: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [live, setLive] = useState<"abrindo" | "aberta" | "sem">("abrindo");
  const [photo, setPhoto] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let stream: MediaStream | undefined;
    let alive = true;
    Promise.resolve()
      .then(() =>
        navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 1920 } },
        }),
      )
      .then((opened) => {
        stream = opened;
        if (!alive) return opened.getTracks().forEach((track) => track.stop());
        video.current!.srcObject = opened;
        setLive("aberta");
      })
      .catch(() => alive && setLive("sem"));
    return () => {
      alive = false;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);
  const send = async (make: () => Promise<string>) => {
    try {
      setError("");
      const jpeg = await make();
      setPhoto(jpeg);
      await onPhoto(jpeg);
    } catch (cause) {
      setPhoto("");
      setError((cause as Error).message);
    }
  };
  return (
    <div
      className="paper-camera"
      role="dialog"
      aria-label="Fotografar um papel"
    >
      <video
        ref={video}
        autoPlay
        playsInline
        muted
        onLoadedMetadata={(event) => void event.currentTarget.play()}
      />
      {photo && <img src={`data:image/jpeg;base64,${photo}`} alt="" />}
      <header>
        <h2>
          {photo
            ? "Um segundo"
            : live === "sem"
              ? "Escolha a foto do papel"
              : "Aponte para o papel"}
        </h2>
        <button aria-label="Fechar câmera" onClick={onClose}>
          <X size={24} />
        </button>
      </header>
      {error && <p role="alert">{error}</p>}
      <footer>
        {photo ? (
          <LoaderCircle className="spin" aria-label="Enviando" />
        ) : (
          <>
            <button
              aria-label="Escolher uma foto"
              className="paper-file"
              onClick={() => file.current?.click()}
            >
              <ImageUp size={26} strokeWidth={1.7} />
            </button>
            {live === "aberta" && (
              <button
                className="paper-shutter"
                aria-label="Fotografar"
                onClick={() =>
                  void send(() =>
                    shrink(
                      video.current!,
                      video.current!.videoWidth,
                      video.current!.videoHeight,
                    ),
                  )
                }
              />
            )}
          </>
        )}
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => {
            const chosen = event.target.files?.[0];
            if (chosen)
              void send(async () => {
                const image = await createImageBitmap(chosen).catch(() => {
                  throw new Error("Este arquivo não abre como foto.");
                });
                return shrink(image, image.width, image.height);
              });
            event.target.value = "";
          }}
        />
      </footer>
    </div>
  );
}
