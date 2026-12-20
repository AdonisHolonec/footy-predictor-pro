import { createContext, useContext } from "react";
import type { Workspace } from "./useWorkspaceModel";

/** The workspace model, provided once by UserDashboard. */
export const WorkspaceContext = createContext<Workspace | null>(null);

export function useWorkspace(): Workspace {
  const workspace = useContext(WorkspaceContext);
  if (!workspace) throw new Error("useWorkspace must be called inside UserDashboard's WorkspaceContext provider");
  return workspace;
}
