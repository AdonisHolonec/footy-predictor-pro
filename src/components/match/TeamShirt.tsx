import { useId } from "react";
import { kitFor } from "../../../server-utils/teamKits.js";
import { SHIRT_VIEWBOX, shirtMarkup } from "../../../server-utils/teamShirt.js";

type Props = {
  /** null = the draw: a blank shirt in the draw colour. */
  team: string | null;
  /** White edge that lifts the shirt off a coloured ground. */
  sticker?: boolean;
  className?: string;
};

/** A club's shirt in its traditional colours. Decorative: the caller names the team in text. */
export default function TeamShirt({ team, sticker = false, className = "" }: Props) {
  const clip = `shirt-${useId().replace(/:/g, "")}`;
  return (
    <svg
      viewBox={SHIRT_VIEWBOX}
      className={`block aspect-[46/43] ${className}`}
      aria-hidden="true"
      data-shirt={team == null ? "draw" : kitFor(team).known ? team : "neutral"}
      // Our own constant drawing, shared with the public pages; it carries no outside text.
      dangerouslySetInnerHTML={{ __html: shirtMarkup(team, { clip, sticker }) }}
    />
  );
}
