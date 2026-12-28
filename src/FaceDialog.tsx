import { useState } from "react";
import { Dialog } from "./Dialog";
import { chooseFace, facePicture, faces, useFace } from "./lib/faces";
import { friendlyError } from "./lib/supabase";

export function FaceDialog({
  userId,
  onClose,
}: {
  userId: string;
  onClose: () => void;
}) {
  const face = useFace(userId);
  const [error, setError] = useState("");
  return (
    <Dialog title="Qual destes é você?" onClose={onClose}>
      <img className="face-now" src={facePicture(face, true)} alt="" />
      <div className="face-grid" role="group" aria-label="Rostos">
        {faces.map((item) => (
          <button
            key={item}
            type="button"
            aria-label={`Rosto ${item}`}
            aria-pressed={item === face}
            onClick={() => {
              setError("");
              chooseFace(userId, item).catch((cause: unknown) =>
                setError(friendlyError(cause)),
              );
            }}
          >
            <img src={facePicture(item)} alt="" />
          </button>
        ))}
      </div>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}
