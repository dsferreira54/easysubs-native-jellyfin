import { useUnit } from "effector-react";
import { $stroke, $secondaryStroke, strokeChanged, secondaryStrokeChanged, STROKE_MAX } from "@src/models/settings";
import { MinusIcon } from "./assets/MinusIcon";
import { PlusIcon } from "./assets/PlusIcon";

export function TextStroke({ secondary = false }) {
  const [width, change] = useUnit(secondary ? [$secondaryStroke, secondaryStrokeChanged] : [$stroke, strokeChanged]);
  return (
    <div className="es-settings-content__element">
      <div className="es-settings-content__element__left">Text stroke</div>
      <div className="es-settings-content__element__right">
        <div className="es-stepper">
          <button
            type="button"
            className="es-stepper__button"
            aria-label="Decrease text stroke"
            disabled={width === 0}
            onClick={() => change(width - 0.5)}
          >
            <MinusIcon />
          </button>
          <div className="es-stepper__value" aria-live="polite">
            {width ? width + " px" : "Off"}
          </div>
          <button
            type="button"
            className="es-stepper__button"
            aria-label="Increase text stroke"
            disabled={width >= STROKE_MAX}
            onClick={() => change(width + 0.5)}
          >
            <PlusIcon />
          </button>
        </div>
      </div>
    </div>
  );
}
