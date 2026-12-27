import { IArtworkLayer, IArtworkSong } from "@pod/types/artwork";
import { memo } from "react";
import { MusicPlayer, SongSearchBox } from "./components";

interface SongSelectProps {
  layer: IArtworkLayer;
  placeholder?: string;
  value: IArtworkSong;
  onChange: (value?: IArtworkSong) => void;
}

function SongSelect(props: SongSelectProps) {
  const { value: song, onChange } = props;
  const im = props.layer.property.individuation_music;

  return (
    <div>
      {!song ? (
        <SongSearchBox placeholder={props.placeholder} onChange={onChange} />
      ) : (
        <MusicPlayer
          key={JSON.stringify([song.id, song.preview_url, im?.playerEnabled ?? true])}
          song={song}
          playable={im?.playerEnabled}
          showCover={im?.coverEnabled}
          onRemove={() => onChange()}
        />
      )}

      {im?.remark && (
        <div className="mt-2 whitespace-pre-line font-normal italic text-[var(--color-text-muted,#767676)] [word-break:break-word]">
          {im.remark}
        </div>
      )}
    </div>
  );
}

export default memo(SongSelect);
