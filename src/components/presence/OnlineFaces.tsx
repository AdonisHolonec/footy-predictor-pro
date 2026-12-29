import { useId, type CSSProperties } from "react";
import { FAN_KITS } from "../../../server-utils/teamKits.js";
import { SHIRT_VIEWBOX, kitMarkup } from "../../../server-utils/teamShirt.js";
import type { OnlineFace } from "../../services/presenceService";

/** One person: the reader by their own initial, as in the header; anyone else by a shirt of no club. */
function Face({ face, initial, index, over }: { face: OnlineFace; initial: string; index: number; over: number }) {
  const clip = `fan-${useId().replace(/:/g, "")}`;
  return (
    <span
      data-face={face.you ? "you" : face.shirt}
      className={`fp-pop relative grid h-8 w-8 place-items-center overflow-hidden rounded-full border-2 border-[var(--fp-bg-card)] ${
        face.you ? "bg-[var(--fp-accent)] font-display text-sm font-bold text-[var(--fp-on-accent)]" : "bg-[var(--fp-bg-muted)]"
      } ${index > 0 ? "-ml-2" : ""}`}
      style={{ "--i": index, zIndex: over } as CSSProperties}
    >
      {face.you ? (
        initial
      ) : (
        <svg
          viewBox={SHIRT_VIEWBOX}
          className="mt-1 block w-6"
          // Our own constant drawing; nothing about the person is written into it.
          dangerouslySetInnerHTML={{ __html: kitMarkup(FAN_KITS[face.shirt % FAN_KITS.length], { clip }) }}
        />
      )}
    </span>
  );
}

/** The people online, in a row, each partly under the one before. Decorative: the count beside it says it in words. */
export default function OnlineFaces({ faces, initial }: { faces: OnlineFace[]; initial: string }) {
  return (
    <span className="isolate flex items-center" aria-hidden="true" data-testid="online-faces">
      {faces.map((face, index) => (
        <Face key={index} face={face} initial={initial} index={index} over={faces.length - index} />
      ))}
    </span>
  );
}
