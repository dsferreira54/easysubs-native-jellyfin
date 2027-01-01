using System.ComponentModel;
using System.Diagnostics;
using System.Globalization;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Library;
using MediaBrowser.Controller.MediaEncoding;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.Library;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Jellyfin.Plugin.EasySubs;

// Short, independent reads of a library file for speech recognition and Anki.
// Neither the source path nor FFmpeg options are supplied by the client.
[ApiController, Authorize, Route("EasySubs/Media")]
public sealed class MediaController(ILibraryManager library, IUserManager users, IMediaEncoder encoder) : ControllerBase
{
    static readonly SemaphoreSlim Slots = new(2);
    public sealed record Window(long StartMs, int LengthMs = 0, int? AudioIndex = null);

    [HttpPost("{sourceId:guid}/{kind}"), RequestSizeLimit(1024)]
    public async Task<IActionResult> Extract(Guid sourceId, string kind, [FromBody] Window window, CancellationToken token)
    {
        var picture = kind == "frame";
        if (window.StartMs < 0 || kind is not ("frame" or "clip" or "speech") ||
            (!picture && (window.LengthMs is < 1 or > 30000 || window.AudioIndex is null or < 0)))
            return BadRequest();

        if (!Guid.TryParse(User.FindFirst("Jellyfin-UserId")?.Value, out var userId) ||
            users.GetUserById(userId) is not { } user) return Forbid();
        var video = library.GetItemById<Video>(sourceId, user);
        if (video == null || !video.IsFileProtocol || !Path.IsPathFullyQualified(video.Path) ||
            !System.IO.File.Exists(video.Path)) return NotFound();
        if (!video.CanDownload(user) || video.GetPlayAccess(user) != PlayAccess.Full) return Forbid();
        if (video.RunTimeTicks is not long ticks || window.StartMs >= ticks / TimeSpan.TicksPerMillisecond)
            return BadRequest();

        // Jellyfin numbers external subtitles together with embedded streams. FFmpeg
        // only sees the file, so map the selected stream by its ordinal within its type.
        var type = picture ? MediaStreamType.Video : MediaStreamType.Audio;
        var tracks = video.GetMediaStreams().Where(s => !s.IsExternal && s.Type == type && s.Index >= 0)
            .OrderBy(s => s.Index).ToList();
        var ordinal = tracks.FindIndex(s => picture || s.Index == window.AudioIndex);
        if (ordinal < 0) return NotFound();
        var stream = picture ? "0:V:0" : "0:a:" + ordinal;

        var info = new ProcessStartInfo(encoder.EncoderPath) {
            UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardError = true, CreateNoWindow = true
        };
        void Add(params string[] args)
        {
            foreach (var arg in args) info.ArgumentList.Add(arg);
        }
        static string Seconds(long ms) => (ms / 1000m).ToString(CultureInfo.InvariantCulture);
        Add("-nostdin", "-v", "error", "-threads", "2", "-filter_threads", "1",
            "-protocol_whitelist", "file", "-format_whitelist", "mov,matroska,avi,mpegts,mpeg,ogg,flv,asf",
            "-ss", Seconds(window.StartMs), "-i", video.Path, "-map", stream, "-threads", "1");
        if (picture)
            Add("-frames:v", "1", "-vf", "scale=w='min(640,iw)':h='min(1080,ih)':force_original_aspect_ratio=decrease",
                "-c:v", "mjpeg", "-q:v", "3", "-f", "image2pipe");
        else
            Add("-t", Seconds(window.LengthMs), "-ac", "1", "-ar", kind == "speech" ? "16000" : "22050", "-f", "f32le");
        Add("pipe:1");

        if (!await Slots.WaitAsync(TimeSpan.FromSeconds(3), token)) return StatusCode(503);
        try
        {
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(token);
            timeout.CancelAfter(TimeSpan.FromSeconds(15));
            using var process = Process.Start(info)!;
            try
            {
                using var output = new MemoryStream();
                await Task.WhenAll(
                    process.StandardOutput.BaseStream.CopyToAsync(output, timeout.Token),
                    process.StandardError.BaseStream.CopyToAsync(Stream.Null, timeout.Token),
                    process.WaitForExitAsync(timeout.Token));
                if (process.ExitCode != 0 || output.Length == 0) return UnprocessableEntity();
                Response.Headers.CacheControl = "private, no-store";
                return File(output.ToArray(), picture ? "image/jpeg" : "application/octet-stream");
            }
            finally
            {
                if (!process.HasExited) process.Kill();
            }
        }
        catch (Win32Exception) { return StatusCode(503); }
        catch (OperationCanceledException) when (!token.IsCancellationRequested) { return StatusCode(504); }
        finally { Slots.Release(); }
    }
}
