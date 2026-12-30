import { useEffect, useMemo, useRef, useState } from "react";
import { ELITE_LEAGUE_META } from "../../constants/appConstants";
import type { useAuth } from "../../hooks/useAuth";
import type { DayResponse, League, LeagueCatalogEntry } from "../../types";
import { isoToday, normalizeSelectedDates, useLocalStorageState } from "../../utils/appUtils";
import { sortLeagues } from "../../utils/leagueOrdering";

const uniqueIds = (ids: number[]) => [...new Set(ids.map(Number))].filter(Number.isFinite);

type AuthUser = ReturnType<typeof useAuth>["user"];

/**
 * Selecția de ligi + lista sortată pentru dashboard-ul consumer.
 *
 * Lista afișată = TOT catalogul (provider, o singură încărcare / 24h, vezi useLeagueCatalog)
 * ∪ ligile elite configurate, cu numărul de meciuri din zilele selectate suprapus. Lipsa
 * meciurilor într-o zi nu scoate liga din listă. Până se încarcă catalogul (sau dacă
 * încărcarea eșuează) lista cade pe ligile elite — comportamentul dinainte.
 *
 * Ordine: favoritele utilizatorului, apoi diviziile domestice global (toate tier 1, apoi toate
 * tier 2, …), apoi competițiile internaționale de club, apoi restul alfabetic (utils/leagueOrdering).
 *
 * Selecția aparține CONTULUI (`favorite_leagues` în profil), nu dispozitivului. Dispozitivul ține
 * doar o copie, ca lista să apară imediat; scrie în cont numai ce s-a ales pe el. Deschiderea
 * aplicației nu scrie niciodată: altfel ultimul dispozitiv deschis ar șterge alegerile celorlalte.
 */
