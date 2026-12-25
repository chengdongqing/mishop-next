"use client";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  type MutableRefObject,
} from "react";
import { useFrontContext } from "@pod/contexts/front/FrontContext";
import { createCustomizationForm } from "@pod/hooks/front/usePreviewJson";

export type AdminDraftAnswer = { label: string; value: string };
export type AdminDraftSimulation = {
  designs: { id: number; name: string; template: string; answers: AdminDraftAnswer[] }[];
};
export type CaptureAdminDraft = () => Promise<AdminDraftSimulation>;
export const AdminDraftSimulationContext =
  createContext<MutableRefObject<CaptureAdminDraft | null> | null>(null);
const object = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
function answerValue(write: unknown): string {
  const row = object(write);
  const valueText = object(row.valueTextProperty);
  const value = [
    valueText.text,
    row.text,
    row.valueImageName,
    row.name,
    row.color,
    row.title,
    row.id,
  ].find((v) => typeof v === "string" || typeof v === "number");
  if (value !== undefined) return String(value).slice(0, 300);
  // Never expose private upload paths, coordinates, media metadata or raw objects.
  return "";
}
export default function AdminDraftSimulationBridge() {
  "use no memo";
  const register = useContext(AdminDraftSimulationContext),
    context = useFrontContext(),
    latest = useRef(context);
  useLayoutEffect(() => {
    latest.current = context;
  }, [context]);
  useEffect(() => {
    if (!register) return;
    const capture: CaptureAdminDraft = async () => {
      const live = latest.current;
      await live.form.validateFields();
      const artworks = live.filteredArtworksRef?.current ?? live.filteredArtworks;
      if (!artworks.length) throw Error("Design preview not ready");
      return {
        designs: artworks.map((artwork) => {
          const template = live.templatesRef?.current[artwork.id];
          const groups = live.filteredGroupsRef?.current[artwork.id];
          if (!template || !groups) throw Error("Design preview not ready");
          const answers = createCustomizationForm(groups, artwork)
            .map((note) => ({
              label: String(note.title ?? note.layer_title).slice(0, 200),
              value: answerValue(note.write),
            }))
            .filter((a) => a.value !== "");
          return { id: artwork.id, name: artwork.name, template: template.name, answers };
        }),
      };
    };
    register.current = capture;
    return () => {
      if (register.current === capture) register.current = null;
    };
  }, [register]);
  return null;
}
