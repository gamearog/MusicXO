using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using Windows.Foundation;
using Windows.Media.Control;

class StudyModeWatcher
{
    private static T AwaitOp<T>(IAsyncOperation<T> op)
    {
        using (ManualResetEventSlim done = new ManualResetEventSlim(false))
        {
            op.Completed = (info, status) => done.Set();
            if (op.Status != AsyncStatus.Completed && op.Status != AsyncStatus.Error && op.Status != AsyncStatus.Canceled)
            {
                done.Wait(3000);
            }
            if (op.Status == AsyncStatus.Error && op.ErrorCode != null)
            {
                throw op.ErrorCode;
            }
            return op.GetResults();
        }
    }
    private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern int GetWindowTextLength(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

    private class BrowserWindowInfo
    {
        public string Browser = "";
        public string Title = "";
        public bool Visible = false;
    }

    private class BrowserMediaSessionInfo
    {
        public string AppId = "";
        public string Browser = "";
        public string Status = "";
        public string Title = "";
        public string Artist = "";
        public double PositionSec = 0;
        public double DurationSec = 0;
        public bool YoutubeVerified = false;
    }

    private static string EscapeJson(string s)
    {
        if (string.IsNullOrEmpty(s)) return "";
        StringBuilder sb = new StringBuilder(s.Length + 8);
        foreach (char c in s)
        {
            switch (c)
            {
                case '\\': sb.Append("\\\\"); break;
                case '"': sb.Append("\\\""); break;
                case '\n': sb.Append("\\n"); break;
                case '\r': sb.Append("\\r"); break;
                case '\t': sb.Append("\\t"); break;
                default:
                    if (c < ' ')
                        sb.AppendFormat("\\u{0:X4}", (int)c);
                    else
                        sb.Append(c);
                    break;
            }
        }
        return sb.ToString();
    }

    private static string ClassifyBrowserFromAppId(string appId)
    {
        if (string.IsNullOrEmpty(appId)) return "";
        string lower = appId.ToLowerInvariant();
        if (lower.Contains("musicxo")) return "";
        if (lower.Contains("msedge") || lower == "microsoft.microsoftedge") return "edge";
        if (lower.Contains("chrome")) return "chrome";
        return "";
    }

    private static string ClassifyBrowserFromProcName(string procName)
    {
        if (string.IsNullOrEmpty(procName)) return "";
        string lower = procName.ToLowerInvariant();
        if (lower == "chrome") return "chrome";
        if (lower == "msedge") return "edge";
        return "";
    }

    private static bool IsYouTubeWindowTitle(string title)
    {
        if (string.IsNullOrEmpty(title)) return false;
        // Ignore YouTube Music windows so YT Music never pauses music playback falsely if open in browser
        if (title.IndexOf("- YouTube Music", StringComparison.OrdinalIgnoreCase) >= 0) return false;
        return title.IndexOf("- YouTube", StringComparison.OrdinalIgnoreCase) >= 0
            || title.IndexOf("YouTube -", StringComparison.OrdinalIgnoreCase) >= 0;
    }

    private static string NormalizeTitle(string input)
    {
        if (string.IsNullOrEmpty(input)) return "";
        string s = input.Trim();
        // Strip leading unread badge like "(1) "
        if (s.StartsWith("("))
        {
            int close = s.IndexOf(')');
            if (close > 1 && close <= 5)
            {
                bool digits = true;
                for (int i = 1; i < close; i++)
                {
                    if (!char.IsDigit(s[i])) { digits = false; break; }
                }
                if (digits) s = s.Substring(close + 1).Trim();
            }
        }
        return s;
    }

    private static List<BrowserWindowInfo> CollectBrowserWindows()
    {
        List<BrowserWindowInfo> list = new List<BrowserWindowInfo>();
        Dictionary<uint, string> pidBrowserCache = new Dictionary<uint, string>();

        EnumWindows((hWnd, lParam) =>
        {
            try
            {
                int len = GetWindowTextLength(hWnd);
                if (len <= 0) return true;

                StringBuilder cls = new StringBuilder(64);
                GetClassName(hWnd, cls, 64);
                if (cls.ToString() != "Chrome_WidgetWin_1") return true;

                uint pid = 0;
                GetWindowThreadProcessId(hWnd, out pid);
                if (pid == 0) return true;

                string browser;
                if (!pidBrowserCache.TryGetValue(pid, out browser))
                {
                    try
                    {
                        using (Process proc = Process.GetProcessById((int)pid))
                        {
                            browser = ClassifyBrowserFromProcName(proc.ProcessName);
                        }
                    }
                    catch
                    {
                        browser = "";
                    }
                    pidBrowserCache[pid] = browser;
                }

                if (string.IsNullOrEmpty(browser)) return true;

                StringBuilder sb = new StringBuilder(len + 2);
                GetWindowText(hWnd, sb, sb.Capacity);
                string title = sb.ToString();
                if (!string.IsNullOrEmpty(title))
                {
                    list.Add(new BrowserWindowInfo
                    {
                        Browser = browser,
                        Title = title,
                        Visible = IsWindowVisible(hWnd)
                    });
                }
            }
            catch
            {
                // Skip inaccessible HWNDs
            }
            return true;
        }, IntPtr.Zero);

        return list;
    }

    private static bool MatchWindowTitleToMediaTitle(string winTitle, string mediaTitle, out bool isYouTubeTitle)
    {
        isYouTubeTitle = IsYouTubeWindowTitle(winTitle);
        if (!isYouTubeTitle) return false;
        if (string.IsNullOrEmpty(mediaTitle)) return true;

        string normWin = NormalizeTitle(winTitle).ToLowerInvariant();
        string normMedia = NormalizeTitle(mediaTitle).ToLowerInvariant();
        if (string.IsNullOrEmpty(normMedia)) return true;

        if (normWin.Contains(normMedia)) return true;
        string prefix = normMedia.Length > 24 ? normMedia.Substring(0, 24) : normMedia;
        return normWin.Contains(prefix);
    }

    static int Main(string[] args)
    {
        Console.OutputEncoding = Encoding.UTF8;

        int parentPid = 0;
        bool singleShot = false;
        for (int i = 0; i < args.Length; i++)
        {
            if (args[i] == "--pid" && i + 1 < args.Length)
            {
                int.TryParse(args[i + 1], out parentPid);
            }
            else if (args[i] == "--once")
            {
                singleShot = true;
            }
        }

        GlobalSystemMediaTransportControlsSessionManager manager = null;
        try
        {
            manager = AwaitOp(GlobalSystemMediaTransportControlsSessionManager.RequestAsync());
        }
        catch (Exception ex)
        {
            Console.WriteLine("{\"type\":\"error\",\"message\":\"" + EscapeJson(ex.Message) + "\"}");
            Console.Out.Flush();
            return 1;
        }

        // Remember verified YouTube media titles seen on a matching YouTube browser window
        // so switching to another tab in the same browser window later keeps verification intact.
        HashSet<string> verifiedYouTubeTitles = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        string lastPayload = "";

        while (true)
        {
            if (parentPid > 0)
            {
                try
                {
                    Process.GetProcessById(parentPid);
                }
                catch
                {
                    return 0;
                }
            }

            try
            {
                List<BrowserWindowInfo> browserWindows = CollectBrowserWindows();
                bool hasChromeWin = false;
                bool hasEdgeWin = false;
                foreach (var w in browserWindows)
                {
                    if (w.Browser == "chrome") hasChromeWin = true;
                    if (w.Browser == "edge") hasEdgeWin = true;
                }

                IReadOnlyList<GlobalSystemMediaTransportControlsSession> sessions = manager.GetSessions();
                List<BrowserMediaSessionInfo> mediaSessions = new List<BrowserMediaSessionInfo>();

                if (sessions != null)
                {
                    foreach (var s in sessions)
                    {
                        if (s == null) continue;
                        string appId = s.SourceAppUserModelId ?? "";
                        string browser = ClassifyBrowserFromAppId(appId);
                        if (string.IsNullOrEmpty(browser)) continue;

                        var pb = s.GetPlaybackInfo();
                        string status = pb != null ? pb.PlaybackStatus.ToString().ToLowerInvariant() : "closed";

                        string title = "";
                        string artist = "";
                        try
                        {
                            var mp = AwaitOp(s.TryGetMediaPropertiesAsync());
                            if (mp != null)
                            {
                                title = mp.Title ?? "";
                                artist = mp.Artist ?? "";
                            }
                        }
                        catch
                        {
                            // Keep empty metadata on transient race
                        }

                        double posSec = 0;
                        double durSec = 0;
                        try
                        {
                            var tl = s.GetTimelineProperties();
                            if (tl != null)
                            {
                                posSec = Math.Max(0, tl.Position.TotalSeconds);
                                durSec = Math.Max(0, tl.EndTime.TotalSeconds);
                            }
                        }
                        catch
                        {
                            // Ignore timeline errors
                        }

                        bool verifiedYt = false;
                        foreach (var w in browserWindows)
                        {
                            if (w.Browser != browser) continue;
                            bool isYtWin;
                            if (MatchWindowTitleToMediaTitle(w.Title, title, out isYtWin))
                            {
                                verifiedYt = true;
                                break;
                            }
                        }

                        string normMediaKey = browser + "::" + NormalizeTitle(title);
                        if (verifiedYt && !string.IsNullOrEmpty(NormalizeTitle(title)))
                        {
                            if (verifiedYouTubeTitles.Count > 120) verifiedYouTubeTitles.Clear();
                            verifiedYouTubeTitles.Add(normMediaKey);
                        }
                        else if (!verifiedYt && !string.IsNullOrEmpty(NormalizeTitle(title)) && verifiedYouTubeTitles.Contains(normMediaKey))
                        {
                            // Previously verified as YouTube while active; still same session playing in background tab
                            verifiedYt = true;
                        }

                        mediaSessions.Add(new BrowserMediaSessionInfo
                        {
                            AppId = appId,
                            Browser = browser,
                            Status = status,
                            Title = title,
                            Artist = artist,
                            PositionSec = posSec,
                            DurationSec = durSec,
                            YoutubeVerified = verifiedYt
                        });
                    }
                }

                StringBuilder json = new StringBuilder(512);
                json.Append("{\"type\":\"snapshot\"");
                json.Append(",\"hasChromeWindow\":").Append(hasChromeWin ? "true" : "false");
                json.Append(",\"hasEdgeWindow\":").Append(hasEdgeWin ? "true" : "false");
                json.Append(",\"sessions\":[");
                for (int i = 0; i < mediaSessions.Count; i++)
                {
                    var m = mediaSessions[i];
                    if (i > 0) json.Append(",");
                    json.Append("{");
                    json.Append("\"appId\":\"").Append(EscapeJson(m.AppId)).Append("\",");
                    json.Append("\"browser\":\"").Append(EscapeJson(m.Browser)).Append("\",");
                    json.Append("\"status\":\"").Append(EscapeJson(m.Status)).Append("\",");
                    json.Append("\"title\":\"").Append(EscapeJson(m.Title)).Append("\",");
                    json.Append("\"artist\":\"").Append(EscapeJson(m.Artist)).Append("\",");
                    json.Append("\"positionSec\":").Append(m.PositionSec.ToString("F2", System.Globalization.CultureInfo.InvariantCulture)).Append(",");
                    json.Append("\"durationSec\":").Append(m.DurationSec.ToString("F2", System.Globalization.CultureInfo.InvariantCulture)).Append(",");
                    json.Append("\"youtubeVerified\":").Append(m.YoutubeVerified ? "true" : "false");
                    json.Append("}");
                }
                json.Append("]}");

                string payload = json.ToString();
                if (payload != lastPayload || singleShot)
                {
                    lastPayload = payload;
                    Console.WriteLine(payload);
                    Console.Out.Flush();
                }
            }
            catch
            {
                // Keep daemon alive across transient COM/HWND errors
            }

            if (singleShot) break;
            Thread.Sleep(350);
        }

        return 0;
    }
}
