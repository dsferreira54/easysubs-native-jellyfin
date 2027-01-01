import { $streaming, streamingChanged } from "./";
$streaming.on(streamingChanged, (_, streaming) => streaming);