export function useLeagueSelection({
  user,
  accessToken,
  date,
  selectedDates,
  updateFavoriteLeagues,
  setStatus,
  catalog = null
}: {
  user: AuthUser;
  accessToken: string | undefined;
  date: string;
  selectedDates: string[];
  updateFavoriteLeagues: (leagueIds: number[]) => Promise<unknown>;
  setStatus: (message: string) => void;
  /** Full catalog once loaded; null keeps the elite-only fallback and disables pruning. */
  catalog?: LeagueCatalogEntry[] | null;
}) {
  const [chosen, setChosen] = useState<number[]>([]);
  /** This device's copy: what shows before the account has answered. */
  const [leaguesByUser, setLeaguesByUser] = useLocalStorageState<Record<string, number[]>>("footy.user.favoriteLeagueByUser", {});
  /** Whether everything chosen on this device has reached the account. */
  const [inAccountByUser, setInAccountByUser] = useLocalStorageState<Record<string, boolean>>("footy.user.leaguesInAccount", {});
  const [unsaved, setUnsaved] = useState<{ userId: string; ids: number[] } | null>(null);
  const [searchLeague, setSearchLeague] = useState("");
  const [day, setDay] = useState<DayResponse | null>(null);
  /** For whom the selection was read, and whether from the account or only from this device. */
  const readFor = useRef<{ userId: string; account: boolean } | null>(null);

  function show(forUser: string, ids: number[]) {
    setChosen(ids);
    setLeaguesByUser((prev) => ({ ...prev, [forUser]: ids }));
  }

  function setSelectedLeagueIdsLimited(nextIds: number[]) {
    const ids = uniqueIds(nextIds);
    if (!user?.id) return setChosen(ids);
    show(user.id, ids);
    setInAccountByUser((prev) => ({ ...prev, [user.id]: false }));
    setUnsaved({ userId: user.id, ids });
  }

  /** Catalog ∪ elite meta, one entry per id, day match counts overlaid. Unfiltered and unsorted. */
  const catalogLeagues = useMemo<League[]>(() => {
    const liveById = new Map((day?.leagues ?? []).map((league) => [Number(league.id), league] as const));
    const byId = new Map<number, League>();
    for (const meta of ELITE_LEAGUE_META) {
      byId.set(Number(meta.id), { id: Number(meta.id), name: meta.name, country: meta.country, matches: 0 });
    }
    for (const entry of catalog ?? []) {
      const id = Number(entry.id);
      if (byId.has(id)) continue;
      byId.set(id, { id, name: entry.name, country: entry.country, matches: 0, logo: entry.logo });
    }
    return Array.from(byId.values()).map((league) => {
      const live = liveById.get(league.id);
      if (!live) return league;
      return {
        ...league,
        matches: Number(live.matches || 0),
        logo: league.logo || live.logo,
        name: live.name || league.name,
        country: live.country || league.country
      };
    });
  }, [day, catalog]);

  // Global division ordering (favorites → tier 1 → tier 2 → … → unclassified), see
  // utils/leagueOrdering. Search only narrows visibility; it never changes the order.
  const leaguesSorted = useMemo(() => {
    const q = searchLeague.trim().toLowerCase();
    const leagues = q
      ? catalogLeagues.filter((league) => league.name.toLowerCase().includes(q) || league.country.toLowerCase().includes(q))
      : catalogLeagues;
    return sortLeagues(leagues, user?.favoriteLeagues || []);
  }, [catalogLeagues, searchLeague, user?.favoriteLeagues]);

  /** Every id in the catalog, ignoring the search box — what "Toate ligile" selects. */
  const allCatalogLeagueIds = useMemo(() => catalogLeagues.map((league) => league.id), [catalogLeagues]);

  // Deterministic prune: only against a SUCCESSFULLY loaded catalog, and only ids that
  // catalog ∪ elite do not know. A league without matches today is still known → kept.
  const selectedLeagueIds = useMemo(() => {
    if (!catalog) return chosen;
    const known = new Set(allCatalogLeagueIds);
    const kept = chosen.filter((id) => known.has(id));
    return kept.length === chosen.length ? chosen : kept;
  }, [catalog, allCatalogLeagueIds, chosen]);

  /** Matches of the selected days in the selected leagues: what a prediction run has to go through. */
  const selectedMatchCount = useMemo(() => {
    const selected = new Set(selectedLeagueIds);
    return catalogLeagues.reduce((sum, league) => sum + (selected.has(league.id) ? league.matches : 0), 0);
  }, [catalogLeagues, selectedLeagueIds]);

  const userId = user?.id;
  // Without a profile the account's leagues are unknown, which is not the same as "none".
  const accountLeagues = user?.onboardingCompleted === undefined ? null : user.favoriteLeagues;
  const accountKey = accountLeagues?.join("|") ?? null;

  useEffect(() => {
    if (!userId) {
      readFor.current = null;
      setChosen([]);
      setUnsaved(null);
      return;
    }
    const own = leaguesByUser[userId] ?? [];
    if (!accountLeagues) {
      // Shown at once from this device, never saved from it: the account may know better.
      if (readFor.current?.userId !== userId) {
        readFor.current = { userId, account: false };
        setChosen(own);
      }
      return;
    }
    if (unsaved?.userId === userId) return;
    const first = !(readFor.current?.userId === userId && readFor.current.account);
    readFor.current = { userId, account: true };
    if (first && !inAccountByUser[userId]) {
      // Choices made here that the account never received are added to it, not dropped.
      const joined = uniqueIds([...accountLeagues, ...own]);
      show(userId, joined);
      if (joined.length > accountLeagues.length) setUnsaved({ userId, ids: joined });
      else setInAccountByUser((prev) => ({ ...prev, [userId]: true }));
      return;
    }
    show(userId, accountLeagues);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the account's list changes, not when this device's copy does
  }, [userId, accountKey]);

  // The only write to the account: a choice made on this device, a moment after the last press.
  useEffect(() => {
    if (!unsaved || unsaved.userId !== userId || !accessToken) return;
    const timer = setTimeout(() => {
      updateFavoriteLeagues(unsaved.ids).then(
        () => {
          setInAccountByUser((prev) => ({ ...prev, [unsaved.userId]: true }));
          setUnsaved((now) => (now === unsaved ? null : now));
        },
        (error: unknown) => setStatus(error instanceof Error ? error.message : "Nu am putut salva preferintele de ligi.")
      );
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- setStatus only reports; it must not restart the wait
  }, [unsaved, userId, accessToken, updateFavoriteLeagues]);

  async function fetchDays(dates: string[]) {
    const effectiveDates = normalizeSelectedDates(dates.length ? dates : [date]);
    try {
      const responses = await Promise.all(
        effectiveDates.map(async (currentDate) => {
          const response = await fetch(`/api/fixtures?date=${currentDate}`);
          const json = await response.json();
          if (!json.ok) throw new Error(json.error || "Eroare API");
          return json as DayResponse;
        })
      );
      const leaguesMap = new Map<number, League>();
      for (const resp of responses) {
        for (const league of resp.leagues || []) {
          const existing = leaguesMap.get(league.id);
          if (existing) existing.matches += league.matches;
          else leaguesMap.set(league.id, { ...league });
        }
      }
      setDay({
        ok: true,
        date: effectiveDates.join(", "),
        totalFixtures: responses.reduce((sum, resp) => sum + (resp.totalFixtures || 0), 0),
        leagues: Array.from(leaguesMap.values()),
        usage: responses[responses.length - 1]?.usage || { date: isoToday(), count: 0, limit: 100 }
      });
    } catch (error: unknown) {
      setStatus(error instanceof Error ? error.message : "Nu am putut incarca ligile.");
    }
  }

  useEffect(() => {
    void fetchDays(normalizeSelectedDates(selectedDates.length ? selectedDates : [date]));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- verbatim din UserDashboard
  }, [date, selectedDates.join("|")]);

  return {
    selectedLeagueIds,
    setSelectedLeagueIdsLimited,
    searchLeague,
    setSearchLeague,
    leaguesSorted,
    allCatalogLeagueIds,
    selectedMatchCount,
    fetchDays
  };
}
