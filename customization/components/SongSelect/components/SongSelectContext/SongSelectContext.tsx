import { fetchPopularSongs } from "@pod/services/artwork";
import { IArtworkSong } from "@pod/types/artwork";
import type { MusicCatalogInfo } from "@pod/utils/music-metadata";
import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

interface PopularSongsState {
  songs: IArtworkSong[];
  loading: boolean;
  error: boolean;
  catalog?: MusicCatalogInfo;
}

const Context = createContext<PopularSongsState & { retry(): void }>({
  songs: [],
  loading: false,
  error: false,
  retry() {},
});

export function useSongSelectContext() {
  return useContext(Context);
}

export function SongSelectContext({ children }: PropsWithChildren) {
  const requestRef = useRef<AbortController | null>(null);
  const [state, setState] = useState<PopularSongsState>({
    songs: [],
    loading: true,
    error: false,
  });
  const retry = useCallback(async () => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setState({ songs: [], loading: true, error: false });
    try {
      const res = await fetchPopularSongs(controller.signal);
      if (!controller.signal.aborted && requestRef.current === controller) {
        if (!Array.isArray(res.data?.list)) throw new Error("Invalid song list");
        setState({
          songs: res.data.list,
          loading: false,
          error: false,
          catalog: res.data.catalog,
        });
      }
    } catch {
      if (!controller.signal.aborted && requestRef.current === controller) {
        setState({ songs: [], loading: false, error: true });
      }
    } finally {
      if (requestRef.current === controller) requestRef.current = null;
    }
  }, []);

  // Only mounted while the picker is open. Closing invalidates pending
  // responses and reopening starts a fresh request.
  useEffect(() => {
    void retry();
    return () => {
      requestRef.current?.abort();
      requestRef.current = null;
    };
  }, [retry]);

  return <Context value={{ ...state, retry }}>{children}</Context>;
}
