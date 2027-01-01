import { FC } from "react";
import { Toggle } from "../ui/Toggle";
import { useUnit } from "effector-react";
import { $hoverControls, hoverControlsChanged } from "@src/models/settings";

export const HoverControls: FC = () => {
  const [hoverControls, handleHoverControls] = useUnit([$hoverControls, hoverControlsChanged]);

  return (
    <div className="es-settings-content__element">
      <div className="es-settings-content__element__left">Show controls on hover only</div>
      <div className="es-settings-content__element__right">
        <Toggle isEnabled={hoverControls} onChange={handleHoverControls} />
      </div>
    </div>
  );
};
