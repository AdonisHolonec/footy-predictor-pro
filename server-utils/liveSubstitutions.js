/**
 * Who came on and who went off.
 *
 * A substitution names two players without saying which is which, so the answer is read from
 * the match itself: the one who was on the pitch is the one leaving. Without the starting
 * elevens nothing is claimed and the two names are shown as a pair.
 *
 * @param {Array<{startXI?: Array<{player?: {id?: number}}>}>} lineups the row's own lineups
 * @returns {(event: object) => {playerIn?: string, playerOut?: string}} call it in match order
 */
export function substitutionReader(lineups) {
  const onPitch = new Set(
    (Array.isArray(lineups) ? lineups : [])
      .flatMap((team) => team?.startXI ?? [])
      .map((entry) => entry?.player?.id)
      .filter(Boolean)
  );
  return ({ player, assist }) => {
    if (!player?.id || !assist?.id || onPitch.has(player.id) === onPitch.has(assist.id)) return {};
    const [off, on] = onPitch.has(player.id) ? [player, assist] : [assist, player];
    onPitch.delete(off.id);
    onPitch.add(on.id);
    return on.name && off.name ? { playerIn: on.name, playerOut: off.name } : {};
  };
}
