using System.Net;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Jellyfin.Plugin.EasySubs;

// Only forward provider requests. Jellyfin authentication, cookies and arbitrary request headers never leave the server.
[ApiController, Authorize, Route("EasySubs")]
public sealed class ServicesController : ControllerBase
{
    static readonly HashSet<string> Hosts = new(StringComparer.OrdinalIgnoreCase)
    {
        "translate.google.com", "api-free.deepl.com", "api.deepl.com", "www2.deepl.com",
        "edge.microsoft.com", "api-edge.cognitive.microsofttranslator.com", "translate.yandex.net",
        "api.openai.com", "dict.youdao.com",
        "api.opensubtitles.com", "vip-api.opensubtitles.com", "www.opensubtitles.com",
        "opensubtitles-v3.strem.io", "v3-cinemeta.strem.io", "api.gestdown.info", "api.subdl.com",
        "dl.subdl.com", "api.subsource.net", "jimaku.cc", "subs5.strem.io"
    };

    static readonly HttpClient Client = new(new SocketsHttpHandler {
        UseCookies = false, AllowAutoRedirect = false, AutomaticDecompression = DecompressionMethods.All,
        PooledConnectionLifetime = TimeSpan.FromMinutes(5), MaxConnectionsPerServer = 8
    }) { Timeout = TimeSpan.FromSeconds(45), MaxResponseContentBufferSize = 64 * 1024 * 1024 };

    public sealed record Query(string Url, string Method, Dictionary<string, string> Headers, string? Body);

    [HttpPost("Services"), RequestSizeLimit(2_000_000)]
    public async Task<IActionResult> Forward([FromBody] Query query, CancellationToken cancellationToken)
    {
        if (!Uri.TryCreate(query.Url, UriKind.Absolute, out var uri) || uri.Scheme != "https" ||
            !uri.IsDefaultPort || uri.UserInfo.Length != 0 || query.Method is not ("GET" or "POST"))
            return BadRequest();

        bool model = uri.Host == "github.com" && query.Method == "GET" &&
            uri.AbsolutePath.StartsWith("/Nitrino/easysubs/releases/download/", StringComparison.Ordinal);
        if (!model && !Hosts.Contains(uri.IdnHost)) return BadRequest();
        if (uri.Host == "edge.microsoft.com" && uri.AbsolutePath != "/translate/auth") return BadRequest();

        using var request = new HttpRequestMessage(new HttpMethod(query.Method), uri);
        if (query.Method == "POST")
        {
            request.Content = new StringContent(query.Body ?? "");
            if (query.Headers.TryGetValue("content-type", out var mime) &&
                System.Net.Http.Headers.MediaTypeHeaderValue.TryParse(mime, out var value))
                request.Content.Headers.ContentType = value;
        }
        foreach (var key in new[] { "authorization", "api-key", "x-api-key", "accept", "x-user-agent" })
            if (query.Headers.TryGetValue(key, out var header) && !header.Contains('\n') && !header.Contains('\r'))
                request.Headers.TryAddWithoutValidation(key, header);

        try
        {
            using var first = await Client.SendAsync(request, cancellationToken);
            using var download = model && first.Headers.Location is { IsAbsoluteUri: true, Scheme: "https",
                IsDefaultPort: true, Host: "release-assets.githubusercontent.com" or "objects.githubusercontent.com" } location
                ? await Client.GetAsync(location, cancellationToken) : null;
            var response = download ?? first;
            if ((int)response.StatusCode is >= 300 and < 400) return StatusCode(502);
            Response.Headers.CacheControl = "private, no-store";
            Response.Headers["X-Content-Type-Options"] = "nosniff";
            Response.Headers["X-Provider-Type"] = response.Content.Headers.ContentType?.ToString() ?? "";
            Response.Headers.AppendCommaSeparatedValues("Access-Control-Expose-Headers", "X-Provider-Type");
            Response.StatusCode = (int)response.StatusCode;
            return File(await response.Content.ReadAsByteArrayAsync(cancellationToken), "application/octet-stream");
        }
        catch (HttpRequestException) { return StatusCode(502); }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested) { return StatusCode(504); }
    }
}
