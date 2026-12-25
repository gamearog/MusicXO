using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

class FullscreenDetector {
    [StructLayout(LayoutKind.Sequential)]
    public struct RECT {
        public int Left, Top, Right, Bottom;
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct POINT {
        public int X, Y;
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct WINDOWPLACEMENT {
        public int length;
        public int flags;
        public int showCmd;
        public POINT ptMinPosition;
        public POINT ptMaxPosition;
        public RECT rcNormalPosition;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Auto)]
    public struct MONITORINFO {
        public int cbSize;
        public RECT rcMonitor;
        public RECT rcWork;
        public int dwFlags;
    }

    [DllImport("user32.dll")]
    static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

    [DllImport("user32.dll")]
    static extern bool GetWindowPlacement(IntPtr hWnd, ref WINDOWPLACEMENT lpwndpl);

    [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Auto)]
    static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

    [DllImport("user32.dll")]
    static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll")]
    static extern IntPtr MonitorFromWindow(IntPtr hwnd, uint dwFlags);

    [DllImport("user32.dll")]
    static extern bool GetMonitorInfo(IntPtr hMonitor, ref MONITORINFO lpmi);

    const uint MONITOR_DEFAULTTONEAREST = 2;
    const int SW_SHOWMAXIMIZED = 3;

    static void Main(string[] args) {
        uint ownPid = 0;
        for (int i = 0; i < args.Length; i++) {
            if (args[i] == "--pid" && i + 1 < args.Length) {
                uint.TryParse(args[i + 1], out ownPid);
            }
        }
        if (ownPid == 0) {
            ownPid = (uint)Process.GetCurrentProcess().Id;
        }

        int lastState = -1;

        while (true) {
            try {
                IntPtr hwnd = GetForegroundWindow();
                bool isConflicting = false;

                if (hwnd != IntPtr.Zero) {
                    uint pid = 0;
                    GetWindowThreadProcessId(hwnd, out pid);

                    if (pid != ownPid) {
                        StringBuilder className = new StringBuilder(256);
                        GetClassName(hwnd, className, 256);
                        string cls = className.ToString();

                        if (cls != "Progman" && cls != "WorkerW" && 
                            cls != "Shell_TrayWnd" && cls != "Shell_SecondaryTrayWnd" &&
                            cls != "Windows.UI.Core.CoreWindow" && cls != "XamlExplorerHostIslandWindow") {
                            
                            WINDOWPLACEMENT wp = new WINDOWPLACEMENT();
                            wp.length = Marshal.SizeOf(typeof(WINDOWPLACEMENT));
                            GetWindowPlacement(hwnd, ref wp);

                            RECT rect;
                            GetWindowRect(hwnd, out rect);

                            IntPtr hMonitor = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
                            MONITORINFO mi = new MONITORINFO();
                            mi.cbSize = Marshal.SizeOf(typeof(MONITORINFO));
                            GetMonitorInfo(hMonitor, ref mi);

                            bool isFullScreen = (rect.Left <= mi.rcMonitor.Left &&
                                                rect.Top <= mi.rcMonitor.Top &&
                                                rect.Right >= mi.rcMonitor.Right &&
                                                rect.Bottom >= mi.rcMonitor.Bottom);

                            bool isMaximized = (wp.showCmd == SW_SHOWMAXIMIZED);

                            if (isFullScreen || isMaximized) {
                                isConflicting = true;
                            }
                        }
                    } else {
                        // User is interacting with MusicXO or Dynamic Island; keep current state
                        isConflicting = (lastState == 1);
                    }
                }

                int currentState = isConflicting ? 1 : 0;
                if (currentState != lastState) {
                    lastState = currentState;
                    Console.WriteLine(currentState == 1 ? "CONFLICT:1" : "CONFLICT:0");
                    Console.Out.Flush();
                }
            } catch {
                // Ignore transient errors
            }

            Thread.Sleep(350);
        }
    }
}
