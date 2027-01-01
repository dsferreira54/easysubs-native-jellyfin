import { useUnit } from "effector-react";
import { $streaming } from "@src/models/streamings";
import Jellyfin, { $selectedTrack } from "@src/streamings/jellyfin";
import { Select } from "../ui/Select/Select";

export const JellyfinSubTrack = () => {
  const service = useUnit($streaming) as Jellyfin;
  const selected = useUnit($selectedTrack);
  const options = [
    { value: -1, label: "Disabled" },
    ...service.tracks.map((track) => ({
      value: track.Index,
      label: track.DisplayTitle || track.Language || String(track.Index),
    })),
  ];
  if (options.length <= 1) return null;
  return (
    <div className="es-settings-content__element">
      <div className="es-settings-content__element__left">Subtitle track</div>
      <div className="es-settings-content__element__right">
        <Select
          options={options}
          value={options.find((o) => o.value === selected)}
          onChange={(opt) => opt && service.select((opt as (typeof options)[number]).value, true)}
        />
      </div>
    </div>
  );
};
