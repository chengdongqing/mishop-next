import { IArtworkLayer, IArtworkSong } from "@pod/types/artwork";
import { memo } from "react";
import { MusicPlayer, SongSearchBox } from "./components";
import styles from "./SongSelect.module.css";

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
          song={song}
          playable={im?.playerEnabled}
          showCover={im?.coverEnabled}
          onRemove={() => onChange()}
        />
      )}

      {im?.remark && <div className={styles.remark}>{im.remark}</div>}
    </div>
  );
}

export default memo(SongSelect);
