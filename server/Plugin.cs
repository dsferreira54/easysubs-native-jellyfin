using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using MediaBrowser.Common.Net;
using MediaBrowser.Common.Plugins;
using MediaBrowser.Controller;
using MediaBrowser.Controller.Configuration;
using MediaBrowser.Controller.Plugins;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;

namespace Jellyfin.Plugin.EasySubs;

public sealed class Plugin : BasePlugin
{
    public Plugin()
    {
        var assembly = typeof(Plugin).Assembly;
        SetAttributes(assembly.Location, Path.GetDirectoryName(assembly.Location)!, assembly.GetName().Version!);
    }

    public override string Name => "EasySubs";
    public override Guid Id => new("7f72015c-39a7-4714-82fa-4c17cf9c2321");
    public override string Description => "Custom edition. Interactive subtitles and language learning for Jellyfin Web and Desktop.";
}

public sealed class Register : IPluginServiceRegistrator
{
    public void RegisterServices(IServiceCollection services, IServerApplicationHost host)
        => services.AddSingleton<IStartupFilter, WebClient>();
}

public sealed class WebClient(IServerConfigurationManager config) : IStartupFilter
{
    const string Name = "EasySubsNative";
    const string Tag = "<script src=\"../EasySubs/ui/bootstrap.js\"></script>";

    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
    {
        var root = Path.Combine(Path.GetDirectoryName(typeof(Plugin).Assembly.Location)!, "ui");
        var prefix = config.GetNetworkConfiguration().BaseUrl.TrimEnd('/');
        if (Directory.Exists(root))
        {
            app.UseStaticFiles(new StaticFileOptions {
                RequestPath = prefix + "/EasySubs/ui",
                FileProvider = new PhysicalFileProvider(root),
                OnPrepareResponse = ctx => ctx.Context.Response.Headers.CacheControl = "no-cache"
            });
            app.Use(async (ctx, run) =>
            {
                var request = ctx.Request;
                var path = request.Path.Value;
                bool json = path == prefix + "/web/config.json";
                if (!HttpMethods.IsGet(request.Method) ||
                    (!json && path != prefix + "/web/" && path != prefix + "/web/index.html"))
                {
                    await run(ctx);
                    return;
                }

                // Preserve other middleware transformations and avoid stale validators for modified content.
                foreach (var header in new[] { "Accept-Encoding", "If-None-Match", "If-Modified-Since", "Range" })
                    request.Headers.Remove(header);
                var response = ctx.Response;
                var output = response.Body;
                using var buffer = new MemoryStream();
                response.Body = buffer;
                try { await run(ctx); }
                finally { response.Body = output; }
                var bytes = buffer.ToArray();
                if (response.StatusCode == 200 && !response.HasStarted && !response.Headers.ContainsKey("Content-Encoding"))
                {
                    var original = Encoding.UTF8.GetString(bytes).TrimStart('\uFEFF');
                    var updated = json ? RegisterPlugin(original) : AddBootstrap(original);
                    bytes = Encoding.UTF8.GetBytes(updated);
                    response.Headers.Remove("ETag");
                    response.Headers.Remove("Last-Modified");
                    response.Headers.CacheControl = "no-store";
                    response.ContentLength = bytes.Length;
                }
                await output.WriteAsync(bytes, ctx.RequestAborted);
            });
        }
        next(app);
    };

    static string AddBootstrap(string html)
    {
        var head = html.IndexOf("<head>", StringComparison.OrdinalIgnoreCase);
        return head < 0 || html.Contains(Tag) ? html : html.Insert(head + 6, Tag);
    }

    static string RegisterPlugin(string json)
    {
        try
        {
            var config = JsonNode.Parse(json);
            if (config?["plugins"] is JsonArray plugins && !plugins.Any(node => node?.ToString() == Name))
            {
                plugins.Add(Name);
                return config.ToJsonString();
            }
        }
        catch (JsonException) { /* Keep the web client's built-in fallback. */ }
        return json;
    }
}
