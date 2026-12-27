import { IArtworkSong } from "@pod/types/artwork";
import { useRef, useState } from "react";
import { SearchInput } from "../SearchInput/SearchInput";
import { SongSearchModal } from "../SongSearchModal/SongSearchModal";

interface SongSearchBoxProps {
  placeholder?: string;
  onChange: (song: IArtworkSong) => void;
}

export function SongSearchBox(props: SongSearchBoxProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const openerRef = useRef<HTMLDivElement>(null);

  function close() {
    setModalOpen(false);
    requestAnimationFrame(() => openerRef.current?.querySelector("input")?.focus());
  }

  function handleChange(song: IArtworkSong) {
    props.onChange(song);
    close();
  }

  return (
    <>
      <div
        ref={openerRef}
        style={{ cursor: "pointer" }}
        onClick={() => setModalOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setModalOpen(true);
          }
        }}
      >
        <SearchInput readOnly placeholder={props.placeholder} />
      </div>

      <SongSearchModal
        open={modalOpen}
        placeholder={props.placeholder}
        onClose={close}
        onChange={handleChange}
      />
    </>
  );
}
