import { createRoot, type Root } from "react-dom/client";
import type { ReactNode } from "react";
import type Jellyfin from "@src/streamings/jellyfin";

import { $streaming, streamingChanged } from "@src/models/streamings";
import { transcriptQueryChanged } from "@src/models/transcript";
import { secondaryRevealHeld } from "@src/models/secondarySubs";
import { sheetClosed } from "@src/models/foundSubs";
import { downloadsClosed } from "@src/models/downloads";
import { savedWordsClosed, levelSetupClosed } from "@src/models/words";
import { esRenderSetings, setPlayerPageActive } from "@src/models/settings";
import { aiSubsReplaced } from "@src/models/aiSubs";
import { resetSubs, esSubsChanged } from "@src/models/subs";
import { $video, videoChanged, videoTimeUpdate } from "@src/models/videos";
import { Settings } from "@src/pages/content/components/Settings";
import { Subs } from "./components/Subs";
import { ProgressBar } from "./components/ProgressBar";
import { Transcript } from "./components/Transcript/Transcript";
import { addKeyboardEventsListeners, removeKeyboardEventsListeners } from "@src/utils/keyboardHandler";
import { addSecondarySubsKeyListeners, removeSecondarySubsKeyListeners } from "@src/utils/secondarySubsKeys";
import { addSubsDelayKeyListeners, removeSubsDelayKeyListeners } from "@src/utils/subsDelayKeys";
import { addSubtitleDropListeners, removeSubtitleDropListeners } from "@src/utils/subtitleDrop";
import { addTranscriptKeyListeners, removeTranscriptKeyListeners } from "@src/utils/transcriptKeys";

const handleTimeUpdate = () => {
  videoTimeUpdate();
};

let active = false;

// The React roots EasySubs renders into the page. A removed node's root has to be unmounted too: a detached tree keeps
// its store subscriptions, listeners and the progress bar's animation loop running.
const roots = new Map<Element, Root>();

const unmountRoot = (node: Element) => {
  const root = roots.get(node);
  if (!root) return;
  roots.delete(node);
  // Deferred: these events can fire while React is rendering, and a root can't unmount synchronously then
  queueMicrotask(() => root.unmount());
};

const removeNodes = (selector: string) =>
  document.querySelectorAll(selector).forEach((node) => {
    unmountRoot(node);
    node.remove();
  });

const renderRoot = (node: Element, element: ReactNode) => {
  // Players that rebuild their controls remove our nodes themselves
  roots.forEach((_, mounted) => !mounted.isConnected && unmountRoot(mounted));
  const root = createRoot(node);
  roots.set(node, root);
  root.render(element);
};

let listenedVideo: HTMLVideoElement | null = null;
$video.watch((video) => {
  listenedVideo?.removeEventListener("timeupdate", handleTimeUpdate);
  video?.addEventListener("timeupdate", handleTimeUpdate);
  listenedVideo = video;
});

let unwatchRenderSettings: (() => void) | undefined;

export function mount(streaming: Jellyfin) {
  active = true;
  setPlayerPageActive(true);
  streamingChanged(streaming);
  videoChanged(streaming.video);
  document.body.classList.add("es-" + streaming.name);
  addKeyboardEventsListeners();
  addSecondarySubsKeyListeners();
  addSubsDelayKeyListeners();
  addSubtitleDropListeners();
  addTranscriptKeyListeners();

  unwatchRenderSettings?.();
  unwatchRenderSettings = esRenderSetings.watch(() => {
    removeNodes(".es-settings");
    const buttonContainer = streaming.getSettingsButtonContainer();
    const contentContainer = streaming.getSettingsContentContainer();

    const parentNode = buttonContainer?.parentNode;
    const settingNode = document.createElement("div");
    settingNode.className = "es-settings";
    parentNode?.insertBefore(settingNode, buttonContainer);

    renderRoot(settingNode, <Settings contentContainer={contentContainer} />);
  });

  streaming.init();
}

export function unmount() {
  active = false;
  setPlayerPageActive(false);
  // Preserve the persisted sidebar preference, but keep its search and open
  // dialogs scoped to this playback. A keyup may never arrive after exit.
  transcriptQueryChanged("");
  secondaryRevealHeld(false);
  sheetClosed();
  downloadsClosed();
  savedWordsClosed();
  levelSetupClosed();
  unwatchRenderSettings?.();
  removeKeyboardEventsListeners();
  removeSecondarySubsKeyListeners();
  removeSubsDelayKeyListeners();
  removeSubtitleDropListeners();
  removeTranscriptKeyListeners();
  for (const node of roots.keys()) {
    unmountRoot(node);
    node.remove();
  }
  // The second line is a portal target, not a separate React root.
  document.getElementById("es-top")?.remove();
  aiSubsReplaced();
  resetSubs("");
  // React may finish processing the final store update before releasing the roots.
  queueMicrotask(() => {
    if (!active) videoChanged(null);
  });
  document.querySelectorAll(".es-portal").forEach((node) => node.remove());
  document.body.classList.remove("es-jellyfin");
}

esSubsChanged.watch(() => {
  if (!active) return;
  removeNodes("#es, #es-top, #es-transcript");
  const subsContainer = $streaming.getState().getSubsContainer();
  const subsNode = document.createElement("div");
  subsNode.id = "es";
  subsContainer?.appendChild(subsNode);
  // The second subtitle line's own block, for its Top position
  const topNode = document.createElement("div");
  topNode.id = "es-top";
  subsContainer?.appendChild(topNode);
  renderRoot(subsNode, <Subs topContainer={topNode} />);
  // Every line, to jump to and search, see src/models/transcript
  const transcriptNode = document.createElement("div");
  transcriptNode.id = "es-transcript";
  subsContainer?.appendChild(transcriptNode);
  renderRoot(transcriptNode, <Transcript />);

  if (!$streaming.getState().isOnFlight()) {
    removeNodes(".es-progress-bar");
    const progressBarNode = document.createElement("div");
    progressBarNode.classList.add("es-progress-bar");
    subsContainer?.appendChild(progressBarNode);
    renderRoot(progressBarNode, <ProgressBar />);
  }
});
