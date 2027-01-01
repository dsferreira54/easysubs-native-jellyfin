import "@src/models/init";
import "@pages/content/style.scss";
import { setupAudioWorker } from "../playground/src/audioWorker";
import { mount, unmount } from "@pages/content/main";
import Jellyfin from "@src/streamings/jellyfin";
import type { Session } from "./types";

setupAudioWorker();
let service: Jellyfin | undefined;

export function start(session: Session) {
  stop();
  service = new Jellyfin(session);
  mount(service);
}
export function stop() {
  if (!service) return;
  service.dispose();
  unmount();
  service = undefined;
}
