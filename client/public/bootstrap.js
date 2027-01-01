(() => {
  // Desktop supplies this list at document creation. An older config.json can
  // still be in the WebEngine HTTP cache when the plugin is first installed.
  const nativePlugins = window.NativeShell?.getPlugins?.();
  if (Array.isArray(nativePlugins) && Object.isExtensible(nativePlugins) && !nativePlugins.includes("EasySubsNative")) {
    nativePlugins.push("EasySubsNative");
  }

  // PluginManager deduplicates by id only AFTER calling the constructor.
  let instance;
  // Loaded before Jellyfin Web resolves config.plugins. No player replacement.
  window.EasySubsNative = async () =>
    class EasySubsNative {
      id = "EasySubsNative";
      name = "EasySubs";
      type = "subtitleOverlay";

      constructor({ events, playbackManager, ServerConnections }) {
        if (instance) return instance;
        instance = this;
        let generation = 0;
        let module;
        let user;
        const stop = () => {
          ++generation;
          module?.stop();
        };
        events.on(playbackManager, "playbackstop", stop);
        events.on(playbackManager, "playbackstart", async (_, player, state) => {
          stop();
          if (!player.isLocalPlayer || state.NowPlayingItem?.MediaType !== "Video" || !state.MediaSource) return;
          const api = ServerConnections.getApiClient(state.NowPlayingItem.ServerId);
          const identity = api.serverId() + ":" + api.getCurrentUserId();
          if (user && user !== identity) return;
          user = identity;
          const current = generation;
          try {
            if (!document.getElementById("es-sheet")) {
              const css = document.createElement("link");
              css.rel = "stylesheet";
              css.id = "es-sheet";
              css.href = new URL("../EasySubs/ui/client.css", document.baseURI);
              document.head.append(css);
            }
            module = await import("./client.js");
            // Storage restores settings while modules initialize, before the first item change.
            if (generation === current) module.start({ player, state, api, playbackManager, events });
          } catch (error) {
            console.error("EasySubs failed to start", error);
          }
        });
      }
    };
})();
