/**
 * Small, intentionally limited offline starter. Only CC0 MusicBrainz core
 * facts verified from release tracklists and recording/track permalinks;
 * durations are the displayed release-track lengths rounded to seconds.
 * https://musicbrainz.org/doc/About/Data_License
 * Each track UUID links to https://musicbrainz.org/track/<track_id>.
 * No recordings, lyrics, cover art, or provider playback URLs are included.
 */
const ye = "faf326c3-22aa-4f5f-baf7-121d37a9fa66";
const qi = "bf546753-256b-43cb-9310-e78d5b341075";
const teng = "8ac9b384-d225-4c1e-b546-450bb642c440";

const row = (
  name: string,
  artists: string,
  album_name: string,
  seconds: number,
  recording_id: string,
  release_id: string,
  track_id: string,
  aliases: string[] = [],
) => ({
  name,
  artists,
  album_name,
  duration_ms: seconds * 1000,
  recording_id,
  release_id,
  track_id,
  aliases,
});

export const starterTracks = [
  row(
    "晴天",
    "周杰伦",
    "叶惠美",
    270,
    "729c6839-a400-41aa-aeb1-dfe657dc8be2",
    ye,
    "c98de2cc-4ed4-3107-82df-7b603b4d0997",
    ["周杰倫", "Jay Chou", "葉惠美"],
  ),
  row(
    "晴天",
    "周杰倫",
    "葉惠美",
    270,
    "729c6839-a400-41aa-aeb1-dfe657dc8be2",
    "ba1ace2f-cd4e-40d7-acf8-4099a0995a83",
    "699c6850-fe06-332c-a643-807fd1ec8452",
    ["周杰伦", "Jay Chou", "叶惠美"],
  ),
  row(
    "以父之名",
    "周杰伦",
    "叶惠美",
    342,
    "9bbe2659-4552-4d69-86b8-41ea01b8d08d",
    ye,
    "19e36761-c031-3312-9b13-997759db104e",
    ["周杰倫", "Jay Chou", "葉惠美"],
  ),
  row(
    "东风破",
    "周杰伦",
    "叶惠美",
    315,
    "8fcd768b-643b-4e2e-968e-b94d58cefa13",
    ye,
    "c40d4aec-a59d-3ee5-8edd-219f5a41d0b7",
    ["東風破", "周杰倫", "Jay Chou", "葉惠美"],
  ),
  row(
    "七里香",
    "周杰倫",
    "七里香",
    299,
    "52566cd3-0d59-4abd-ac6d-09fe44451da3",
    qi,
    "0ce683d7-8c9a-34f5-91a3-ad2978a8e685",
    ["周杰伦", "Jay Chou"],
  ),
  row(
    "藉口",
    "周杰倫",
    "七里香",
    260,
    "a447d26b-9b9c-4557-9200-ebac72b42fcf",
    qi,
    "0ffa2c43-e89b-3b2a-94c4-9c95d940b7c9",
    ["借口", "周杰伦", "Jay Chou"],
  ),
  row(
    "月亮代表我的心",
    "邓丽君",
    "永恒邓丽君：柔情经典",
    211,
    "b164612b-2765-427a-a5c5-363d080eaf7c",
    teng,
    "10c5cd37-97b6-4116-82ac-82dd1423a8b5",
    ["鄧麗君", "Teresa Teng", "The Moon Represents My Heart"],
  ),
  row(
    "小城故事",
    "邓丽君",
    "永恒邓丽君：柔情经典",
    159,
    "77309de4-28e4-4b17-81ab-dc2f82032bc0",
    teng,
    "a1773020-e2fb-4fc6-9189-78f1648b9a05",
    ["鄧麗君", "Teresa Teng"],
  ),
  row(
    "我只在乎你",
    "邓丽君",
    "永恒邓丽君：柔情经典",
    256,
    "377d00b7-2064-4842-92ef-965ed62e7ec1",
    teng,
    "fe8490da-2d52-4164-b652-3b78fce38015",
    ["鄧麗君", "Teresa Teng"],
  ),
  row(
    "Bohemian Rhapsody",
    "Queen",
    "A Night at the Opera",
    355,
    "b1a9c0e9-d987-4042-ae91-78d6a3267d69",
    "64814a3d-f11a-3ad7-9f23-41c68279e0be",
    "8f3465db-f790-3d41-aa3e-4ba3d72fa3a2",
  ),
  row(
    "Bohemian Rhapsody",
    "Queen",
    "Bohemian Rhapsody",
    356,
    "b1a9c0e9-d987-4042-ae91-78d6a3267d69",
    "3f8de1ad-8578-4378-8817-a192e974dfe3",
    "c6bc09e1-5ab7-3ff4-a226-cfc3a15ab945",
  ),
  row(
    "Yesterday",
    "The Beatles",
    "Help!",
    126,
    "c05194a3-f6f0-4f52-b78a-13fb5580bc0f",
    "5aab0d5d-255c-420d-a071-ff446aa7ac9a",
    "7d053ed1-ccd5-4746-ac58-0eaf08e42e1a",
  ),
];
