"use client";
import { DirectoryPanel } from "../../directory-panel";
import { useWebsiteIdentity } from "../../website-session-context";
export function ChildProfilesPanel() {
  const identity = useWebsiteIdentity();
  return identity?.campusDirectory ? <DirectoryPanel role="parent" /> : null;
}
